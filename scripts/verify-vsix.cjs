/* Check the actual Marketplace payload, including generated and rewritten files. */
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const JSZip = require('jszip');
const { build } = require('./core.cjs');
const pkg = require('../package.json');

const root = path.resolve(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name));
const sha = (data) => createHash('sha256').update(data).digest('hex');

async function verify() {
  const name = pkg.name + '-' + pkg.version + '.vsix';
  const bytes = read(name);
  const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
  const { index, files } = build();
  const assets = [
    pkg.main.replace(/^\.\//, ''),
    pkg.icon,
    'images/insights.svg',
    'dist/panel.js',
    'dist/core/manifest.json',
    'dist/core/publisher.pub',
    'dist/THIRD_PARTY_NOTICES.txt',
    'media/panel.css',
    'media/whats-new.md',
    ...pkg.contributes.walkthroughs.flatMap((guide) => guide.steps.map((step) => step.media.markdown)),
    'runtime/play.py',
  ];
  for (const bundle of ['panel', 'extension']) {
    const license = 'dist/' + bundle + '.js.LICENSE.txt';
    if (zip.file('extension/' + license)) assets.push(license);
  }
  const required = [
    '[Content_Types].xml',
    'extension.vsixmanifest',
    'extension/changelog.md',
    'extension/LICENSE.txt',
    'extension/package.json',
    'extension/readme.md',
    ...assets.map((file) => 'extension/' + file),
    'extension/dist/core/index.json',
    ...Array.from(files.keys(), (file) => 'extension/dist/core/' + file),
  ];
  const paths = Object.keys(zip.files).filter((file) => !zip.files[file].dir);
  assert.deepEqual(paths.sort(), required.sort(), 'Unexpected or missing VSIX files');
  const content = (file) => zip.file('extension/' + file).async('nodebuffer');
  for (const file of ['manifest.json', 'publisher.pub']) {
    assert.equal(sha(await content('dist/core/' + file)), sha(read('resources/' + file)));
  }
  const manifest = JSON.parse(await content('package.json'));
  for (const key of ['name', 'publisher', 'version', 'engines', 'main', 'activationEvents', 'contributes']) {
    assert.deepEqual(manifest[key], pkg[key], 'Wrong packaged manifest field ' + key);
  }
  assert.equal(manifest.publisher + '.' + manifest.name, 'Lenex.code-insights');
  for (const file of assets) {
    assert.equal(sha(await content(file)), sha(read(file)), 'Stale VSIX asset ' + file);
  }
  assert.deepEqual(JSON.parse(await content('dist/core/index.json')), JSON.parse(JSON.stringify(index)));
  for (const [file, text] of files) {
    assert.equal((await content('dist/core/' + file)).toString(), text, 'Stale catalog ' + file);
  }
  const readme = (await content('readme.md')).toString();
  const normalize = (text) => text.replace(/\r\n/g, '\n').trim();
  assert.equal(
    normalize(readme),
    normalize(read('MARKETPLACE.md').toString()),
    'Outdated Marketplace listing',
  );
  for (const [, link] of readme.matchAll(/\]\(([^)]+)\)/g)) {
    assert.match(link, /^https:\/\//, 'Unresolved Marketplace link ' + link);
  }
  const screenshots = new Map();
  for (const [, link] of readme.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)) {
    const name = path.posix.basename(new URL(link).pathname);
    assert.match(name, /^[\w.-]+\.png$/, 'Expected a PNG screenshot');
    screenshots.set(link, sha(read('images/' + name)));
  }
  assert.ok((await content('changelog.md')).toString().includes('## [' + pkg.version + ']'));
  if (process.argv.includes('--links')) {
    const links = new Set(Array.from(readme.matchAll(/\]\(([^)]+)\)/g), (match) => match[1]));
    for (const link of links) {
      const response = await fetch(link, { signal: AbortSignal.timeout(15000) });
      assert.ok(response.ok, link + ' returned ' + response.status);
      const anchor = new URL(link).hash.slice(1);
      if (screenshots.has(link))
        assert.equal(
          sha(Buffer.from(await response.arrayBuffer())),
          screenshots.get(link),
          'Wrong screenshot ' + link,
        );
      else if (anchor)
        assert.ok((await response.text()).includes('id="' + anchor + '"'), 'Missing section ' + link);
      else await response.body?.cancel();
    }
    console.log('Verified ' + links.size + ' public Marketplace links.');
  }
  console.log(name + ' verified. ' + paths.length + ' files, ' + Object.keys(index).length + ' references.');
  console.log('SHA256 ' + sha(bytes));
}
verify().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
