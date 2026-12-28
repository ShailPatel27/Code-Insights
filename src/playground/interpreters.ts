import * as vscode from 'vscode';
import { access } from 'node:fs/promises';
import { constants } from 'node:fs';
import { basename, delimiter, isAbsolute, join } from 'node:path';

type PythonApi = {
  environments: {
    getActiveEnvironmentPath(uri?: vscode.Uri): { path: string };
    resolveEnvironment(path: string): Promise<{ executable: { uri?: vscode.Uri } } | undefined>;
  };
};

export async function candidates() {
  if (!vscode.workspace.isTrusted) {
    return [];
  }
  const choices = new Map<string, string>();
  const add = async (path: string | undefined, label: string) => {
    if (!path || !isAbsolute(path) || choices.has(path)) {
      return;
    }
    try {
      await access(path, constants.X_OK);
      choices.set(path, label);
    } catch {
      /* skip stale environments */
    }
  };
  const folders = vscode.workspace.workspaceFolders ?? [];
  const file = vscode.window.activeTextEditor?.document.uri ?? folders[0]?.uri;
  try {
    const api = await vscode.extensions.getExtension<PythonApi>('ms-python.python')?.activate();
    if (api?.environments) {
      const active = api.environments.getActiveEnvironmentPath(file);
      const selected = await api.environments.resolveEnvironment(active.path);
      await add(selected?.executable.uri?.fsPath, 'VS Code Python');
    }
  } catch {
    /* Python extension is optional */
  }
  const windows = process.platform === 'win32';
  for (const folder of folders) {
    for (const name of ['.venv', 'venv']) {
      await add(
        join(folder.uri.fsPath, name, windows ? 'Scripts/python.exe' : 'bin/python'),
        folder.name + '/' + name,
      );
    }
  }
  for (const dir of (process.env.PATH ?? '').split(delimiter)) {
    if (!isAbsolute(dir) || (windows && /\\WindowsApps\\?$/i.test(dir))) {
      continue;
    }
    for (const name of windows ? ['python.exe', 'python3.exe'] : ['python3', 'python']) {
      await add(join(dir, name), basename(dir) + ' · ' + name);
    }
  }
  return Array.from(choices, ([description, label]) => ({ label, description }));
}

export async function choosePython() {
  if (!vscode.workspace.isTrusted) {
    return;
  }
  const items = await candidates();
  const picked = await vscode.window.showQuickPick(
    [...items, { label: 'Browse for Python executable…', description: '' }],
    { title: 'Choose Python for this workspace', matchOnDescription: true },
  );
  if (!picked) {
    return;
  }
  if (picked.description) {
    return picked.description;
  }
  const [file] =
    (await vscode.window.showOpenDialog({
      title: 'Choose Python executable',
      canSelectMany: false,
      canSelectFolders: false,
    })) ?? [];
  return file?.fsPath;
}

export async function javaExecutable() {
  const name = process.platform === 'win32' ? 'java.exe' : 'java';
  const configured = vscode.workspace.getConfiguration('code-insights').get<string>('javaPath');
  const home = process.env.JAVA_HOME;
  const paths = [
    configured,
    home && join(home, 'bin', name),
    ...(process.env.PATH ?? '').split(delimiter).map((dir) => join(dir, name)),
  ];
  for (const path of paths) {
    if (!path || !isAbsolute(path)) {
      continue;
    }
    try {
      await access(path, constants.X_OK);
      return path;
    } catch {
      // Continue to the next configured runtime.
    }
  }
}
export async function chooseJava() {
  if (!vscode.workspace.isTrusted) {
    return;
  }
  const files = await vscode.window.showOpenDialog({
    title: 'Choose java executable from JDK 11 or newer',
    canSelectMany: false,
    canSelectFolders: false,
  });
  return files?.[0]?.fsPath;
}
