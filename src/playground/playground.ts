import * as vscode from 'vscode';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import type { Insight } from '../data/insightsLoader';
import { candidates, choosePython, chooseJava, javaExecutable } from './interpreters';
import { execute, maxCode, type Result } from './runner';
import { remember, type Experiment } from './history';
import { distributions, installedVersions } from './versions';

type Draft = { code: string; stdin: string; mode?: string; fields?: Record<string, string | boolean> };
type Display = Partial<Omit<Result, 'status'>> & {
  status: Result['status'] | 'running' | 'installing';
  code?: string;
};
export type PlayMessage = { action: string; key?: string; value?: string; draft?: Draft };
const historyKey = 'playground.history';
const javaKey = 'playground.java';
const pythonKey = 'playground.python';
const settings = () => vscode.workspace.getConfiguration('code-insights');

export class Playground {
  private drafts = new Map<string, Draft>();
  private controller?: AbortController;
  private approved?: string;
  private java?: string;
  private language = 'python';
  private python?: string;
  private result?: Display;
  private key?: string;
  private busy = false;
  private lastEditor?: vscode.TextEditor;
  private metadata?: { path: string; until: number; names: Promise<string[]> };
  async installed(library: string) {
    if (!vscode.workspace.isTrusted) {return;}
    const path = this.python ?? (await candidates())[0]?.description;
    if (!path) {return;}
    if (path !== this.metadata?.path || this.metadata.until < Date.now()) {
      this.metadata = { path, until: Date.now() + 30000, names: distributions(path) };
    }
    const versions = installedVersions(library, await this.metadata.names);
    return versions.length ? versions.join(', ') : undefined;
  }

