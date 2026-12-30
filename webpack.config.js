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
  licenses.set('django', 'Django 6.1.4\nAdapted API signatures and docstring summaries.\n' +
    fs.readFileSync(path.join(__dirname, 'catalog/Django-LICENSE.txt'), 'utf8'));
  licenses.set('streamlit', 'Streamlit 1.69.0\nCopyright (c) Streamlit Inc. (2018-2022) Snowflake Inc. (2022-2026)\nAdapted API signatures and docstring summaries.\n' +
    fs.readFileSync(path.join(__dirname, 'catalog/Apache-2.0.txt'), 'utf8'));
  licenses.set('fastapi', 'FastAPI, Starlette and HTTPX\nAdapted API signatures and docstring summaries.\n' +
    fs.readFileSync(path.join(__dirname, 'catalog/FastAPI-LICENSE.txt'), 'utf8'));
  licenses.set('starlette', 'Starlette and HTTPX2\nAdapted API signatures and docstring summaries.\n' +
    fs.readFileSync(path.join(__dirname, 'catalog/Starlette-LICENSE.txt'), 'utf8'));
  licenses.set('pydantic', 'Pydantic, Pydantic Core and Pydantic Settings\nAdapted API signatures and docstring summaries.\n' +
    fs.readFileSync(path.join(__dirname, 'catalog/Pydantic-LICENSE.txt'), 'utf8'));
  licenses.set('langsmith', 'LangSmith 0.18.4\nAdapted API signatures and docstring summaries.\n' +
    fs.readFileSync(path.join(__dirname, 'catalog/LangSmith-LICENSE.txt'), 'utf8'));
  licenses.set('langgraph', 'LangGraph 1.3.6, Checkpoint 4.4.2, Prebuilt 1.2.0 and SDK 0.4.17\nAdapted API signatures and docstring summaries.\n' +
    fs.readFileSync(path.join(__dirname, 'catalog/LangGraph-LICENSE.txt'), 'utf8'));
  licenses.set('langchain', 'LangChain 1.7.1 and LangChain Core 1.9.8\nAdapted API signatures and docstring summaries.\n' +
    fs.readFileSync(path.join(__dirname, 'catalog/LangChain-LICENSE.txt'), 'utf8'));
  licenses.set('python', 'CPython 3.15.3\nAdapted asyncio and os signatures, documentation and docstring summaries.\n' +
    fs.readFileSync(path.join(__dirname, 'catalog/Python-LICENSE.txt'), 'utf8'));
  licenses.set('opencv', 'OpenCV 5.1.0 and opencv-contrib-python 5.1.0.95\nAdapted Python signatures and API docstrings.\n' +
    fs.readFileSync(path.join(__dirname, 'catalog/OpenCV-Python-LICENSE.txt'), 'utf8') +
    fs.readFileSync(path.join(__dirname, 'catalog/Apache-2.0.txt'), 'utf8'));
  licenses.set('mediapipe', 'MediaPipe 1.5.0\nCopyright The MediaPipe Authors.\nAdapted API signatures and docstring summaries.\n' +
    fs.readFileSync(path.join(__dirname, 'catalog/Apache-2.0.txt'), 'utf8'));
  licenses.set('scikit-learn', 'scikit-learn 1.10.0\nAdapted signatures and docstrings.\n' +
    fs.readFileSync(path.join(__dirname, 'catalog/scikit-learn-LICENSE.txt'), 'utf8'));
  licenses.set('seaborn', 'Seaborn 0.13.2\nAdapted signatures and docstrings.\n' +
    fs.readFileSync(path.join(__dirname, 'catalog/Seaborn-LICENSE.txt'), 'utf8'));
  const matplotlib = fs.readFileSync(path.join(__dirname, 'catalog/Matplotlib-LICENSE.txt'), 'utf8');
  licenses.set('tensorflow-keras', 'TensorFlow 2.22.1 and Keras 3.16.0\nCopyright The TensorFlow Authors and The Keras Authors.\nAdapted API signatures and docstring summaries.\n' +
    fs.readFileSync(path.join(__dirname, 'catalog/Apache-2.0.txt'), 'utf8'));
  licenses.set('torch', 'PyTorch 2.16.0\nAdapted signatures and docstring summaries.\n' +
    fs.readFileSync(path.join(__dirname, 'catalog/PyTorch-LICENSE.txt'), 'utf8'));
  licenses.set('pandas', 'pandas 3.1.2\nAdapted signatures and docstring summaries.\n' +
    fs.readFileSync(path.join(__dirname, 'catalog/pandas-LICENSE.txt'), 'utf8'));
  licenses.set('numpy', 'NumPy 2.6.0\nAdapted signatures and docstring summaries.\n' +
    fs.readFileSync(path.join(__dirname, 'catalog/NumPy-LICENSE.txt'), 'utf8'));
  return [...licenses.values(), 'Matplotlib 3.11.2\nCopyright (c) 2012- Matplotlib Development Team; All Rights Reserved\nCode Insights adapts signatures and docstrings into offline explanations, parameter summaries and interactive examples.\n' + matplotlib].join('\n');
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
