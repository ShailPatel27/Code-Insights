import * as vscode from 'vscode';
import { join } from 'node:path';
import { AiClient } from './ai/aiClient';
import { Catalog, canonical } from './data/insightsLoader';
import { registerEditor } from './ui/hoverProvider';
import { Library } from './ui/library';
import { Panel } from './ui/panel';

export function activate(context: vscode.ExtensionContext) {
  const catalog = new Catalog(join(context.extensionPath, 'dist', 'catalog'));
  const current = registerEditor(context, catalog);
  const library = new Library(context, catalog);
  const ai = new AiClient(context);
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
    key ??= current() ?? (await library.pick());
    if (key) {
      return panel.open(key, mode);
    }
  };
  register('open', open);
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
  register('search', async () => {
    const key = await library.pick();
    if (key) {
      await panel.open(key);
    }
  });
  register('compare', async (key) => {
    key ??= current() ?? (await library.pick());
    if (key) {
      const other = await library.pick(key);
      if (other) {
        await panel.open(key, 'compare', other);
      }
    }
  });
  register('favorite', async (key) => {
    key ??= current() ?? (await library.pick());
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
  register('check', () => {
    for (const key of catalog.index.keys()) {
      catalog.get(key);
    }
    const report =
      'Code Insights ' +
      context.extension.packageJSON.version +
      ' · ' +
      catalog.index.size +
      ' references loaded · AI provider: ' +
      ai.label +
      ' · No network calls made.';
    void vscode.window.showInformationMessage(report);
    return report;
  });
}
