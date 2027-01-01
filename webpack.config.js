const path = require('node:path');
const fs = require('node:fs');
const { build, source } = require('./scripts/core.cjs');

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
  for (const name of ['requests', 'httpx', 'python-dotenv', 'PyYAML', 'pytest', 'Flask', 'Jinja2', 'Werkzeug', 'MarkupSafe', 'Click', 'Blinker', 'itsdangerous', 'psycopg', 'SQLAlchemy', 'openai', 'anthropic', 'google_genai', 'ollama', 'bs4', 'lxml', 'openpyxl', 'xlsxwriter', 'PIL', 'scipy', 'polars', 'plotly', 'xgboost', 'lightgbm', 'catboost', 'transformers', 'datasets', 'sentence_transformers', 'rich', 'typer', 'tqdm', 'pymongo', 'redis', 'selenium', 'playwright', 'aiohttp', 'websockets', 'sympy', 'networkx', 'statsmodels', 'customtkinter', 'pygame', 'PyQt6', 'torchvision', 'torchaudio', 'boto3']) {
    licenses.set(name, name + '\nAdapted API signatures and docstring summaries.\n' +
      fs.readFileSync(path.join(__dirname, 'resources', name + '-LICENSE.txt'), 'utf8'));
  }
  licenses.set('django', 'Django 6.1.4\nAdapted API signatures and docstring summaries.\n' +
    fs.readFileSync(path.join(__dirname, 'resources/Django-LICENSE.txt'), 'utf8'));
  licenses.set('streamlit', 'Streamlit 1.69.0\nCopyright (c) Streamlit Inc. (2018-2022) Snowflake Inc. (2022-2026)\nAdapted API signatures and docstring summaries.\n' +
    fs.readFileSync(path.join(__dirname, 'resources/Apache-2.0.txt'), 'utf8'));
  licenses.set('fastapi', 'FastAPI, Starlette and HTTPX\nAdapted API signatures and docstring summaries.\n' +
    fs.readFileSync(path.join(__dirname, 'resources/FastAPI-LICENSE.txt'), 'utf8'));
  licenses.set('starlette', 'Starlette and HTTPX2\nAdapted API signatures and docstring summaries.\n' +
    fs.readFileSync(path.join(__dirname, 'resources/Starlette-LICENSE.txt'), 'utf8'));
  licenses.set('pydantic', 'Pydantic, Pydantic Core and Pydantic Settings\nAdapted API signatures and docstring summaries.\n' +
    fs.readFileSync(path.join(__dirname, 'resources/Pydantic-LICENSE.txt'), 'utf8'));
  licenses.set('langsmith', 'LangSmith 0.18.4\nAdapted API signatures and docstring summaries.\n' +
    fs.readFileSync(path.join(__dirname, 'resources/LangSmith-LICENSE.txt'), 'utf8'));
  licenses.set('langgraph', 'LangGraph 1.3.6, Checkpoint 4.4.2, Prebuilt 1.2.0 and SDK 0.4.17\nAdapted API signatures and docstring summaries.\n' +
    fs.readFileSync(path.join(__dirname, 'resources/LangGraph-LICENSE.txt'), 'utf8'));
  licenses.set('langchain', 'LangChain 1.7.1 and LangChain Core 1.9.8\nAdapted API signatures and docstring summaries.\n' +
    fs.readFileSync(path.join(__dirname, 'resources/LangChain-LICENSE.txt'), 'utf8'));
  licenses.set('python', 'CPython 3.15.3\nAdapted asyncio, os, threading, queue, concurrent.futures, multiprocessing, subprocess, decimal, fractions, copy, pprint, textwrap and tkinter signatures, documentation and docstring summaries.\n' +
    fs.readFileSync(path.join(__dirname, 'resources/Python-LICENSE.txt'), 'utf8'));
  licenses.set('opencv', 'OpenCV 5.1.0 and opencv-contrib-python 5.1.0.95\nAdapted Python signatures and API docstrings.\n' +
    fs.readFileSync(path.join(__dirname, 'resources/OpenCV-Python-LICENSE.txt'), 'utf8') +
    fs.readFileSync(path.join(__dirname, 'resources/Apache-2.0.txt'), 'utf8'));
  licenses.set('mediapipe', 'MediaPipe 1.5.0\nCopyright The MediaPipe Authors.\nAdapted API signatures and docstring summaries.\n' +
    fs.readFileSync(path.join(__dirname, 'resources/Apache-2.0.txt'), 'utf8'));
  licenses.set('scikit-learn', 'scikit-learn 1.10.0\nAdapted signatures and docstrings.\n' +
    fs.readFileSync(path.join(__dirname, 'resources/scikit-learn-LICENSE.txt'), 'utf8'));
  licenses.set('seaborn', 'Seaborn 0.13.2\nAdapted signatures and docstrings.\n' +
    fs.readFileSync(path.join(__dirname, 'resources/Seaborn-LICENSE.txt'), 'utf8'));
  const matplotlib = fs.readFileSync(path.join(__dirname, 'resources/Matplotlib-LICENSE.txt'), 'utf8');
  licenses.set('tensorflow-keras', 'TensorFlow 2.22.1 and Keras 3.16.0\nCopyright The TensorFlow Authors and The Keras Authors.\nAdapted API signatures and docstring summaries.\n' +
    fs.readFileSync(path.join(__dirname, 'resources/Apache-2.0.txt'), 'utf8'));
  licenses.set('torch', 'PyTorch 2.16.0\nAdapted signatures and docstring summaries.\n' +
    fs.readFileSync(path.join(__dirname, 'resources/PyTorch-LICENSE.txt'), 'utf8'));
  licenses.set('pandas', 'pandas 3.1.2\nAdapted signatures and docstring summaries.\n' +
    fs.readFileSync(path.join(__dirname, 'resources/pandas-LICENSE.txt'), 'utf8'));
  licenses.set('numpy', 'NumPy 2.6.0\nAdapted signatures and docstring summaries.\n' +
    fs.readFileSync(path.join(__dirname, 'resources/NumPy-LICENSE.txt'), 'utf8'));
  return [...licenses.values(), 'Matplotlib 3.11.2\nCopyright (c) 2012- Matplotlib Development Team; All Rights Reserved\nCode Insights adapts signatures and docstrings into offline explanations, parameter summaries and interactive examples.\n' + matplotlib].join('\n');
}

class CatalogPlugin {
  apply(compiler) {
    compiler.hooks.thisCompilation.tap('Catalog', (compilation) => {
      compilation.contextDependencies.add(source);
      compilation.hooks.processAssets.tap('Catalog', () => {
        const core = build();
        compilation.emitAsset('THIRD_PARTY_NOTICES.txt', new compiler.webpack.sources.RawSource(notices()));
        core.files.set('index.json', JSON.stringify(core.index));
        for (const name of ['manifest.json', 'publisher.pub']) {
          const file = path.join(source, name);
          compilation.fileDependencies.add(file);
          core.files.set(name, fs.readFileSync(file));
        }
        for (const [name, content] of core.files) {
          compilation.emitAsset('core/' + name, new compiler.webpack.sources.RawSource(content));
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
