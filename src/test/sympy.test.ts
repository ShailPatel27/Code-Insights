import { strict as assert } from 'node:assert';
import { suite, test } from 'mocha';
import type { SymbolInfo } from '../data/insightsLoader';
import { analyze } from '../detection/functionResolver';

suite('SymPy', () => {
  const index = new Map<string, SymbolInfo>();
  function entry(key: string, resultType?: string, bases?: string[]) {
    const [library, ...parts] = key.split('.');
    index.set(key, { library, language: 'python', group: 'core', name: parts.join('.'), bases, resultType });
  }

  function hits(code: string) {
    return analyze(code, index).map(m => m.key);
  }

  entry('sympy.symbols', 'sympy.Symbol');
  entry('sympy.Symbol', 'sympy.Symbol', ['sympy.Expr', 'sympy.Basic']);
  entry('sympy.Expr', 'sympy.Expr', ['sympy.Basic']);
  entry('sympy.Expr.diff', 'sympy.Expr');
  entry('sympy.Basic.subs', 'sympy.Expr');
  entry('sympy.Matrix', 'sympy.Matrix', ['sympy.MatrixBase']);
  entry('sympy.MatrixBase.inv', 'sympy.Matrix');
  entry('sympy.MatrixBase.det', 'sympy.Expr');

  test('tracks unpacked symbols and inherited expression methods', () => {
    const code = 'from sympy import symbols as make\nx, y = make("x y")\n(2*x + y**2).diff(x).subs(y, 1)';
    const keys = hits(code);
    assert.ok(keys.includes('sympy.Expr.diff'));
    assert.ok(keys.includes('sympy.Basic.subs'));
  });

  test('distinguishes a single symbol from a sequence and respects reassignment', () => {
    const start = 'import sympy as sp\n';
    assert.ok(hits(start + 'sp.symbols("x").diff()').includes('sympy.Expr.diff'));
    assert.ok(!hits(start + 'sp.symbols("x y").diff()').includes('sympy.Expr.diff'));
    assert.ok(!hits(start + 'x = sp.Symbol("x")\nx = other\nx.diff()').includes('sympy.Expr.diff'));
  });

  test('follows matrix arithmetic and inherited methods', () => {
    const keys = hits('import sympy as sp\nm = sp.Matrix([[2]])\n(3*m).inv().det()');
    assert.ok(keys.includes('sympy.MatrixBase.inv'));
    assert.ok(keys.includes('sympy.MatrixBase.det'));
  });
});
