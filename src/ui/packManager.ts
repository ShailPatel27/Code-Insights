import * as vscode from 'vscode';
import { imports, Packs } from '../data/packs';

const settings = () => vscode.workspace.getConfiguration('code-insights');
const size = (n: number) => (n < 1e6 ? Math.ceil(n / 1000) + ' KB' : (n / 1e6).toFixed(2) + ' MB');

export class PackManager {
  private scanned = new WeakMap<vscode.TextDocument, { version: number; ids: string[] }>();
  private retryAfter = new Map<string, number>();
  private readonly downloading = new Set<string>();
  private readonly status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 5);

  private async download(id: string) {
    if (this.downloading.has(id)) {
      return this.packs.install(id);
    }
    const update = () => {
      if (!this.downloading.size) {
        this.status.hide();
        return;
      }
      const names = [...this.downloading];
      this.status.text =
        '$(sync~spin) Code Insights · ' + (names.length === 1 ? names[0] : names.length + ' libraries');
      this.status.tooltip = 'Downloading documentation for ' + names.join(', ');
      this.status.show();
    };
    this.downloading.add(id);
    update();
    try {
      await this.packs.install(id);
    } finally {
      this.downloading.delete(id);
      update();
    }
  }
  private blocked(id: string) {
    return this.context.globalState.get('packs.removed.' + id, false);
  }

  constructor(
    private context: vscode.ExtensionContext,
    readonly packs: Packs,
  ) {
    this.status.name = 'Code Insights downloads';
    this.status.command = 'code-insights.manageLibraries';
    context.subscriptions.push(this.status);
    const timers = new Map<vscode.TextDocument, NodeJS.Timeout>();
    const schedule = (doc: vscode.TextDocument) => {
      clearTimeout(timers.get(doc));
      timers.delete(doc);
      if (doc.languageId !== 'python' || doc.isClosed) {
        return;
      }
      timers.set(
        doc,
        setTimeout(() => {
          timers.delete(doc);
          void this.prepare(doc);
        }, 350),
      );
    };
    const refresh = () => vscode.workspace.textDocuments.forEach(schedule);
    context.subscriptions.push(
      vscode.workspace.onDidOpenTextDocument(schedule),
      vscode.workspace.onDidChangeTextDocument((e) => schedule(e.document)),
      vscode.workspace.onDidCloseTextDocument(schedule),
      vscode.workspace.onDidGrantWorkspaceTrust(refresh),
      vscode.workspace.onDidChangeConfiguration((e) => {
        if (e.affectsConfiguration('code-insights.autoDownloadLibraries')) {
          refresh();
        }
      }),
      { dispose: () => timers.forEach((timer) => clearTimeout(timer)) },
    );
    refresh();
    if (
      settings().get('checkLibraryUpdates', false) &&
      Date.now() - context.globalState.get<number>('packs.lastCheck', 0) > 86400000
    ) {
      void this.checkUpdates().catch(() => {
        /* Offline startup uses the last verified catalog. */
      });
    }
  }

  private async checkUpdates() {
    await this.packs.check();
    await this.context.globalState.update('packs.lastCheck', Date.now());
    const count = this.packs.list.filter(
      (p) => this.packs.installed(p.id) && this.packs.version(p.id) !== p.sha256,
    ).length;
    if (count) {
      vscode.window.setStatusBarMessage('Code Insights: ' + count + ' updates in Manage Libraries', 10000);
    }
  }

  async prepare(doc: vscode.TextDocument) {
    if (doc.languageId !== 'python' || doc.isClosed) {
      return;
    }
    let scanned = this.scanned.get(doc);
    if (scanned?.version !== doc.version) {
      scanned = { version: doc.version, ids: [...imports(doc.getText())] };
      this.scanned.set(doc, scanned);
    }
    const { ids } = scanned;
    await Promise.all(
      ids.map(async (id) => {
        if (
          !this.packs.find(id) ||
          this.packs.load(id) ||
          this.blocked(id) ||
          !vscode.workspace.isTrusted ||
          !settings().get('autoDownloadLibraries', true) ||
          (this.retryAfter.get(id) || 0) > Date.now()
        ) {
          return;
        }
        try {
          await this.download(id);
        } catch {
          this.retryAfter.set(id, Date.now() + 60000);
          vscode.window.setStatusBarMessage(
            'Code Insights: ' + id + ' unavailable. Retry in Manage Libraries.',
            8000,
          );
        }
      }),
    );
  }

  async ensure(key: string) {
    if (this.packs.catalog.index.has(key)) {
      return true;
    }
    const id = key.split('.')[0];
    if (!this.packs.find(id)) {
      throw Error('Unsupported function: ' + key);
    }
    if (this.packs.load(id)) {
      return true;
    }
    if (
      !(await vscode.window.showInformationMessage(
        'Download offline documentation for ' + id + '?',
        'Download',
      ))
    ) {
      return false;
    }
    await this.install([id]);
    return true;
  }

  private async install(ids: string[]) {
    await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: 'Code Insights', cancellable: ids.length > 1 },
      async (progress, token) => {
        for (const [i, id] of ids.entries()) {
          if (token.isCancellationRequested) {
            break;
          }
          const bytes = this.packs.find(id)?.bytes;
          progress.report({
            message: `Downloading ${id} (${i + 1}/${ids.length})` + (bytes ? ' · ' + size(bytes) : ''),
          });
          await this.download(id);
          await this.context.globalState.update('packs.removed.' + id, undefined);
          progress.report({ increment: 100 / ids.length });
        }
      },
    );
  }

  async manage() {
    for (;;) {
      const installed = this.packs.list.filter((p) => this.packs.installed(p.id));
      const versions = new Map(installed.map((p) => [p.id, this.packs.version(p.id)]));
      const updates = installed.filter((p) => versions.get(p.id) !== p.sha256);
      const missing = this.packs.list.filter((p) => !versions.has(p.id));
      const items = [
        { label: '$(sync) Check for updates', id: 'check' },
        ...(updates.length
          ? [{ label: '$(cloud-download) Update all (' + updates.length + ')', id: 'update' }]
          : []),
        ...(missing.length
          ? [
              {
                label: '$(cloud-download) Download all missing libraries',
                id: 'all',
                description: size(missing.reduce((n, p) => n + p.bytes, 0)),
              },
            ]
          : []),
        {
          label: '$(gear) Automatic downloads',
          id: 'settings',
          description: settings().get('autoDownloadLibraries', true) ? 'On' : 'Off',
        },
        ...[...installed, ...missing].map((p) => {
          const version = versions.get(p.id);
          return {
            label: (version ? '$(check) ' : '$(cloud-download) ') + p.id,
            id: p.id,
            description: version ? (version === p.sha256 ? 'Installed' : 'Update available') : 'Available',
            detail:
              p.count.toLocaleString() +
              ' references · ' +
              size(p.bytes) +
              ' · ' +
              (version || p.sha256).slice(0, 10),
          };
        }),
      ];
      const action = await vscode.window.showQuickPick(items, {
        title: 'Manage Libraries · ' + installed.length + ' installed · ' + updates.length + ' updates',
        placeHolder: 'Search documentation packs. Python standard library and Java are built in.',
        matchOnDescription: true,
      });
      if (!action) {
        return;
      }
      const id = action.id;
      if (id === 'check') {
        await vscode.window.withProgress(
          { location: vscode.ProgressLocation.Notification, title: 'Checking catalog' },
          () => this.checkUpdates(),
        );
      } else if (id === 'settings') {
        await settings().update(
          'autoDownloadLibraries',
          !settings().get('autoDownloadLibraries', true),
          vscode.ConfigurationTarget.Global,
        );
      } else if (id === 'all' || id === 'update') {
        await this.install((id === 'all' ? missing : updates).map((p) => p.id));
      } else if (!versions.has(id)) {
        await this.install([id]);
      } else {
        const choice = await vscode.window.showQuickPick(
          [updates.some((p) => p.id === id) ? 'Update' : 'Reinstall', 'Remove'],
          {
            title: id + ' documentation',
            placeHolder: 'Removal pauses automatic downloads for this library.',
          },
        );
        if (choice === 'Remove') {
          this.packs.remove(id);
          await this.context.globalState.update('packs.removed.' + id, true);
        } else if (choice) {
          await this.install([id]);
        }
      }
    }
  }
}
