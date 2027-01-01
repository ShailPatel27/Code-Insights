/* Run after test:installed. Launch only the isolated VS Code and extension directories. */
const { _electron: electron } = require('playwright-core');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve('.vscode-test');
async function run() {
  const profile = fs
    .readdirSync(root)
    .filter((d) => d.startsWith('profile-') && fs.existsSync(path.join(root, d, 'passed.json')))
    .sort(
      (a, b) =>
        fs.statSync(path.join(root, b, 'passed.json')).mtimeMs -
        fs.statSync(path.join(root, a, 'passed.json')).mtimeMs,
    )[0];
  assert.ok(profile, 'Run npm run test:installed first');
  const receipt = JSON.parse(fs.readFileSync(path.join(root, profile, 'passed.json'), 'utf8'));
  const exe = process.env.INSIGHTS_TEST_VSCODE || receipt.executable;
  assert.ok(exe && fs.existsSync(exe), 'Run npm run test:installed to select a VS Code executable.');
  const data = fs.mkdtempSync(path.join(root, 'play-ui-'));
  fs.mkdirSync(path.join(data, 'User'));
  fs.writeFileSync(
    path.join(data, 'User/settings.json'),
    JSON.stringify({
      'window.dialogStyle': 'custom',
      'extensions.autoUpdate': false,
      'extensions.autoCheckUpdates': false,
      'telemetry.telemetryLevel': 'off',
      'workbench.startupEditor': 'none',
      'git.enabled': false,
    }),
  );
  const env = { ...process.env };
  for (const key of Object.keys(env))
    if (/^(CODE_INSIGHTS_|GEMINI_|OPENAI_|ELECTRON_RUN_AS_NODE|VSCODE_)/.test(key)) delete env[key];
  const app = await electron.launch({
    executablePath: exe,
    cwd: data,
    env,
    args: [
      '--user-data-dir=' + data,
      '--extensions-dir=' + path.join(root, profile, 'extensions'),
      '--skip-welcome',
      '--skip-release-notes',
      '--disable-telemetry',
      '--disable-updates',
      '--disable-gpu',
    ],
  });
  const page = await app.firstWindow();
  page.setDefaultTimeout(30000);
  try {
    await page.locator('.monaco-workbench').waitFor();
    // Wait for contributed views before querying the command palette on a cold start.
    await page.locator('.activitybar [aria-label*="Code Insights"]').first().waitFor({
      state: 'attached',
      timeout: 60000,
    });
    async function focus(name) {
      await page.keyboard.press('F1');
      const input = page.locator('.quick-input-widget input').first();
      const command = 'Focus on ' + name + ' View';
      await input.fill('>Code Insights: ' + command);
      await page.locator('.quick-input-list .monaco-list-row').filter({ hasText: command }).first().click();
    }
    await focus('Library');
    const library = page.locator('.part.sidebar').getByText('Python', { exact: true }).first();
    await library.waitFor();
    await page.locator('.part.sidebar').getByText('Manage Libraries', {exact:true}).first().click();
    const picker = page.locator('.quick-input-widget');
    const search = picker.locator('input').first();
    const row = (text) => picker.locator('.quick-input-list .monaco-list-row').filter({hasText:text}).first();
    await row('Check for updates').click();
    await row('Check for updates').waitFor();
    await search.fill('numpy');
    await row('numpy').click();
    await row('Check for updates').waitFor({timeout:45000});
    await search.fill('numpy');
    await row('Installed').click();
    await row('Remove').click();
    await row('Check for updates').waitFor();
    await search.fill('numpy');
    await row('Available').waitFor();
    await page.keyboard.press('Escape');
    console.log('Library Manager checked for updates, installed NumPy and removed it.');
    await focus('Insight');
    async function frame(selector) {
      for (let i = 0; i < 150; i++) {
        for (const f of page.frames())
          if (
            await f
              .locator(selector)
              .count()
              .catch(() => 0)
          )
            return f;
        await page.waitForTimeout(100);
      }
      throw Error('Missing ' + selector);
    }
    const view = await frame('#app nav');
    const left = await library.boundingBox();
    const right = await view.locator('#app nav').boundingBox();
    const secondary = await page.locator('.part.auxiliarybar').boundingBox();
    assert.ok(
      left && right && secondary && right.x >= secondary.x - 1 && left.x + left.width < right.x,
      'Expected the Library on the left and Insight in the right sidebar',
    );
    console.log('Installed layout verified. Library and Insight visible on opposite sides.');
    await view.getByRole('button', { name: 'Test', exact: true }).click();
    const editor = view.locator('.cm-content');
    await editor.click();
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
    await page.keyboard.insertText('print(6 * 7)');
    await view.locator('.actions .primary').click();
    await page.getByRole('button', { name: /Run Python/ }).click();
    await view.locator('.status.success').waitFor();
    assert.equal((await view.locator('.stdout').innerText()).trim(), '42');
    await view.getByRole('button', { name: 'Learn', exact: true }).click();
    await view.locator('.insight').waitFor();
    await view.getByRole('button', { name: 'Test', exact: true }).click();
    await view.locator('.status.success').waitFor();
    assert.equal((await view.locator('.stdout').innerText()).trim(), '42');
    assert.match(await editor.innerText(), /print\(6 \* 7\)/);
    await view.getByText('Execution history (1)').click();
    await view.locator('.runs .danger').click();
    await view.getByText('Execution history (0)').waitFor();
    await view.getByRole('button', { name: 'Search', exact: true }).click();
    await search.fill('remove duplicates from a list');
    await row('dict.fromkeys').click();
    await view.getByRole('heading', { name: 'dict.fromkeys', exact: true }).waitFor();
    await view.getByText('Remove duplicates without changing order').click();
    await view.locator('.expected pre:visible').waitFor();
    console.log('Offline task search and example preview passed.');
    console.log(
      'Installed UI passed: Python consent, execution, sidebar tab switching, draft, output and history.',
    );
  } catch (err) {
    await page.screenshot({ path: path.join(root, 'play-ui-error.png') });
    throw err;
  } finally {
    await app.close();
  }
}
run().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
