import { readFileSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';
import { join } from 'node:path';

export type SymbolInfo = {
  language: string;
  library: string;
  group: string;
  name: string;
  resultType?: string;
  returnsSelf?: boolean;
  bases?: string[];
  ufunc?: boolean;
  attribute?: boolean;
  mutates?: boolean;
};
export type Insight = SymbolInfo & {
  key: string;
  signature: string;
  description: string;
  returns: string;
  note: string;
  example: string;
  inspection?: boolean;
  output?: string;
  parameters: Record<string, string>;
  playground?: {
    template: string;
    inputs: { name: string; label: string; type: string; default: unknown; options?: unknown[] }[];
  };
};

export function canonical(key: string): string {
  return key
    .replace(/^python\./, '')
    .replace(/^np\./, 'numpy.')
    .replace(/^ndarray\./, 'numpy.ndarray.');
}

type Directory = { index: Record<string, SymbolInfo>; groups: Record<string, [number, number]> };
export function openArchive(id: string, bytes: Buffer, count: number) {
  const offset = bytes.readUInt32LE() + 4;
  const directory: Directory = JSON.parse(
    brotliDecompressSync(bytes.subarray(4, offset), {
      maxOutputLength: 32 * 1024 * 1024,
    }).toString(),
  );
  const keys = Object.keys(directory.index);
  if (
    keys.length !== count ||
    keys.some((key) => {
      const entry = directory.index[key];
      return (
        entry.language !== 'python' ||
        entry.library !== id ||
        key !== id + '.' + entry.name ||
        !Object.hasOwn(directory.groups, entry.group)
      );
    })
  ) {
    throw Error('Invalid library index for ' + id);
  }
  return {
    index: directory.index,
    read(group: string) {
      const [start, size] = directory.groups[group];
      return JSON.parse(
        brotliDecompressSync(bytes.subarray(offset + start, offset + start + size), {
          maxOutputLength: 32 * 1024 * 1024,
        }).toString(),
      );
    },
  };
}

export class Catalog {
  private archives = new Map<string, ReturnType<typeof openArchive>>();
  loaded(id: string) {
    return this.archives.has(id);
  }
  replace(id: string, archive?: ReturnType<typeof openArchive>) {
    const previous = this.archives.get(id);
    if (previous) {
      for (const key of Object.keys(previous.index)) {
        this.index.delete(key);
      }
      this.archives.delete(id);
      this.groups.clear();
    }
    if (archive) {
      for (const [key, meta] of Object.entries(archive.index)) {
        this.index.set(key, meta);
      }
      this.archives.set(id, archive);
    }
  }
  readonly index: Map<string, SymbolInfo>;
  private groups = new Map<string, Record<string, Insight>>();
  constructor(private readonly root: string) {
    this.index = new Map(Object.entries(this.read('index')));
    if (!this.index.size) {
      throw new Error('Empty Code Insights catalog');
    }
  }
  private read(name: string) {
    return JSON.parse(readFileSync(join(this.root, name + '.json'), 'utf8'));
  }
  get(key: string): Insight {
    key = canonical(key);
    const meta = this.index.get(key);
    if (!meta) {
      throw new Error('Unsupported function: ' + key);
    }
    const file = meta.language + '/' + meta.library + '/' + meta.group;
    if (!this.groups.has(file)) {
      if (this.groups.size >= 12) {
        this.groups.delete(this.groups.keys().next().value!);
      }
      const archive = this.archives.get(meta.library);
      this.groups.set(file, archive ? archive.read(meta.group) : this.read(file));
    }
    const entry = this.groups.get(file)?.[meta.name];
    if (!entry?.signature) {
      throw new Error('Incomplete entry in ' + file + ': ' + key);
    }
    return { ...entry, ...meta, key };
  }
}
