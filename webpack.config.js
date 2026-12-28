const path = require('node:path');
const fs = require('node:fs');
const { build, source } = require('./scripts/catalog.cjs');

function notices() {
  const licenses = new Map();
  function collect(name) {
    if (licenses.has(name)) return;
    const dir = path.join(__dirname, 'node_modules', name);
    const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
    const text = fs.readFileSync(path.join(dir, 'LICENSE'), 'utf8');
    licenses.set(name, name + ' ' + pkg.version + '\n' + text.trim() + '\n');
    for (const dep of Object.keys(pkg.dependencies ?? {})) collect(dep);
  }
  for (const name of Object.keys(require('./package.json').devDependencies)) {
    if (/^@(codemirror|lezer)\//.test(name) || ['dompurify', 'marked'].includes(name)) collect(name);
  }
  return [...licenses.values()].join('\n');
}

class CatalogPlugin {
  apply(compiler) {
    compiler.hooks.thisCompilation.tap('Catalog', (compilation) => {
      compilation.contextDependencies.add(source);
      compilation.hooks.processAssets.tap('Catalog', () => {
        const { index, files } = build();
        compilation.emitAsset('THIRD_PARTY_NOTICES.txt', new compiler.webpack.sources.RawSource(notices()));
        files.set('index.json', JSON.stringify(index));
        for (const [name, content] of files) {
          compilation.emitAsset('catalog/' + name, new compiler.webpack.sources.RawSource(content));
        }
      });
    });
  }
}
const common = {
  mode: 'none',
  devtool: 'nosources-source-map',
  resolve: { extensions: ['.ts', '.js'] },
  output: { path: path.resolve(__dirname, 'dist'), filename: '[name].js' },
};
module.exports = [
  {
    ...common,
    target: 'node',
    entry: { extension: './src/extension.ts' },
    output: { ...common.output, libraryTarget: 'commonjs2' },
    externals: { vscode: 'commonjs vscode' },
    module: { rules: [{ test: /\.ts$/, exclude: /node_modules/, loader: 'ts-loader' }] },
    plugins: [new CatalogPlugin()],
  },
  { ...common, target: 'web', entry: { panel: './media/panel.js' } },
];
