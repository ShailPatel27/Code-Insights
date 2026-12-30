const assert = require('node:assert/strict');
const vscode = require('vscode');
const fs = require('node:fs');
const path = require('node:path');

exports.run = async () => {
  const ext = vscode.extensions.getExtension('Lenex.code-insights');
  assert.ok(ext?.extensionPath.startsWith(process.env.INSIGHTS_EXTENSIONS), 'Expected the installed VSIX');
  assert.equal(ext.packageJSON.version, require('../package.json').version);
  assert.ok(fs.existsSync(path.join(ext.extensionPath, 'runtime', 'play.py')));
  assert.match(
    fs.readFileSync(path.join(ext.extensionPath, 'dist', 'THIRD_PARTY_NOTICES.txt'), 'utf8'),
    /@codemirror\/view/,
  );
  for (const name of ['.env', 'node_modules', 'src', 'server'])
    assert.ok(!fs.existsSync(path.join(ext.extensionPath, name)));
  const doc = await vscode.workspace.openTextDocument({
    language: 'python',
    content: [
      'import numpy as np',
      'print(len(np.zeros(3)))',
      '# len(x)',
      'items = [2, 1]',
      'result = items.sort()',
      'from collections import Counter',
      'counts = Counter("aab")',
      'counts.most_common(1)',
      'np.random.default_rng(42).normal()',
      'import matplotlib.pyplot as plt',
      'plt.scatter([1], [2])',
      'bytearray(b"abc").take_bytes(1)',
      'with open(path) as stream:',
      '    stream.read()',
      'fig, ax = plt.subplots()',
      'ax.scatter(x, y).set_alpha(0.5)',
      'fig.savefig("chart.png")',
    ].join('\n'),
  });
  await vscode.window.showTextDocument(doc);
  const execute = (...args) => vscode.commands.executeCommand(...args);
  const hover = async (line, column) => {
    const hovers = await execute('vscode.executeHoverProvider', doc.uri, new vscode.Position(line, column));
    return hovers
      .flatMap((h) => h.contents)
      .map((c) => c.value || c)
      .join('\n');
  };
  for (let i = 0; i < 50 && !ext.isActive; i++) await new Promise((r) => setTimeout(r, 100));
  assert.ok(ext.isActive, 'Python did not activate Code Insights');
  assert.match(await hover(1, 7), /len\(obj\)/);
  assert.match(await hover(1, 15), /zeros\(shape/);
  assert.doesNotMatch(await hover(2, 3), /Code Insights/);
  assert.match(await hover(7, 9), /Counter\.most_common/);
  assert.match(await hover(8, 28), /Generator\.normal/);
  assert.match(await hover(10, 6), /pyplot\.scatter/);
  assert.match(await hover(11, 20), /take_bytes/);
  assert.match(await hover(13, 12), /read\(/);
  assert.match(await hover(15, 5), /Axes\.scatter/);
  assert.match(await hover(15, 20), /PathCollection\.set_alpha/);
  assert.match(await hover(16, 7), /Figure\.savefig/);
  const hoverActions = await hover(1, 7);
  assert.ok(hoverActions.includes('**Note**  \n'));
  assert.equal((hoverActions.match(/vscode-button-background/g) ?? []).length, 4);
  for (const title of ['Learn More', 'Test', 'Compare', 'Ask AI'])
    assert.ok(hoverActions.includes('"' + title + '"'));
  assert.match(hoverActions, /border-radius:4px/);
  const java = await vscode.workspace.openTextDocument({
    language: 'java',
    content: 'class A {void demo(){ Math.sqrt(25); }}',
  });
  const javaHints = await execute('vscode.executeHoverProvider', java.uri, new vscode.Position(0, 28));
  assert.match(
    javaHints
      .flatMap((h) => h.contents)
      .map((c) => c.value || c)
      .join('\n'),
    /Math\.sqrt/,
  );
  const range = new vscode.Range(4, 15, 4, 18);
  const actions = await execute('vscode.executeCodeActionProvider', doc.uri, range, 'quickfix');
  assert.ok(actions.some((a) => a.title.includes('sorted()')));
  const warned = () => vscode.languages.getDiagnostics(doc.uri).some((d) => d.source === 'Code Insights');
  for (let i = 0; i < 50 && !warned(); i++) await new Promise((r) => setTimeout(r, 100));
  assert.ok(warned(), 'No in-place assignment warning after five seconds');
  await require('./notebook-test.cjs').run();
  assert.equal(await execute('code-insights.compare', 'np.sort'), 'numpy.sort');
  const report = await execute('code-insights.check');
  assert.match(report, /references loaded/);
  for (const mode of ['learn', 'test', 'ai'])
    assert.equal(await execute('code-insights.open', 'np.sort', mode), 'numpy.sort');
  assert.equal(await execute('code-insights.test', 'np.mean'), 'numpy.mean');
  await vscode.workspace
    .getConfiguration('code-insights')
    .update('hover', 'off', vscode.ConfigurationTarget.Global);
  assert.doesNotMatch(await hover(1, 7), /Code Insights/);
  fs.writeFileSync(
    process.env.INSIGHTS_RECEIPT,
    JSON.stringify({
      version: vscode.version,
      executable: process.env.INSIGHTS_TEST_VSCODE,
      report,
      installed: ext.extensionPath,
    }),
  );
};
