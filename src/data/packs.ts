import { createHash, randomUUID, verify } from 'node:crypto';
import { existsSync, readFileSync, mkdirSync, renameSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { parser } from '@lezer/python';
import { Catalog, openArchive } from './insightsLoader';

const origin = 'https://catalog.lenex.dev/';
type Pack = { id: string; bytes: number; count: number; sha256: string };
type Manifest = { schema: number; revision: number; packs: Pack[]; signature: string };
const manifestLimit = 512 * 1024;

export function imports(code: string) {
  const names = new Set<string>();
  parser.parse(code).iterate({
    enter(node) {
      if (node.name !== 'ImportStatement') {
        return;
      }
      const text = code.slice(node.from, node.to).replace(/\\\r?\n/g, ' ');
      const from = /^from\s+(\w+)/.exec(text);
      if (from) {
        const googleGenAI = from[1] === 'google' && (
          /^from\s+google\s*\.\s*genai\b/.test(text) ||
          (/^from\s+google\s+import\b/.test(text) &&
            text.replace(/^from\s+google\s+import\b/, '').replace(/#[^\n]*/g, '')
              .replace(/[()]/g, '').split(',').some(item => /^\s*genai\b/.test(item)))
        );
        names.add(googleGenAI ? 'google_genai' : from[1]);
      } else if (/^import\s/.test(text)) {
        for (const item of text.slice(6).split(',')) {
          const name = /^\s*(\w+)/.exec(item);
          if (name) {
            names.add(/^\s*google\s*\.\s*genai\b/.test(item) ? 'google_genai' : name[1]);
          }
        }
      }
      return false;
    },
  });
  if (names.has('tensorflow')) {
    names.add('keras');
  }
  if (names.has('langchain')) {
    names.add('langchain_core');
  }
  return names;
}

async function download(path: string, limit: number) {
  const response = await fetch(origin + path, { redirect: 'error', signal: AbortSignal.timeout(45000) });
  if (!response.ok || !response.body) {
    throw Error('Catalog download failed (HTTP ' + response.status + ').');
  }
  const chunks: Buffer[] = [];
  let length = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    length += value.length;
    if (length > limit) {
      await reader.cancel();
      throw Error('Oversized catalog response.');
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
}

export class Packs {
  private readonly publicKey: Buffer;
  private manifest: Manifest;
  private pending = new Map<string, Promise<void>>();
  constructor(
    readonly catalog: Catalog,
    core: string,
    private cache: string,
    private changed: () => void,
    private request = download,
  ) {
    this.publicKey = readFileSync(join(core, 'publisher.pub'));
    this.manifest = this.parse(readFileSync(join(core, 'manifest.json')));
    const local = join(cache, 'manifest.json');
    if (existsSync(local)) {
      try {
        const saved = this.parse(readFileSync(local));
        if (saved.revision > this.manifest.revision) {
          this.manifest = saved;
        }
      } catch {
        /* Fall back to the bundled manifest. */
      }
    }
  }
  private parse(bytes: Buffer): Manifest {
    if (bytes.length > manifestLimit) {
      throw Error('Invalid catalog size.');
    }
    const manifest: Manifest = JSON.parse(bytes.toString());
    const { signature, ...body } = manifest;
    if (
      body.schema !== 1 ||
      !Number.isSafeInteger(body.revision) ||
      !verify(null, Buffer.from(JSON.stringify(body)), this.publicKey, Buffer.from(signature, 'base64')) ||
      !body.packs.every(
        (p) =>
          /^[a-zA-Z_]\w*$/.test(p.id) &&
          /^[a-f0-9]{64}$/.test(p.sha256) &&
          Number.isSafeInteger(p.bytes) &&
          p.bytes > 0 &&
          p.bytes <= 32 * 1024 * 1024,
      )
    ) {
      throw Error('Invalid catalog signature or format.');
    }
    return manifest;
  }
  get list() {
    return this.manifest.packs;
  }
  find(id: string) {
    return this.list.find((p) => p.id === id);
  }
  private file(id: string) {
    if (!this.find(id)) {
      throw Error('Unknown documentation pack.');
    }
    return join(this.cache, id + '.pack');
  }
  installed(id: string) {
    return !!this.find(id) && existsSync(this.file(id));
  }
  private write(file: string, data: Buffer) {
    mkdirSync(this.cache, { recursive: true });
    const tmp = file + '.' + randomUUID() + '.tmp';
    try {
      writeFileSync(tmp, data, { flag: 'wx' });
      renameSync(tmp, file);
    } finally {
      rmSync(tmp, { force: true });
    }
  }
  async check() {
    const bytes = await this.request('manifest.json', manifestLimit);
    const next = this.parse(bytes);
    if (next.revision > this.manifest.revision) {
      this.write(join(this.cache, 'manifest.json'), bytes);
      this.manifest = next;
      this.changed();
    }
  }
  private verified(p: Pack, bytes: Buffer) {
    if (bytes.length !== p.bytes || createHash('sha256').update(bytes).digest('hex') !== p.sha256) {
      throw Error('Integrity check failed for ' + p.id + '.');
    }
    return openArchive(p.id, bytes, p.count);
  }
  // Keep the signed manifest from installation alongside the compressed data.
  // Older installed versions remain verifiable after discovery of an update.
  private read(id: string) {
    const file = readFileSync(this.file(id));
    const end = file.indexOf(10);
    if (end < 0) {
      throw Error('Invalid pack header.');
    }
    const pack = this.parse(file.subarray(0, end)).packs.find((p) => p.id === id);
    if (!pack) {
      throw Error('Missing pack metadata.');
    }
    return { pack, bytes: file.subarray(end + 1) };
  }
  version(id: string) {
    if (!this.installed(id)) {
      return;
    }
    try {
      const { pack, bytes } = this.read(id);
      return createHash('sha256').update(bytes).digest('hex') === pack.sha256 ? pack.sha256 : 'invalid';
    } catch {
      return 'invalid';
    }
  }
  load(id: string) {
    if (this.catalog.loaded(id)) {
      return true;
    }
    if (!this.installed(id)) {
      return false;
    }
    try {
      const { pack, bytes } = this.read(id);
      this.catalog.replace(id, this.verified(pack, bytes));
      this.changed();
      return true;
    } catch {
      return false;
    }
  }
  async install(id: string) {
    const pack = this.find(id);
    if (!pack) {
      throw Error('Unknown documentation pack.');
    }
    const current = this.pending.get(id);
    if (current) {
      return current;
    }
    const manifest = this.manifest;
    const task = (async () => {
      const bytes = await this.request('v1/python/' + id + '/' + pack.sha256 + '.pack', pack.bytes);
      const archive = this.verified(pack, bytes);
      if (this.find(id)?.sha256 !== pack.sha256) {
        throw Error('Catalog changed. Retry the download.');
      }
      this.write(this.file(id), Buffer.concat([Buffer.from(JSON.stringify(manifest) + '\n'), bytes]));
      this.catalog.replace(id, archive);
      this.changed();
    })();
    this.pending.set(id, task);
    try {
      await task;
    } finally {
      this.pending.delete(id);
    }
  }
  remove(id: string) {
    if (this.pending.has(id)) {
      throw Error('Wait for the download to finish.');
    }
    rmSync(this.file(id), { force: true });
    this.catalog.replace(id);
    this.changed();
  }
}
