import { randomBytes } from 'node:crypto';
import { Playground, type PlayMessage } from '../playground/playground';
import * as vscode from 'vscode';
import { answerPreferences, completePythonImports } from '../ai/answers';
import { AiClient, enabled } from '../ai/aiClient';
import { ChatStore, type SavedChat } from '../ai/chatStore';
import type { Insight } from '../data/insightsLoader';
import type { Library } from './library';

type Message = PlayMessage & { style?: string; length?: string; question?: string; general?: boolean };
export class Panel implements vscode.WebviewViewProvider {
  private sidebar?: vscode.WebviewView;
  readonly play: Playground;
  private review = '';
  private entry?: Insight;
  private other?: Insight;
  private comparing?: { left: string; right?: string };
  private tab = 'learn';
  private store?: ChatStore;
  private chat?: SavedChat;
  private pending?: AbortController;
  private draft = '';
  private error = '';
  private revision = 0;
  private rendered?: (success: boolean) => void;

  constructor(
    private context: vscode.ExtensionContext,
    private library: Library,
    private ai: AiClient,
  ) {
    this.play = new Playground(context, (message) => {
      if (this.tab === 'test') {
        void this.sidebar?.webview.postMessage(message);
      }
    });
  }
  dispose() {
    this.stop();
    this.play.dispose();
  }
  resolveWebviewView(sidebar: vscode.WebviewView) {
    this.sidebar = sidebar;
    this.entry ??= this.library.catalog.get('print');
    sidebar.onDidDispose(() => {
      if (this.sidebar === sidebar) {
        this.sidebar = undefined;
        this.stop();
        this.play.stop();
      }
    });
    const view = sidebar.webview;
    const base = this.context.extensionUri;
    view.options = {
      enableScripts: true,
      localResourceRoots: ['dist', 'media'].map((dir) => vscode.Uri.joinPath(base, dir)),
    };
    view.onDidReceiveMessage((msg: Message) => {
      if (this.sidebar !== sidebar) {
        return;
      }
      void this.receive(msg).catch(async (err) => {
        this.error = err instanceof Error ? err.message : 'Action failed.';
        void vscode.window.showErrorMessage('Code Insights · ' + this.error);
        await this.refresh();
      });
    });
    const url = (file: string) => view.asWebviewUri(vscode.Uri.joinPath(base, file));
    const src = view.cspSource;
    const nonce = randomBytes(16).toString('hex');
    view.html =
      '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
      '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src ' +
      src +
      " 'nonce-" +
      nonce +
      "'; script-src " +
      src +
      "; base-uri 'none'; form-action 'none'\">" +
      '<link rel="stylesheet" href="' +
      url('media/panel.css') +
      '"></head><body><main id="app" data-nonce="' +
      nonce +
      '"></main>' +
      '<script src="' +
      url('dist/panel.js') +
      '"></script></body></html>';
  }
  private stop() {
    this.pending?.abort();
    this.pending = undefined;
  }
  async open(key: string, mode = 'learn') {
    this.rendered?.(false);
    this.stop();
    this.entry = this.library.catalog.get(key);
    this.other = undefined;
    this.comparing = mode === 'compare' ? { left: key } : undefined;
    this.tab =
      mode === 'ai' && enabled() ? 'ai' : mode === 'test' ? 'test' : this.comparing ? 'compare' : 'learn';
    this.chat = undefined;
    this.error = this.draft = '';
    this.review = '';
    this.play.select(this.entry);
    await vscode.commands.executeCommand('code-insights.insight.focus');
    await this.library.remember(key);
    const ready = new Promise<boolean>((resolve) => {
      const timeout = setTimeout(() => {
        this.rendered = undefined;
        void vscode.window.showWarningMessage(
          'Code Insights could not display the panel. Reload the VS Code window or reinstall the extension.',
        );
        resolve(false);
      }, 10000);
      this.rendered = (success) => {
        clearTimeout(timeout);
        this.rendered = undefined;
        resolve(success);
      };
    });
    await this.refresh();
    return (await ready) ? key : undefined;
  }
  async refresh() {
    const sidebar = this.sidebar;
    if (!sidebar || !this.entry) {
      return;
    }
    const rev = ++this.revision;
    const session = this.tab === 'ai' && enabled() ? await this.ai.cached() : undefined;
    if (rev !== this.revision || this.sidebar !== sidebar) {
      return;
    }
    if (this.tab === 'ai' && session?.account !== this.store?.owner) {
      this.stop();
      this.chat = undefined;
      this.store = session ? new ChatStore(this.context.globalStorageUri.fsPath, session.account) : undefined;
      this.draft = '';
    }
    if (session && this.review) {
      this.draft = this.review;
      this.review = '';
      this.chat = this.store?.create(this.entry.key, false);
    }
    let chats: SavedChat[] = [];
    if (session && this.store) {
      try {
        chats = this.store.list();
        this.chat ??= chats.find((c) => c.functionKey === this.entry?.key);
      } catch (err) {
        this.error = (err as Error).message;
      }
    }
    await sidebar.webview.postMessage({
      revision: rev,
      play: this.tab === 'test' ? this.play.state(this.entry) : undefined,
      entry: this.entry,
      other: this.other,
      comparing: this.comparing,
      tab: this.tab,
      enabled: enabled(),
      favorite: this.library.favorite(this.entry.key),
      provider: this.ai.label,
      hosted: this.ai.mode === 'hosted',
      email: session?.email,
      account: session && this.ai.account?.email === session.email ? this.ai.account : undefined,
      pending: !!this.pending,
      error: this.error,
      draft: this.draft,
      legacy: !!session && this.store?.legacy,
      chats: chats.map(({ id, title, functionKey, updatedAt }) => ({ id, title, functionKey, updatedAt })),
      chat: session && this.chat,
    });
    if (this.tab === 'learn' && this.library.manager.packs.find(this.entry.library)) {
      void this.play.installed(this.entry.library).then(version => {
        if (version && rev === this.revision && sidebar === this.sidebar) {
          void sidebar.webview.postMessage({kind:'version', revision:rev, version});
        }
      }).catch(() => { /* An unavailable interpreter must not block offline help. */ });
    }
  }
  private async receive(msg: Message) {
    if (!this.entry || !msg) {
      return;
    }
    if (msg.action === 'rendered') {
      if (Number(msg.value) === this.revision) {
        this.rendered?.(true);
      }
      return;
    }
    const value = String(msg.value ?? '');
    if (msg.action === 'ready') {
      return this.refresh();
    }
    if (msg.action === 'copy') {
      await vscode.env.clipboard.writeText(value);
      vscode.window.setStatusBarMessage('Code Insights · Copied', 1500);
      return;
    }
    if (this.pending && msg.action !== 'stop') {
      return;
    }
    this.error = '';
    if (msg.action.startsWith('play.') && this.tab === 'test') {
      return this.play.handle(this.entry, msg);
    }
    switch (msg.action) {
      case 'explain':
      case 'fix':
        if (!enabled() || this.tab !== 'test') {
          return;
        }
        this.review = this.play.question(msg.action) ?? '';
        if (!this.review) {
          return;
        }
        this.tab = 'ai';
        break;
      case 'apply': {
        const target = this.entry;
        if (this.tab !== 'ai' || !enabled() || !value.trim()) {
          return;
        }
        if (
          !(await vscode.window.showWarningMessage(
            'Replace the playground draft with this suggestion?',
            {
              modal: true,
              detail: 'Review generated code before running it. Nothing will run automatically.',
            },
            'Apply',
          ))
        ) {
          return;
        }
        if (this.entry !== target || this.tab !== 'ai') {
          return;
        }
        this.play.apply(target, target.language === 'python' ? completePythonImports(value) : value);
        this.tab = 'test';
        break;
      }
      case 'stop':
        this.stop();
        this.error = 'Stopped. Your question is ready to retry.';
        break;
      case 'tab':
        if (['learn', 'test', 'ai', 'compare'].includes(value)) {
          if (value !== 'ai') {
            this.review = '';
          }
          this.tab = value;
        }
        break;
      case 'favorite':
        await this.library.toggle(this.entry.key);
        break;
      case 'search':
        return vscode.commands.executeCommand('code-insights.search');
      case 'compare':
        this.comparing = { left: this.entry.key, right: value === 'edit' ? this.other?.key : undefined };
        this.tab = 'compare';
        break;
      case 'pickSide': {
        const pair = this.comparing;
        if (!pair || this.tab !== 'compare' || (value !== 'left' && value !== 'right')) {
          return;
        }
        const left = value === 'left';
        const key = await this.library.pick(
          left ? pair.right : pair.left,
          left ? 'Comparing with' : 'Comparing to',
        );
        if (!key || pair !== this.comparing || this.tab !== 'compare') {
          return;
        }
        pair[value] = key;
        break;
      }
      case 'cancelCompare':
        this.comparing = undefined;
        this.tab = this.other ? 'compare' : 'learn';
        break;
      case 'showComparison': {
        const pair = this.comparing;
        if (!pair?.right || this.tab !== 'compare' || pair.left === pair.right) {
          return;
        }
        if (
          !(await this.library.manager.ensure(pair.left)) ||
          !(await this.library.manager.ensure(pair.right))
        ) {
          return;
        }
        if (this.entry.key !== pair.left) {
          this.entry = this.library.catalog.get(pair.left);
          this.chat = undefined;
          this.draft = '';
          this.play.select(this.entry);
        }
        this.other = this.library.catalog.get(pair.right);
        this.comparing = undefined;
        break;
      }
      case 'configure':
        await this.ai.configure();
        break;
      case 'account':
        await this.ai.billing();
        break;
      case 'login':
        if ((await this.ai.signIn()) && this.ai.mode === 'hosted') {
          await this.ai.usage();
        }
        break;
      default: {
        const store = this.store;
        if (!store || this.tab !== 'ai' || !enabled()) {
          return;
        }
        switch (msg.action) {
          case 'import':
            if (
              await vscode.window.showInformationMessage(
                'Copy unexpired v0.4 chats into this local account history?',
                { modal: true },
                'Import',
              )
            ) {
              store.importLegacy();
            }
            break;
          case 'new':
            this.chat = store.create(this.entry.key, value === 'temp');
            this.draft = '';
            break;
          case 'select': {
            const selected = store.get(value);
            if (selected && (await this.library.manager.ensure(selected.functionKey))) {
              this.chat = selected;
              this.entry = this.library.catalog.get(selected.functionKey);
              this.other = undefined;
              this.comparing = undefined;
              this.draft = '';
              this.play.select(this.entry);
            }
            break;
          }
          case 'rename': {
            if (!this.chat) {
              return;
            }
            const chat = this.chat;
            const title = await vscode.window.showInputBox({
              title: 'Rename conversation',
              value: chat.title,
            });
            if (title?.trim() && this.chat === chat) {
              this.chat = store.save({ ...chat, title: title.trim().slice(0, 100) });
            }
            break;
          }
          case 'delete': {
            const chat = value ? store.get(value) : this.chat;
            if (typeof msg.question === 'string') {
              this.draft = msg.question.slice(0, 8000);
            }
            if (
              chat &&
              (await vscode.window.showWarningMessage(
                'Delete “' + chat.title + '” and its checkpoints?',
                { modal: true },
                'Delete',
              )) &&
              this.store === store &&
              !this.pending
            ) {
              store.delete(chat.id);
              if (this.chat?.id === chat.id) {
                this.chat = store.create(this.entry.key, false);
                this.draft = '';
              }
            }
            break;
          }
          case 'branch':
            if (this.chat) {
              this.chat = store.save(store.branch(this.chat, Number(value)));
              this.draft = '';
            }
            break;
          case 'compact':
            if (this.chat) {
              this.chat = store.save({ ...this.chat, compact: !this.chat.compact });
            }
            break;
          case 'send':
          case 'regenerate':
            return this.ask(store, msg);
        }
      }
    }
    await this.refresh();
  }
  private async ask(store: ChatStore, msg: Message) {
    if (!this.entry) {
      return;
    }
    const original = this.chat ?? store.create(this.entry.key, false);
    const regenerate = msg.action === 'regenerate';
    const question = (regenerate ? original.messages.at(-2)?.content : String(msg.value ?? '').trim()) ?? '';
    if (!question || question.length > 8000) {
      throw new Error('Enter up to 8,000 characters.');
    }
    const chat = regenerate ? store.branch(original, original.messages.length - 2) : original;
    const preferences = answerPreferences(msg.style, msg.length);
    const controller = (this.pending = new AbortController());
    this.chat = original;
    this.draft = question;
    try {
      await this.refresh();
      const session = await this.ai.cached();
      if (!session || session.account !== store.owner || this.pending !== controller) {
        return;
      }
      const reply = await this.ai.ask(
        session,
        this.entry,
        chat.messages,
        question,
        preferences,
        !!msg.general,
        !!chat.compact,
        controller.signal,
      );
      if (this.pending !== controller || controller.signal.aborted) {
        return;
      }
      this.chat = store.commit(chat, question, reply.text, reply.omitted);
      this.draft = '';
    } catch (err) {
      if (this.pending === controller) {
        this.error = err instanceof Error ? err.message : 'Could not get an answer.';
      }
    } finally {
      if (this.pending === controller) {
        this.pending = undefined;
        await this.refresh();
      }
    }
  }
}