  constructor(
    private context: vscode.ExtensionContext,
    private post: (message: unknown) => void,
  ) {
    this.java = context.workspaceState.get<string>(javaKey);
    this.python = context.workspaceState.get<string>(pythonKey);
    this.lastEditor = vscode.window.activeTextEditor;
    context.subscriptions.push(
      vscode.window.onDidChangeActiveTextEditor((editor) => {
        if (editor) {
          this.lastEditor = editor;
        }
      }),
    );
  }
  private get history() {
    return settings().get('playgroundHistory', true)
      ? this.context.workspaceState.get<Experiment[]>(historyKey, [])
      : [];
  }
  clear() {
    return this.context.workspaceState.update(historyKey, undefined);
  }
  select({ key, language }: Insight) {
    this.language = language;
    if (this.key !== key) {
      this.stop();
      this.key = key;
      this.result = undefined;
    }
  }
  stop() {
    this.controller?.abort();
  }
  dispose() {
    this.stop();
    this.drafts.clear();
    this.result = undefined;
  }
  state(entry: Insight) {
    this.select(entry);
    return {
      trusted: vscode.workspace.isTrusted,
      runtime: this.language === 'java' ? this.java : this.python,
      draft: this.drafts.get(entry.key) ?? {
        code: entry.example,
        stdin: entry.key === 'input' ? '21\n' : '',
      },
      result: this.result,
      historyEnabled: settings().get('playgroundHistory', true),
      history: this.history.filter((row) => row.key === entry.key),
    };
  }
  private output(streaming = false) {
    this.post({
      kind: 'output',
      key: this.key,
      result: this.result,
      runtime: this.language === 'java' ? this.java : this.python,
      history: streaming ? [] : this.history.filter((row) => row.key === this.key),
    });
  }
  apply(entry: Insight, code: string) {
    if (this.busy || code.length > maxCode) {
      throw Error('Stop execution or shorten the snippet first.');
    }
    this.select(entry);
    this.drafts.set(entry.key, { code, stdin: '' });
    this.result = undefined;
  }
  question(action: string) {
    const r = this.result;
    if (!r?.code || r.status === 'running') {
      return;
    }
    const language = this.language === 'java' ? 'Java' : 'Python';
    const lead =
      action === 'fix'
        ? 'Suggest a fix and show the complete corrected ' +
          language +
          ' snippet in a ' +
          language +
          ' code block.'
        : r.status === 'success'
          ? 'Explain this ' + language + ' result.'
          : 'Explain this ' + language + ' error.';
    const versions = Object.entries(r.versions ?? {})
      .map(([name, v]) => name + ' ' + v)
      .join(', ');
    const snippet = r.code.length > 4600 ? r.code.slice(0, 4600) + '\n… truncated' : r.code;
    const output = [r.stdout, r.stderr].filter(Boolean).join('\n');
    return [
      lead,
      versions,
      '~~~' + this.language,
      snippet,
      '~~~',
      r.status,
      output.length > 2600 ? '… truncated\n' + output.slice(-2600) : output,
    ]
      .join('\n')
      .slice(0, 8000);
  }
  private save(key: string, draft?: Draft) {
    if (
      !draft ||
      typeof draft.code !== 'string' ||
      typeof draft.stdin !== 'string' ||
      draft.code.length > maxCode ||
      draft.stdin.length > maxCode
    ) {
      throw Error('Use up to 65,536 characters each for code and input.');
    }
    this.drafts.delete(key);
    this.drafts.set(key, draft);
    if (this.drafts.size > 20) {
      this.drafts.delete(this.drafts.keys().next().value!);
    }
    return draft;
  }
  private async pick(java = false) {
    const path = java ? await chooseJava() : await choosePython();
    if (path) {
      if (path !== (java ? this.java : this.python)) {
        this.result = undefined;
      }
      if (java) {
        this.java = path;
      } else {
        this.python = path;
      }
      await this.context.workspaceState.update(java ? javaKey : pythonKey, path);
      this.output();
    }
    return path;
  }
  async handle(entry: Insight, msg: PlayMessage) {
    if (msg.key !== entry.key) {
      return;
    }
    this.select(entry);
    const java = entry.language === 'java';
    const lang = java ? 'Java' : 'Python';
    const action = msg.action.slice('play.'.length);
    if (action === 'stop') {
      this.stop();
      return;
    }
    if (action === 'delete') {
      await this.context.workspaceState.update(
        historyKey,
        this.history.filter((row) => row.key !== entry.key || row.id !== msg.value),
      );
      this.output();
      return;
    }
    if (action === 'choose' && !this.busy) {
      await this.pick(java);
      return;
    }
    if (!java && action === 'pipCopy' && this.result?.missing) {
      const interpreter = this.python ?? 'python';
      const command =
        process.platform === 'win32'
          ? "& '" + interpreter.replaceAll("'", "''") + "'"
          : "'" + interpreter.replaceAll("'", "'\\''") + "'";
      const pkg = this.result.missing;
      await vscode.env.clipboard.writeText(command + ' -m pip install ' + (pkg.includes('[') ? '"' + pkg + '"' : pkg));
      return;
    }
    const draft = this.save(entry.key, msg.draft);
    if (action === 'insert') {
      const editor = this.lastEditor;
      if (
        !editor ||
        editor.document.languageId !== entry.language ||
        !vscode.window.visibleTextEditors.includes(editor)
      ) {
        await vscode.window.showTextDocument(
          await vscode.workspace.openTextDocument({ language: entry.language, content: draft.code }),
        );
      } else if (!(await editor.edit((edit) => edit.insert(editor.selection.active, draft.code)))) {
        throw Error('Could not insert into this editor.');
      }
      return;
    }
    if (this.busy) {
      return;
    }
    if (action === 'reset') {
      this.result = undefined;
      this.output();
      return;
    }
    if (action !== 'run' && action !== 'install') {
      return;
    }
    if (!['java', 'python'].includes(entry.language)) {
      throw Error('This language does not have a playground runtime yet.');
    }
    if (!vscode.workspace.isTrusted) {
      throw Error(lang + ' execution requires a trusted workspace.');
    }
    const install = !java && action === 'install' ? this.result?.missing : undefined;
    if (action === 'install' && !install) {
      return;
    }
    this.busy = true;
    const controller = (this.controller = new AbortController());
    const { signal } = controller;
    try {
      const executable = java
        ? (this.java ?? (await javaExecutable()) ?? (await this.pick(true)))
        : (this.python ?? (await candidates())[0]?.description ?? (await this.pick()));
      if (!executable || signal.aborted || this.key !== entry.key) {
        return;
      }
      if (java) {
        this.java = executable;
      } else {
        this.python = executable;
      }
      if (install || this.approved !== executable) {
        const yes = install ? 'Install' : 'Run ' + lang;
        const title = install
          ? 'Install ' + install + ' with pip?'
          : 'Run local ' + lang + ' code in this workspace?';
        const detail = install
          ? 'This downloads packages and changes this environment.'
          : 'Only run code you trust. It can read or change files, access the network and start processes with your permissions. This is not a sandbox. Approval lasts for this interpreter in this window.' +
            (settings().get('playgroundHistory', true)
              ? ' Executed code is saved in workspace history. Disable playground history in Settings to opt out.'
              : '');
        if (
          (await vscode.window.showWarningMessage(
            title,
            { modal: true, detail: executable + '\n\n' + detail },
            yes,
          )) !== yes
        ) {
          return;
        }
        if (!install) {
          this.approved = executable;
        }
      }
      if (signal.aborted || this.key !== entry.key || !vscode.workspace.isTrusted) {
        return;
      }
      const display: Display = {
        status: install ? 'installing' : 'running',
        code: install ? undefined : draft.code,
      };
      this.result = display;
      this.output();
      const result = await execute({
        executable,
        signal,
        timeout: install ? 120000 : settings().get<number>('playgroundTimeout', 10) * 1000,
        stream: (stdout, stderr) => {
          if (this.result === display) {
            Object.assign(display, { stdout, stderr });
            this.output(true);
          }
        },
        ...(install
          ? { install }
          : {
              language: entry.language,
              script: join(this.context.extensionPath, 'runtime', 'play.py'),
              library: entry.library,
              code: draft.code,
              stdin: draft.stdin,
            }),
      });
      if (this.result !== display) {
        return;
      }
      Object.assign(display, result);
      if (install && result.status === 'success') {
        display.stdout = 'Installed ' + install + '. Run your code again.';
      }
      if (!install && settings().get('playgroundHistory', true)) {
        await this.context.workspaceState.update(
          historyKey,
          remember(this.history, {
            id: randomUUID(),
            time: Date.now(),
            key: entry.key,
            code: draft.code,
            ms: result.ms,
            status: result.status,
          }),
        );
      }
    } catch (err) {
      if (this.key === entry.key) {
        this.result = { status: 'failed', stderr: (err as Error).message };
      }
    } finally {
      this.busy = false;
      this.controller = undefined;
      this.output();
    }
  }
}
