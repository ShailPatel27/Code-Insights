// Public release inputs only. No developer checkout, network or credentials required.
const fs = require('node:fs');
const path = require('node:path');
const { brotliDecompressSync } = require('node:zlib');
const { verify } = require('node:crypto');
const source = path.join(__dirname, '..', 'resources');
const read = (name) => fs.readFileSync(path.join(source, name));

function build() {
  const { signature, ...body } = JSON.parse(read('manifest.json'));
  if (
    body.schema !== 1 ||
    !verify(null, Buffer.from(JSON.stringify(body)), read('publisher.pub'), Buffer.from(signature, 'base64'))
  )
    throw Error('Invalid signed release manifest.');
  const data = JSON.parse(brotliDecompressSync(read('core.json.br'), { maxOutputLength: 32 * 1024 * 1024 }));
  const groups = new Map(data.files);
  const files = new Map();
  for (const [name, text] of groups) {
    if (!/^\w+\/\w+\/\w+\.json$/.test(name)) throw Error('Invalid bundled group ' + name);
    files.set(name, JSON.parse(text));
  }
  for (const [key, meta] of Object.entries(data.index)) {
    const group = files.get([meta.language, meta.library, meta.group + '.json'].join('/'));
    if (!group?.[meta.name]?.signature) throw Error('Missing bundled reference ' + key);
  }
  return { index: data.index, files: groups };
}
module.exports = { build, source };
if (require.main === module) console.log(Object.keys(build().index).length + ' bundled references verified.');
