import { strict as assert } from 'node:assert';
import { suite, test } from 'mocha';
import type { SymbolInfo } from '../data/insightsLoader';
import { analyze } from '../detection/functionResolver';

suite('Decimal, fractions, copy, pprint and textwrap', () => {
  const index = new Map<string, SymbolInfo>();
  function entry(key: string, resultType?: string, attribute = false) {
    const [library, ...parts] = key.split('.');
    index.set(key, { library, language: 'python', group: 'core', name: parts.join('.'), attribute, resultType });
  }

  function hits(code: string) {
    return analyze(code, index).map(m => m.key);
  }

  test('resolves a scoped decimal context and the resulting decimal', () => {
    entry('decimal.localcontext', 'decimal.Context');
    entry('decimal.Context.divide', 'decimal.Decimal');
    entry('decimal.Decimal.normalize', 'decimal.Decimal');
    const keys = hits('import decimal as d\nwith d.localcontext() as ctx:\n    ctx.divide(1, 2).normalize()');
    assert.ok(keys.includes('decimal.Context.divide'));
    assert.ok(keys.includes('decimal.Decimal.normalize'));
  });

  test('preserves known types across copies and respects shadowing', () => {
    entry('fractions.Fraction', 'fractions.Fraction');
    entry('fractions.Fraction.numerator', undefined, true);
    for (const method of ['copy', 'deepcopy']) {
      entry('copy.' + method);
      const code = 'from fractions import Fraction\nfrom copy import ' + method + ' as clone\nx = Fraction(1, 2)\n';
      assert.ok(hits(code + 'clone(x).numerator').includes('fractions.Fraction.numerator'));
      assert.ok(!hits(code + 'clone = other\nclone(x).numerator').includes('fractions.Fraction.numerator'));
    }
  });

  test('follows reusable printers and wrappers', () => {
    for (const [lib, cls, method] of [['pprint', 'PrettyPrinter', 'pformat'], ['textwrap', 'TextWrapper', 'fill']]) {
      const key = lib + '.' + cls;
      entry(key, key);
      entry(key + '.' + method);
      assert.ok(hits('import ' + lib + ' as mod\nobj = mod.' + cls + '()\nobj.' + method + '("hello")').includes(key + '.' + method));
    }
  });
});
