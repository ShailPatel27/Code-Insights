import { strict as assert } from 'node:assert';
import { suite, test } from 'mocha';
import type { SymbolInfo } from '../data/insightsLoader';
import { imports } from '../data/packs';
import { analyze } from '../detection/functionResolver';
import { missingPackage } from '../playground/runner';

suite('Polars', () => {
  const index = new Map<string, SymbolInfo>();
  function entry(key: string, resultType?: string, attribute = false) {
    const [library, ...parts] = key.split('.');
    index.set(key, { library, language: 'python', group: 'core', name: parts.join('.'), attribute, resultType });
  }
  entry('polars.col', 'polars.Expr');
  entry('polars.Expr.alias', 'polars.Expr');
  entry('polars.Expr.str', 'polars.expr.string.ExprStringNameSpace', true);
  entry('polars.expr.string.ExprStringNameSpace.contains', 'polars.Expr');
  entry('polars.DataFrame', 'polars.DataFrame');
  entry('polars.DataFrame.lazy', 'polars.LazyFrame');
  entry('polars.DataFrame.select', 'polars.DataFrame');
  entry('polars.Series.sum');
  entry('polars.LazyFrame.filter', 'polars.LazyFrame');
  entry('polars.LazyFrame.collect', 'polars.DataFrame');

  function keys(code: string) {
    return analyze('import polars as pl\ndf = pl.DataFrame({"n": [1, 2]})\n' + code, index).map(m => m.key);
  }

  test('preserves expressions through arithmetic, string predicates and negation', () => {
    assert.ok(keys('(pl.col("n") * 2).alias("double")').includes('polars.Expr.alias'));
    assert.ok(keys('(~pl.col("s").str.contains("a")).alias("other")').includes('polars.Expr.alias'));
    assert.ok(!keys('(1 + 2).alias("x")').includes('polars.Expr.alias'));
  });

  test('distinguishes column selection, frame slices and lazy collection', () => {
    assert.ok(keys('df["n"].sum()').includes('polars.Series.sum'));
    assert.ok(!keys('df[0, "n"].sum()').includes('polars.Series.sum'));
    assert.ok(keys('df[:1].select("n")').includes('polars.DataFrame.select'));
    assert.ok(keys('df.lazy().filter(pl.col("n") > 1).collect().select("n")').includes('polars.DataFrame.select'));
  });

  test('recognizes Polars and optional testing imports', () => {
    assert.ok(imports('import polars.selectors as cs').has('polars'));
    assert.equal(missingPackage("No module named 'polars'"), 'polars');
    assert.equal(missingPackage("No module named 'hypothesis'"), 'hypothesis');
  });
});
