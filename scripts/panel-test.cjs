const { chromium } = require('playwright-core');
const { strict: assert } = require('node:assert');
const fs = require('node:fs');

const theme =
  ':root {--vscode-editor-background:#181818;--vscode-foreground:#c7c7c7;--vscode-editor-foreground:#d4d4d4;--vscode-textLink-foreground:#62b4ff;--vscode-button-background:#0078d4;--vscode-button-foreground:white;--vscode-button-hoverBackground:#026ec1;--vscode-font-size:14px;--vscode-editor-font-size:14px;--vscode-editor-font-family:Consolas,monospace;--vscode-font-family:"Segoe UI",sans-serif;--vscode-descriptionForeground:#aaa;--vscode-panel-border:#3b3b3b;--vscode-input-background:#252525;--vscode-input-foreground:#ccc;--vscode-dropdown-background:#333;--vscode-dropdown-foreground:#eee;--vscode-editorWarning-foreground:#d8b175}';
async function run() {
  const path =
    process.env.CHROME_PATH ||
    [
      'C:/Program Files/Google/Chrome/Application/chrome.exe',
      'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
      '/usr/bin/chromium',
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    ].find((x) => fs.existsSync(x));
  const browser = await chromium.launch({ executablePath: path, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 600, height: 760 } });
    page.setDefaultTimeout(3000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setContent('<style>' + theme + '</style><main id="app"></main>');
    await page.addStyleTag({ path: 'media/panel.css' });
    await page.evaluate(() => {
      window.events = [];
      window.acquireVsCodeApi = () => ({
        postMessage: (m) => window.events.push(m),
        getState: () => undefined,
        setState: () => {},
      });
    });
    await page.addScriptTag({ path: 'dist/panel.js' });
    const catalog = require('./test-data.cjs').load();
    const state = {
      tab: 'learn',
      entry: catalog.get('list.sort'),
      enabled: true,
      provider: 'Code Insights',
      hosted: true,
      chats: [],
    };
    const render = async (extra) => {
      Object.assign(state, extra);
      await page.evaluate((data) => window.dispatchEvent(new MessageEvent('message', { data })), state);
      assert.deepEqual(errors, []);
      assert.deepEqual(
        await page.locator('nav .tools button').evaluateAll((nodes) => nodes.map((n) => n.title)),
        ['Toggle favorite', 'Search'],
      );
      const width = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(width < 2, 'Horizontal overflow: ' + width);
    };
    async function click(text, action) {
      await page.getByRole('button', { name: text, exact: true }).click();
      assert.equal(await page.evaluate(() => window.events.at(-1).action), action);
    }
    fs.mkdirSync('.vscode-test', { recursive: true });
    await render({});
    assert.match(await page.locator('.param-note').last().innerText(), /Default False/);
    await page.getByText('Reverse the order in place').click();
    assert.equal(await page.locator('.expected pre:visible').innerText(), '[8, 5, 3]');
    await page.getByText('Reverse the order in place').click();
    await page.evaluate(()=>window.dispatchEvent(new MessageEvent('message',{data:{kind:'version',version:'numpy 2.6.0',revision:10}})));
    assert.equal(await page.locator('.installed-version').innerText(), '');
    assert.equal(await page.locator('.note .label').textContent(), 'Note');
    await click('Compare', 'compare');
    await click('Compare with…', 'compare');
    await page.screenshot({ path: '.vscode-test/learn.png', fullPage: true });
    await render({ tab: 'compare', comparing: { left: 'list.sort' } });
    const pickers = page.locator('.function-picker');
    assert.equal(await pickers.count(), 2);
    assert.match(await pickers.first().textContent(), /list.sort/);
    assert.match(await pickers.last().textContent(), /Select a function/);
    assert.ok(await page.getByRole('button', { name: 'Compare functions' }).isDisabled());
    for (const [i, side] of ['left', 'right'].entries()) {
      await pickers.nth(i).click();
      assert.equal(await page.evaluate(() => window.events.at(-1).value), side);
    }
    await render({ comparing: { left: 'list.sort', right: 'sorted' } });
    await click('Compare functions', 'showComparison');
    await render({ tab: 'compare', comparing: undefined, other: catalog.get('sorted') });
    await click('Compare something else', 'compare');
    assert.equal(await page.evaluate(() => window.events.at(-1).value), 'edit');
    assert.equal(await page.locator('.comparison .parameters').count(), 2);
    assert.equal(
      await page
        .locator('.comparison .param')
        .first()
        .evaluate((n) => getComputedStyle(n).display),
      'block',
    );
    const entry = catalog.get('numpy.mean');
    const play = {
      trusted: true,
      draft: { code: entry.example, stdin: '' },
      historyEnabled: true,
      history: [],
    };
    await render({ tab: 'test', entry, play, other: undefined });
    await click('Copy', 'copy');
    const editor = page.locator('.cm-content');
    await editor.click();
    await editor.press('Control+Enter');
    assert.equal(await page.evaluate(() => window.events.at(-1).action), 'play.run');
    await page.getByRole('button', { name: 'Guided' }).click();
    await page.getByLabel('Axis').selectOption('0');
    await page.getByLabel('Keep dimensions').check();
    assert.match(await page.locator('.generated').innerText(), /axis=0, keepdims=True/);
    await page.getByLabel('Input array').fill('[1,');
    assert.ok(await page.getByRole('button', { name: '▶ Run' }).isDisabled());
    await page.getByLabel('Input array').fill('[[1,2,3],[4,5,6]]');
    await click('▶ Run', 'play.run');
    const output = async (result) =>
      page.evaluate((data) => window.dispatchEvent(new MessageEvent('message', { data })), {
        kind: 'output',
        key: entry.key,
        result,
        history: [],
      });
    await output({ status: 'running' });
    await click('■ Stop', 'play.stop');
    await output({
      status: 'success',
      code: await page.locator('.generated').innerText(),
      stdout: '[[2.5 3.5 4.5]]',
      ms: 125,
      versions: { python: '3.11.9' },
    });
    await click('Explain result', 'explain');
    await page.screenshot({ path: '.vscode-test/playground.png', fullPage: true });
    await page.getByRole('button', { name: 'Code', exact: true }).click();
    assert.match(await editor.innerText(), /axis=0/);
    await output({
      status: 'failed',
      stderr: '<script>alert(1)</script>',
      missing: 'numpy',
      code: 'import numpy',
    });
    await click('Suggest fix', 'fix');
    await click('Install numpy', 'play.install');
    await click('Reset', 'play.reset');
    await click('Insert', 'play.insert');
    await page.setViewportSize({ width: 280, height: 540 });
    await render({ play: { ...play, trusted: false } });
    assert.ok(await page.getByRole('button', { name: '▶ Run' }).isDisabled());
    await page.setViewportSize({ width: 600, height: 760 });
    await render({ entry: catalog.get('list.sort') });
    await render({ tab: 'ai', other: undefined });
    await click('Sign in with Google', 'login');
    const chat = {
      id: 'chat-1',
      title: 'Keeping a sorted copy',
      messages: [
        { role: 'user', content: 'Why did result become None?' },
        {
          role: 'assistant',
          content:
            '**list.sort()** changes the list in place and returns None. Use a new list to keep the original order.\n\n~~~python\nresult = sorted(items)\n~~~\n<img src="https://example.org/x" onerror="alert(1)">',
        },
      ],
    };
    await render({
      chat,
      email: 'user@example.org',
      chats: [{ id: chat.id, title: chat.title, functionKey: 'list.sort' }],
      account: { remaining: 9, quota: 10, paid: false },
    });
    assert.equal(await page.locator('img, iframe').count(), 0);
    assert.ok(await page.getByText('Free · 9/10 left this month').isVisible());
    const voice = page.getByLabel('Explanation style');
    const length = page.getByLabel('Answer length');
    assert.equal(await voice.inputValue(), 'simple');
    assert.equal(await length.inputValue(), 'short');
    await voice.selectOption('monkey');
    await length.selectOption('detailed');
    await page.getByRole('button', { name: 'History' }).click();
    await page.getByRole('searchbox').fill('missing');
    assert.ok(await page.getByText('No matching chats.').isVisible());
    await page.getByRole('searchbox').fill('sort');
    await click('Delete ' + chat.title, 'delete');
    assert.equal(await page.evaluate(() => window.events.at(-1).value), chat.id);
    await page.getByRole('button', { name: 'Back to chat' }).click();
    await click('Branch here', 'branch');
    await click('Apply to playground', 'apply');
    await page.screenshot({ path: '.vscode-test/chat.png', fullPage: true });
    await render({ account: { remaining: 1000, quota: 1000, paid: true } });
    assert.ok(await page.getByText('Plus · 1000/1000 left this month').isVisible());
    await page.locator('textarea').fill('What about arrays?');
    await page.locator('textarea').press('Enter');
    assert.equal(await page.evaluate(() => window.events.at(-1).value), 'What about arrays?');
    assert.equal(await page.evaluate(() => window.events.at(-1).style), 'monkey');
    assert.equal(await page.evaluate(() => window.events.at(-1).length), 'detailed');
    await render({ pending: true, draft: 'Why?' });
    await click('Stop', 'stop');
    await page.setViewportSize({ width: 310, height: 540 });
    await render({ pending: false, error: 'Retry or choose your own provider.' });
    await click('Retry', 'send');
    await render({ tab: 'compare', other: catalog.get('sorted') });
    await render({ tab: 'learn', entry: catalog.get('numpy.random.permutation') });
    const bar = catalog.get('matplotlib.pyplot.bar');
    for (const width of [260, 310, 380, 540, 730, 900]) {
      await page.setViewportSize({ width, height: 640 });
      await render({ entry: bar, other: null });
      const tabs = await page.locator('.tabs button').evaluateAll((nodes) =>
        nodes.map((n) => ({
          width: n.offsetWidth,
          top: n.offsetTop,
          padding: parseFloat(getComputedStyle(n).paddingLeft),
          clipped: n.scrollWidth > n.clientWidth,
        })),
      );
      assert.equal(tabs.length, 4);
      assert.ok(tabs.every((t) => t.top === tabs[0].top && !t.clipped));
      if (width >= 540) {
        assert.ok(tabs.every((t) => t.padding > 9 && t.padding <= 16 && t.width < 110));
        assert.ok(tabs[0].width < tabs[2].width);
      }
      assert.equal(
        await page.locator('.tabs .active').evaluate((n) => getComputedStyle(n).borderBottomColor),
        'rgb(98, 180, 255)',
      );
    }
    const names = await page.locator('.param dt').allTextContents();
    for (const name of ['x', 'height', 'width', 'bottom', 'align', 'color']) assert.ok(names.includes(name));
    const array = catalog.get('numpy.array');
    for (const width of [780, 320]) {
      await page.setViewportSize({ width, height: 760 });
      await render({ entry: array });
      const rows = await page.locator('.param').evaluateAll((nodes) =>
        nodes.map((row) => {
          const term = row.querySelector('dt');
          const label = term.getBoundingClientRect();
          const description = row.querySelector('dd').getBoundingClientRect();
          return {
            name: term.textContent,
            background: getComputedStyle(term).backgroundColor,
            left: description.left,
            stacked: description.top >= label.bottom,
          };
        }),
      );
      assert.deepEqual(
        rows.map((row) => row.name),
        Object.keys(array.parameters),
      );
      assert.ok(
        rows.every((row) => row.background === 'rgba(0, 0, 0, 0)' && row.stacked === (width === 320)),
      );
      assert.ok(rows.every((row) => row.left === rows[0].left));
      await page.locator('.parameters').screenshot({ path: '.vscode-test/parameters-' + width + '.png' });
    }
    await render({ entry: catalog.get('list.reverse') });
    assert.ok(await page.getByText('Takes no arguments.').isVisible());
    const java = catalog.get('java.lang.Math.sqrt');
    await render({
      entry: java,
      tab: 'test',
      play: { ...play, draft: { code: java.example, stdin: '' }, result: undefined },
    });
    assert.ok(await page.getByLabel('Java code').isVisible());
    console.log('Panel interactions, safe Markdown and narrow layouts passed');
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
