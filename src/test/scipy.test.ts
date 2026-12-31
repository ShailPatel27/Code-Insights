import { strict as assert } from 'node:assert';
import { suite, test } from 'mocha';
import type { SymbolInfo } from '../data/insightsLoader';
import { imports } from '../data/packs';
import { analyze } from '../detection/functionResolver';
import { missingPackage } from '../playground/runner';

suite('SciPy', () => {
  const index = new Map<string, SymbolInfo>();
  function entry(key: string, resultType?: string, attribute = false) {
    const [library, ...parts] = key.split('.');
    index.set(key, { library, language: 'python', group: 'core', name: parts.join('.'), attribute, resultType });
  }
  entry('scipy.stats.norm', 'scipy.stats.norm');
  entry('scipy.stats.norm.cdf');
  entry('scipy.optimize.minimize', 'scipy.optimize.OptimizeResult');
  entry('scipy.optimize.OptimizeResult.x', undefined, true);
  entry('scipy.sparse.csr_matrix', 'scipy.sparse.csr_matrix');
  entry('scipy.sparse.csr_matrix.toarray');

  test('tracks frozen distributions and stops at reassignment', () => {
    const code = 'import scipy as sp\nd = sp.stats.norm(loc=1)\nd.cdf(0)\nd = None\nd.cdf(0)';
    assert.equal(analyze(code, index).filter(m => m.key === 'scipy.stats.norm.cdf').length, 1);
  });

  test('tracks optimizer results and sparse methods', () => {
    const code = 'from scipy.optimize import minimize as solve\nr = solve(lambda x: x[0]**2, [1])\nprint(r.x)';
    assert.ok(analyze(code, index).some(m => m.key === 'scipy.optimize.OptimizeResult.x'));
    const sparse = 'import scipy.sparse as s\nm = s.csr_matrix([[1]])\nm.toarray()';
    assert.ok(analyze(sparse, index).some(m => m.key === 'scipy.sparse.csr_matrix.toarray'));
  });

  test('recognizes subpackage imports and install errors', () => {
    assert.ok(imports('from scipy.spatial.transform import Rotation').has('scipy'));
    assert.equal(missingPackage("No module named 'scipy'"), 'scipy');
  });
});
