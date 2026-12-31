import { strict as assert } from 'node:assert';
import { suite, test } from 'mocha';
import type { SymbolInfo } from '../data/insightsLoader';
import { analyze } from '../detection/functionResolver';
import { missingPackage } from '../playground/runner';

suite('Beautiful Soup and lxml', () => {
  const index = new Map<string, SymbolInfo>();
  function entry(key: string, resultType?: string, attribute = false) {
    const [library, ...parts] = key.split('.');
    index.set(key, { library, language: 'python', group: 'core', name: parts.join('.'), attribute, resultType });
  }
  entry('bs4.BeautifulSoup', 'bs4.BeautifulSoup');
  entry('bs4.BeautifulSoup.find_all', 'bs4.element.ResultSet');
  entry('bs4.BeautifulSoup.select_one', 'bs4.element.Tag');
  entry('bs4.element.Tag.get');
  entry('bs4.element.Tag.attrs', undefined, true);
  entry('lxml.etree.fromstring', 'lxml.etree._Element');
  entry('lxml.etree._Element.find', 'lxml.etree._Element');
  entry('lxml.etree._Element.text', undefined, true);
  entry('lxml.html.fromstring', 'lxml.html.HtmlElement');
  entry('lxml.html.HtmlElement.text_content');

  function keys(code: string) {
    return analyze(code, index).map(match => match.key);
  }

  test('follows selected tags and single results while preserving slices', () => {
    const code = 'from bs4 import BeautifulSoup as Soup\ns = Soup("<a/>", "html.parser")\n';
    assert.ok(keys(code + 's.find_all("a")[0].get("href")').includes('bs4.element.Tag.get'));
    assert.ok(keys(code + 's.select_one("a").attrs').includes('bs4.element.Tag.attrs'));
    assert.ok(!keys(code + 's.find_all("a")[:2].get("href")').includes('bs4.element.Tag.get'));
  });

  test('tracks XML child elements separately from HTML elements', () => {
    const xml = 'from lxml import etree as et\nr = et.fromstring("<p><b/></p>")\n';
    assert.ok(keys(xml + 'r[0].text').includes('lxml.etree._Element.text'));
    assert.ok(keys(xml + 'r.find("b").text').includes('lxml.etree._Element.text'));
    assert.ok(keys('import lxml.html as h\nh.fromstring("<p/>").text_content()').includes('lxml.html.HtmlElement.text_content'));
  });

  test('suggests installable dependencies', () => {
    assert.equal(missingPackage("No module named 'bs4'"), 'beautifulsoup4');
    assert.equal(missingPackage("No module named 'lxml.etree'"), 'lxml');
    assert.equal(missingPackage('cssselect does not seem to be installed'), 'cssselect');
  });
});
