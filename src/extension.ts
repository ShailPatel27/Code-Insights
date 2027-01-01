import * as vscode from 'vscode';
import { join } from 'node:path';
import { AiClient } from './ai/aiClient';
import { Catalog, canonical } from './data/insightsLoader';
import { registerEditor } from './ui/hoverProvider';
import { Packs } from './data/packs';
import { PackManager } from './ui/packManager';
import { Library } from './ui/library';
import { Panel } from './ui/panel';

export function activate(context: vscode.ExtensionContext) {
  const core = join(context.extensionPath, 'dist', 'core');
  const catalog = new Catalog(core);
  const changed = new vscode.EventEmitter<void>();
  context.subscriptions.push(changed);
  const packs = new Packs(catalog, core, join(context.globalStorageUri.fsPath, 'packs-v1'), () =>
    changed.fire(),
  );
  const manager = new PackManager(context, packs);
  const current = registerEditor(context, catalog, manager, changed.event);
  const library = new Library(context, catalog, manager, changed.event);
  const ai = new AiClient(context);
  context.subscriptions.push(vscode.window.registerUriHandler(ai));
  const panel = new Panel(context, library, ai);
  context.subscriptions.push(panel);
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider('code-insights.insight', panel),
    vscode.workspace.onDidGrantWorkspaceTrust(() => void panel.refresh()),
    vscode.window.onDidChangeWindowState(async ({ focused }) => {
      if (focused && (await ai.returnedFromBilling().catch(() => false))) {
        await panel.refresh();
      }
    }),
    vscode.workspace.onDidChangeConfiguration(async (e) => {
      if (e.affectsConfiguration('code-insights.playgroundHistory')) {
        if (!vscode.workspace.getConfiguration('code-insights').get('playgroundHistory')) {
          await panel.play.clear();
        }
        await panel.refresh();
      }
      if (e.affectsConfiguration('code-insights.aiEnabled')) {
        void panel.refresh();
      }
    }),
  );
  const register = (name: string, run: (key?: string, mode?: string) => unknown) => {
    context.subscriptions.push(
      vscode.commands.registerCommand('code-insights.' + name, async (input, mode) => {
        try {
          const key = Array.isArray(input) ? input[0] : typeof input === 'string' ? input : input?.key;
          return await run(
            typeof key === 'string' ? canonical(key) : undefined,
            Array.isArray(input) ? input[1] : mode,
          );
        } catch (e) {
          void vscode.window.showErrorMessage(
            'Code Insights · ' + (e instanceof Error ? e.message : 'Action failed.'),
          );
        }
      }),
    );
  };
  const open = async (key?: string, mode?: string) => {
    key ??= (await current()) ?? (await library.pick());
    if (key && (await manager.ensure(key))) {
      return panel.open(key, mode);
    }
  };
  register('open', open);
  register('sample', async () => {
    const doc = await vscode.workspace.openTextDocument({
      language: 'python',
      content:
        '# Hover over sort and choose Learn More. Compare with sorted below.\nscores = [8, 3, 5]\nranked = scores.sort()\nprint(ranked)\nprint(sorted(scores))\n',
    });
    const editor = await vscode.window.showTextDocument(doc);
    editor.selection = new vscode.Selection(2, 17, 2, 17);
  });
  register('gettingStarted', () =>
    vscode.commands.executeCommand(
      'workbench.action.openWalkthrough',
      'Lenex.code-insights#gettingStarted',
      false,
    ),
  );
  const whatsNew = () =>
    vscode.commands.executeCommand(
      'markdown.showPreview',
      vscode.Uri.joinPath(context.extensionUri, 'media', 'whats-new.md'),
    );
  register('whatsNew', whatsNew);
  const version = context.extension.packageJSON.version as string;
  const last = context.globalState.get<string>('lastRelease');
  if (last !== version) {
    const existing =
      !!last || context.globalState.keys().some((k) => ['recent', 'favorites', 'aiMode'].includes(k));
    void context.globalState.update('lastRelease', version);
    if (existing) {
      void vscode.window
        .showInformationMessage('Code Insights ' + version + ' is ready.', "What's New")
        .then((choice) => {
          if (choice) {
            void whatsNew();
          }
        });
    }
  }
  register('test', (key) => open(key, 'test'));
  register('clearExperiments', async () => {
    if (
      await vscode.window.showWarningMessage(
        'Clear all saved playground snippets in this workspace?',
        { modal: true },
        'Clear',
      )
    ) {
      await panel.play.clear();
      await panel.refresh();
    }
  });
  register('ask', (key) => open(key, 'ai'));
  register('manageLibraries', () => manager.manage());
  register('search', async () => {
    const key = await library.pick();
    if (key) {
      await panel.open(key);
    }
  });
  register('compare', (key) => open(key, 'compare'));
  register('favorite', async (key) => {
    key ??= (await current()) ?? (await library.pick());
    if (key) {
      await library.toggle(key);
      await panel.refresh();
    }
  });
  register('clearRecent', () => library.remember());
  for (const [name, action] of Object.entries({
    configure: () => ai.configure(),
    removeKey: () => ai.configure(true),
    account: () => ai.billing(),
    signOut: () => ai.signOut(),
  })) {
    register(name, async () => {
      try {
        await action();
      } finally {
        await panel.refresh();
      }
    });
  }
  register('check', async () => {
    // Keep the extension host responsive when all optional packs are installed.
    let deadline = Date.now() + 30;
    async function yieldHost() {
      await new Promise<void>((resolve) => setImmediate(resolve));
      deadline = Date.now() + 30;
    }
    for (const { id } of packs.list) {
      if (packs.installed(id) && !packs.load(id)) {
        throw Error('Reinstall ' + id + ' in Manage Libraries.');
      }
      if (Date.now() >= deadline) {
        await yieldHost();
      }
    }
    for (const key of catalog.index.keys()) {
      catalog.get(key);
      if (Date.now() >= deadline) {
        await yieldHost();
      }
    }
    const report =
      'Code Insights ' +
      context.extension.packageJSON.version +
      ' · ' +
      catalog.index.size +
      ' references loaded · AI provider: ' +
      ai.label +
      ' · Checked locally.';
    void vscode.window.showInformationMessage(report);
    return report;
  });
}
