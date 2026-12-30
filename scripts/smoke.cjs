const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { downloadAndUnzipVSCode } = require('@vscode/test-electron');
const root = path.resolve(__dirname, '..');
const dir = path.join(root, '.vscode-test');
const pkg = require('../package.json');

async function smoke() {
  fs.mkdirSync(dir, { recursive: true });
  const profile = fs.mkdtempSync(path.join(dir, 'profile-'));
  const ext = path.join(profile, 'extensions');
  const data = path.join(profile, 'data');
  fs.mkdirSync(path.join(data, 'User'), { recursive: true });
  fs.writeFileSync(
    path.join(data, 'User/settings.json'),
    JSON.stringify({
      'extensions.autoCheckUpdates': false,
      'extensions.autoUpdate': false,
      'telemetry.telemetryLevel': 'off',
      'git.enabled': false,
    }),
  );
  const args = [
    '--extensions-dir=' + ext,
    '--user-data-dir=' + data,
    '--disable-telemetry',
    '--disable-updates',
  ];
  const harness = path.join(profile, 'harness');
  fs.mkdirSync(harness);
  fs.writeFileSync(
    path.join(harness, 'package.json'),
    JSON.stringify({
      name: 'insights-install-test',
      publisher: 'local',
      version: '1.0.0',
      engines: { vscode: '*' },
    }),
  );
  const cached = fs
    .readdirSync(dir)
    .filter((d) => d.startsWith('vscode-win32-'))
    .sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))
    .map((d) => path.join(dir, d, 'Code.exe'))
    .find((p) => fs.existsSync(p));
  const exe = process.env.INSIGHTS_TEST_VSCODE || cached || (await downloadAndUnzipVSCode('stable'));
  const base =
    process.platform === 'darwin' ? path.resolve(path.dirname(exe), '../Resources') : path.dirname(exe);
  const cli = [base, ...fs.readdirSync(base).map((d) => path.join(base, d))]
    .flatMap((folder) => ['resources/app/out/cli.js', 'app/out/cli.js'].map((s) => path.join(folder, s)))
    .find((file) => fs.existsSync(file));
  if (!cli) throw Error('Cannot locate the VS Code CLI for ' + exe);
  const vsix = path.join(root, pkg.name + '-' + pkg.version + '.vsix');
  const env = { ...process.env };
  for (const k of Object.keys(env))
    if (/^(CODE_INSIGHTS_|GEMINI_|OPENAI_|ELECTRON_RUN_AS_NODE|VSCODE_)/.test(k)) delete env[k];
  function run(argv, extra = {}) {
    const result = spawnSync(exe, argv, {
      stdio: 'inherit',
      windowsHide: true,
      cwd: profile,
      timeout: 90000,
      env: { ...env, ...extra },
    });
    if (result.error) throw result.error;
    if (result.status !== 0) throw Error('VS Code exited with ' + result.status);
  }
  if (process.argv.includes('--upgrade')) {
    const previous = path.join(root, 'code-insights-1.0.0.vsix');
    if (!fs.existsSync(previous)) throw Error('The upgrade check needs code-insights-1.0.0.vsix.');
    run([cli, ...args, '--install-extension', previous], { ELECTRON_RUN_AS_NODE: '1' });
    const old = fs.readdirSync(ext).find((name) => name.toLowerCase() === 'lenex.code-insights-1.0.0');
    if (!old) throw Error('VS Code did not install 1.0.0 before the upgrade.');
  }
  run([cli, ...args, '--install-extension', vsix], { ELECTRON_RUN_AS_NODE: '1' });
  const receipt = path.join(profile, 'passed.json');
  run(
    [
      ...args,
      '--skip-welcome',
      '--skip-release-notes',
      '--disable-gpu',
      '--extensionDevelopmentPath=' + harness,
      '--extensionTestsPath=' + path.join(__dirname, 'installed.cjs'),
    ],
    { INSIGHTS_RECEIPT: receipt, INSIGHTS_EXTENSIONS: ext, INSIGHTS_TEST_VSCODE: exe },
  );
  console.log('Installed profile passed:', fs.readFileSync(receipt, 'utf8'));
}
smoke().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
