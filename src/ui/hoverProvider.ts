import * as vscode from 'vscode';
import { analyze, analyzeCells, at, type Match, type Span } from '../detection/functionResolver';
import type { PackManager } from './packManager';
import type { Catalog } from '../data/insightsLoader';

// Older VS Code Markdown renderers strip the entire style when it contains
// display:inline-block. Keep text-only buttons there so icons can't overflow.
const [major, minor] = vscode.version.split('.').map(Number);
const blockButtons = major > 1 || (major === 1 && minor >= 151);

const settings = () => vscode.workspace.getConfiguration('code-insights');
const range = (doc: vscode.TextDocument, s: Span) =>
  new vscode.Range(doc.positionAt(s.from), doc.positionAt(s.to));

export function registerEditor(
  context: vscode.ExtensionContext,
  catalog: Catalog,
  manager: PackManager,
  changed: vscode.Event<void>,
) {
  let cache = new WeakMap<vscode.TextDocument, { version: number; matches: Match[] }>();
  const warnings = vscode.languages.createDiagnosticCollection('code-insights');
  const timers = new Map<string, NodeJS.Timeout>();
  const owners = new WeakMap<vscode.TextDocument, vscode.NotebookDocument>();
  function pythonCells(book: vscode.NotebookDocument) {
    return book
      .getCells()
      .filter((cell) => cell.kind === vscode.NotebookCellKind.Code && cell.document.languageId === 'python')
      .map((cell) => cell.document);
  }
  function refreshNotebook(book: vscode.NotebookDocument) {
    for (const doc of pythonCells(book)) {
      owners.set(doc, book);
      cache.delete(doc);
      refresh(doc);
    }
  }
  function inspect(doc: vscode.TextDocument) {
    const cached = cache.get(doc);
    if (cached?.version === doc.version) {
      return cached.matches;
    }
    const book = owners.get(doc);
    if (book && !book.isClosed && doc.languageId === 'python') {
      const cells = pythonCells(book);
      const matches = analyzeCells(
        cells.map((cell) => cell.getText()),
        catalog.index,
      );
      cells.forEach((cell, i) => cache.set(cell, { version: cell.version, matches: matches[i] }));
      return cache.get(doc)?.matches ?? [];
    }
    const matches = analyze(doc.getText(), catalog.index, doc.languageId);
    cache.set(doc, { version: doc.version, matches });
    return matches;
  }
  function refresh(doc: vscode.TextDocument) {
    const id = doc.uri.toString();
    clearTimeout(timers.get(id));
    timers.delete(id);
    if (doc.languageId !== 'python' || doc.isClosed || !settings().get('warnings')) {
      warnings.delete(doc.uri);
      return;
    }
    timers.set(
      id,
      setTimeout(() => {
        timers.delete(id);
        if (doc.isClosed) {
          return;
        }
        const items = inspect(doc)
          .filter((m) => m.warning)
          .map((m) => {
            const d = new vscode.Diagnostic(
              range(doc, m.warning!),
              m.key + ' changes the original object and returns None. The assignment stores None.',
              vscode.DiagnosticSeverity.Warning,
            );
            d.source = 'Code Insights';
            d.code = 'in-place-assignment';
            return d;
          });
        warnings.set(doc.uri, items);
      }, 220),
    );
  }
  const current = (doc: vscode.TextDocument, pos: vscode.Position) => at(inspect(doc), doc.offsetAt(pos));
  async function resolve(doc: vscode.TextDocument, pos: vscode.Position) {
    const hit = current(doc, pos);
    if (hit || doc.languageId !== 'python' || !doc.getWordRangeAtPosition(pos)) {
      return hit;
    }
    const book = owners.get(doc);
    const cells = book && !book.isClosed ? pythonCells(book) : [doc];
    await Promise.all(cells.slice(0, cells.indexOf(doc) + 1).map((cell) => manager.prepare(cell)));
    return doc.isClosed ? undefined : current(doc, pos);
  }
  const languages = vscode.languages;
  context.subscriptions.push(
    warnings,
    changed(() => {
      cache = new WeakMap();
      vscode.workspace.textDocuments.forEach(refresh);
    }),
    {
      dispose() {
        timers.forEach((t) => clearTimeout(t));
      },
    },
    vscode.workspace.onDidOpenTextDocument(refresh),
    vscode.workspace.onDidOpenNotebookDocument(refreshNotebook),
    vscode.workspace.onDidChangeNotebookDocument((e) => {
      if (e.contentChanges.length || e.cellChanges.some((cell) => cell.document)) {
        refreshNotebook(e.notebook);
      }
    }),
    vscode.workspace.onDidChangeTextDocument(({ document }) => {
      const book = owners.get(document);
      if (book && !book.isClosed) {
        refreshNotebook(book);
      } else {
        refresh(document);
      }
    }),
    vscode.workspace.onDidCloseTextDocument(refresh),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('code-insights.warnings')) {
        vscode.workspace.textDocuments.forEach(refresh);
      }
    }),
    languages.registerHoverProvider(['python', 'java'], {
      async provideHover(doc, pos) {
        const level = settings().get('hover');
        if (level === 'off') {
          return;
        }
        const match = await resolve(doc, pos);
        if (!match) {
          return;
        }
        const entry = catalog.get(match.key);
        const md = new vscode.MarkdownString('', true);
        md.supportHtml = true;
        md.isTrusted = { enabledCommands: ['code-insights.open', 'code-insights.compare'] };
        md.appendMarkdown(
          '**Code Insights**  ·  ' +
            (entry.language === 'java' ? 'java.lang' : entry.library)
              .replace('base_python', 'Python')
              .replace(/^torch$/, 'PyTorch')
              .replace(/^keras$/, 'Keras')
              .replace(/^tensorflow$/, 'TensorFlow')
              .replace(/^seaborn$/, 'Seaborn')
              .replace(/^sklearn$/, 'scikit-learn')
              .replace(/^mediapipe$/, 'MediaPipe')
              .replace(/^cv2$/, 'OpenCV')
              .replace(/^ultralytics$/, 'Ultralytics')
              .replace(/^langchain$/, 'LangChain')
              .replace(/^langchain_core$/, 'LangChain Core')
              .replace(/^langgraph$/, 'LangGraph')
              .replace(/^langgraph_sdk$/, 'LangGraph SDK')
              .replace(/^langsmith$/, 'LangSmith')
              .replace(/^pydantic$/, 'Pydantic')
              .replace(/^pydantic_core$/, 'Pydantic Core')
              .replace(/^pydantic_settings$/, 'Pydantic Settings')
              .replace(/^starlette$/, 'Starlette')
              .replace(/^fastapi$/, 'FastAPI')
              .replace(/^streamlit$/, 'Streamlit')
              .replace(/^django$/, 'Django').replace(/^requests$/, 'Requests').replace(/^httpx$/, 'HTTPX').replace(/^dotenv$/, 'python-dotenv').replace(/^yaml$/, 'PyYAML').replace(/^flask$/, 'Flask').replace(/^sqlite3$/, 'SQLite3').replace(/^sqlalchemy$/, 'SQLAlchemy').replace(/^openai$/, 'OpenAI').replace(/^google_genai$/, 'Google Gen AI').replace(/^ollama$/, 'Ollama').replace(/^bs4$/, 'Beautiful Soup').replace(/^xlsxwriter$/, 'XlsxWriter').replace(/^PIL$/, 'Pillow').replace(/^scipy$/, 'SciPy').replace(/^polars$/, 'Polars').replace(/^plotly$/, 'Plotly').replace(/^xgboost$/, 'XGBoost').replace(/^lightgbm$/, 'LightGBM').replace(/^catboost$/, 'CatBoost').replace(/^transformers$/, 'Transformers').replace(/^datasets$/, 'Datasets').replace(/^pymongo$/, 'PyMongo').replace(/^redis$/, 'Redis').replace(/^bson$/, 'BSON').replace(/^gridfs$/, 'GridFS').replace(/^selenium$/, 'Selenium').replace(/^playwright$/, 'Playwright').replace(/^sympy$/, 'SymPy').replace(/^networkx$/, 'NetworkX').replace(/^tkinter$/, 'Tkinter').replace(/^customtkinter$/, 'CustomTkinter').replace(/^pygame$/, 'Pygame').replace(/^boto3$/, 'Boto3').replace(/^torchvision$/, 'TorchVision').replace(/^torchaudio$/, 'TorchAudio').replace(/^rich$/, 'Rich').replace(/^click$/, 'Click').replace(/^typer$/, 'Typer').replace(/^concurrent$/, 'concurrent.futures').replace(/^sentence_transformers$/, 'Sentence Transformers').replace(/^anthropic$/, 'Anthropic').replace(/^psycopg$/, 'Psycopg 3').replace(/^jinja2$/, 'Jinja2') +
            '\n',
        );
        md.appendCodeblock(entry.signature + ' -> ' + entry.returns, entry.language);
        md.appendText(entry.description);
        if (level === 'detailed') {
          md.appendMarkdown('\n\n**Note**  \n');
          md.appendText(entry.note);
        }
        function action(icon: string, label: string, command: string, mode?: string) {
          const args = encodeURIComponent(JSON.stringify(mode ? [entry.key, mode] : [entry.key]));
          const colors =
            'color:var(--vscode-button-foreground);background-color:var(--vscode-button-background);';
          const title = label.replaceAll(' ', '\u00a0');
          // The hover renderer filters CSS padding. Reserve space below the icon
          // with a subscript space and separate wrapped rows with a raised spacer.
          const chip = blockButtons
            ? '<sup></sup><span style="' +
              colors +
              'display:inline-block;border-radius:4px;">' +
              '&nbsp;&nbsp;$(' +
              icon +
              ')&nbsp;' +
              title +
              '&nbsp;<sub>&nbsp;</sub></span>'
            : '<sup></sup><span style="' +
              colors +
              'border-radius:4px;">&nbsp;&nbsp;' +
              title +
              '&nbsp;&nbsp;</span>';
          // Extend the line below each chip without widening the link or adding a blank row.
          const gap = '<sub><sub>\u200b</sub></sub>';
          return '[' + chip + '](command:code-insights.' + command + '?' + args + ' "' + label + '")' + gap;
        }
        md.appendMarkdown(
          '\n\n---\n' +
            [
              action('book', 'Learn More', 'open', 'learn'),
              action('beaker', 'Test', 'open', 'test'),
              action('git-compare', 'Compare', 'compare'),
              ...(settings().get('aiEnabled') ? [action('sparkle', 'Ask AI', 'open', 'ai')] : []),
            ].join('\u2002'),
        );
        return new vscode.Hover(md, range(doc, match));
      },
    }),
    languages.registerCodeActionsProvider(
      'python',
      {
        provideCodeActions(doc, selection) {
          if (!settings().get('warnings')) {
            return [];
          }
          return inspect(doc).flatMap((m) => {
            const span = m.warning;
            if (!span?.replacement || !range(doc, span).intersection(selection)) {
              return [];
            }
            const action = new vscode.CodeAction(
              'Use sorted() and keep the original list unchanged',
              vscode.CodeActionKind.QuickFix,
            );
            action.edit = new vscode.WorkspaceEdit();
            action.edit.replace(doc.uri, range(doc, span), span.replacement);
            return [action];
          });
        },
      },
      { providedCodeActionKinds: [vscode.CodeActionKind.QuickFix] },
    ),
  );
  vscode.workspace.notebookDocuments.forEach(refreshNotebook);
  vscode.workspace.textDocuments.forEach(refresh);
  return async () => {
    const editor = vscode.window.activeTextEditor;
    return editor && ['python', 'java'].includes(editor.document.languageId)
      ? (await resolve(editor.document, editor.selection.active))?.key
      : undefined;
  };
}
