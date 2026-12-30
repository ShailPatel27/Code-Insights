const assert = require('node:assert/strict');
const vscode = require('vscode');

// Runs in a VS Code extension host with its built-in notebook serializer.
exports.run = async () => {
  const extension = vscode.extensions.getExtension('Lenex.code-insights');
  await extension.activate();
  const python = (code) => new vscode.NotebookCellData(vscode.NotebookCellKind.Code, code, 'python');
  const book = await vscode.workspace.openNotebookDocument(
    'jupyter-notebook',
    new vscode.NotebookData([
      python('import pandas as pd'),
      new vscode.NotebookCellData(vscode.NotebookCellKind.Markup, 'pd = None', 'markdown'),
      python('df = pd.DataFrame({"x": [1]})'),
      python('print(df.head())'),
    ]),
  );
  await vscode.window.showNotebookDocument(book);
  async function hover(i, col) {
    const results = await vscode.commands.executeCommand(
      'vscode.executeHoverProvider',
      book.cellAt(i).document.uri,
      new vscode.Position(0, col),
    );
    return results
      .flatMap((h) => h.contents)
      .map((item) => item.value || item)
      .join('\n');
  }
  assert.match(await hover(2, 10), /DataFrame\(/);
  assert.match(await hover(3, 10), /head\(/);
  assert.match(await hover(3, 1), /Code Insights/);
  const edit = new vscode.WorkspaceEdit();
  edit.replace(
    book.cellAt(0).document.uri,
    book.cellAt(0).document.lineAt(0).range,
    'import pandas as frames',
  );
  assert.ok(await vscode.workspace.applyEdit(edit));
  assert.doesNotMatch(await hover(2, 10), /Code Insights/);
  assert.doesNotMatch(await hover(3, 10), /Code Insights/);
  console.log('Cross-cell notebook hovers and import invalidation passed');
};
