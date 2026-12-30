// Tests use the same signed, pinned release as the VSIX. Production builds never fetch packs.
const fs = require('node:fs');
const path = require('node:path');
const { Catalog } = require('../out/data/insightsLoader');
const { Packs } = require('../out/data/packs');
const core = path.resolve(__dirname, '../dist/core');
const { revision } = require('../dist/core/manifest.json');
const cache = path.resolve(__dirname, '../.vscode-test/reference-packs', String(revision));
const fixtures = process.env.INSIGHTS_PACK_DIR;
const request = fixtures
  ? async (name) => fs.readFileSync(path.join(fixtures, path.basename(name)))
  : undefined;

function dataset() {
  const catalog = new Catalog(core);
  const packs = new Packs(catalog, core, cache, () => {}, request);
  return { catalog, packs };
}
async function prepare() {
  const { packs } = dataset();
  const queue = [...packs.list];
  async function worker() {
    while (queue.length) {
      const p = queue.shift();
      if (packs.version(p.id) !== p.sha256) await packs.install(p.id);
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
  console.log('Verified ' + packs.list.length + ' pinned test packs.');
}

let loaded;
function load() {
  if (!loaded) {
    const { catalog, packs } = dataset();
    for (const p of packs.list) {
      if (!packs.load(p.id)) throw Error('Run npm run test:data to prepare ' + p.id);
    }
    loaded = catalog;
  }
  return loaded;
}
module.exports = { load, cache };
if (require.main === module)
  prepare().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
