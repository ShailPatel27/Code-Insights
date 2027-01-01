import { strict as assert } from 'node:assert';
import { suite, test } from 'mocha';
import type { SymbolInfo } from '../data/insightsLoader';
import { analyze } from '../detection/functionResolver';

suite('Browser automation', () => {
  const index = new Map<string, SymbolInfo>();
  function entry(key: string, resultType?: string, attribute = false) {
    const [library, ...parts] = key.split('.');
    index.set(key, { library, language: 'python', group: 'core', name: parts.join('.'), attribute, resultType });
  }

  function hits(code: string) {
    return analyze(code, index).map(m => m.key);
  }

  test('follows Selenium element lookups through a driver context', () => {
    const driver = 'selenium.webdriver.Chrome';
    const element = 'selenium.webdriver.remote.webelement.WebElement';
    entry(driver, driver);
    entry(driver + '.quit');
    entry(driver + '.find_element', element);
    entry(element + '.click');
    const keys = hits('from selenium import webdriver\nwith webdriver.Chrome() as driver:\n    driver.find_element("id", "save").click()');
    assert.ok(keys.includes(element + '.click'));
  });

  for (const mode of ['sync', 'async']) {
    test('tracks ' + mode + ' Playwright from browser to locator assertion', () => {
      const api = 'playwright.' + mode + '_api.';
      const start = mode + '_playwright';
      entry(api + start, api + 'PlaywrightContextManager');
      entry(api + 'expect');
      entry(api + 'Playwright.chromium', api + 'BrowserType', true);
      entry(api + 'BrowserType.launch', api + 'Browser');
      entry(api + 'Browser.new_page', api + 'Page');
      entry(api + 'Page.get_by_role', api + 'Locator');
      entry(api + 'LocatorAssertions.to_be_visible');
      const wait = mode === 'async' ? 'await ' : '';
      const code = [
        'from ' + api.slice(0, -1) + ' import ' + start + ', expect',
        (wait ? 'async ' : '') + 'with ' + start + '() as p:',
        '    browser = ' + wait + 'p.chromium.launch()',
        '    page = ' + wait + 'browser.new_page()',
        '    item = page.get_by_role("button")',
        '    ' + wait + 'expect(item).to_be_visible()',
      ].join('\n');
      const keys = hits(code);
      assert.ok(keys.includes(api + 'LocatorAssertions.to_be_visible'), keys.join(', '));
    });
  }
});
