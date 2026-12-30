const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Catalog } = require('../out/data/insightsLoader');
const { imports, Packs } = require('../out/data/packs');
const fixtures = require('./test-data.cjs');

async function test() {
  const core = path.resolve('dist/core');
  const cache = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'insights-packs-'));
  try {
    const catalog = new Catalog(core);
    const requests = [];
    const request = async (name) => {
      requests.push(name);
      const id = name.split('/')[2];
      const bytes = fs.readFileSync(path.join(fixtures.cache, id + '.pack'));
      return bytes.subarray(bytes.indexOf(10) + 1);
    };
    const noop = () => {};
    const packs = new Packs(catalog, core, cache, noop, request);
    assert.ok(catalog.get('print'));
    assert.ok(!catalog.index.has('pandas.DataFrame'));
    assert.deepEqual(
      [
        ...imports(
          '# import cv2\n"import torch"\nimport pandas as pd, numpy.linalg as la\nfrom sklearn.model_selection import train_test_split\nfrom .django import something',
        ),
      ],
      ['pandas', 'numpy', 'sklearn'],
    );
    await Promise.all([packs.install('pandas'), packs.install('pandas')]);
    assert.equal(requests.length, 1);
    assert.match(catalog.get('pandas.DataFrame').signature, /DataFrame/);
    const offline = new Packs(new Catalog(core), core, cache, noop, () => {
      throw Error('offline');
    });
    assert.ok(!offline.catalog.loaded('pandas'));
    assert.ok(offline.load('pandas'));
    assert.ok(offline.catalog.get('pandas.DataFrame'));
    const bad = new Packs(new Catalog(core), core, cache, noop, async () => Buffer.from('bad'));
    await assert.rejects(bad.install('pandas'), /Integrity/);
    await assert.rejects(bad.check());
    assert.ok(bad.load('pandas'), 'preserve prior working version');
    await assert.rejects(bad.install('../tmp'));
    const file = path.join(cache, 'pandas.pack');
    const damaged = fs.readFileSync(file);
    damaged[damaged.length - 1] ^= 1;
    fs.writeFileSync(file, damaged);
    const reopened = new Packs(new Catalog(core), core, cache, noop, request);
    assert.equal(reopened.version('pandas'), 'invalid');
    assert.equal(reopened.load('pandas'), false);
    offline.remove('pandas');
    assert.ok(!offline.load('pandas'));
    assert.throws(() => offline.catalog.get('pandas.DataFrame'));

    // Simulate an independent catalog refresh and a rollback using a disposable test signer.
    const keys = crypto.generateKeyPairSync('ed25519');
    fs.writeFileSync(
      path.join(cache, 'publisher.pub'),
      keys.publicKey.export({ type: 'spki', format: 'pem' }),
    );
    const signed = (revision, entries) => {
      const body = { schema: 1, revision, packs: entries };
      return Buffer.from(
        JSON.stringify({
          ...body,
          signature: crypto.sign(null, Buffer.from(JSON.stringify(body)), keys.privateKey).toString('base64'),
        }),
      );
    };
    const original = signed(1, []);
    fs.writeFileSync(path.join(cache, 'manifest.json'), original);
    let remote = signed(2, packs.list);
    const updated = new Packs(new Catalog(core), cache, path.join(cache, 'updates'), noop, async (name) =>
      name === 'manifest.json' ? remote : request(name),
    );
    assert.equal(updated.list.length, 0);
    await updated.check();
    remote = original;
    await updated.check();
    assert.equal(updated.list.length, packs.list.length);
    const altered = JSON.parse(signed(3, packs.list));
    altered.packs[0].sha256 = '0'.repeat(64);
    remote = Buffer.from(JSON.stringify(altered));
    await assert.rejects(updated.check(), /signature/);
    assert.equal(updated.list[0].sha256, packs.list[0].sha256);
    await updated.install('numpy');
    assert.ok(updated.catalog.get('numpy.mean'));
    const full = fixtures.load();
    for (const p of packs.list) await packs.install(p.id);
    assert.equal(catalog.index.size, full.index.size);
    for (const key of full.index.keys()) assert.deepEqual(catalog.get(key), full.get(key), key);
    console.log(
      'Verified ' +
        catalog.index.size +
        ' references, import detection, signed updates, cache, removal and integrity.',
    );
  } finally {
    fs.rmSync(cache, { recursive: true, force: true });
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
