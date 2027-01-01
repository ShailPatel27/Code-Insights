import { strict as assert } from 'node:assert';
import { suite, test } from 'mocha';
import type { SymbolInfo } from '../data/insightsLoader';
import { analyze } from '../detection/functionResolver';

suite('NetworkX and statsmodels', () => {
  const index = new Map<string, SymbolInfo>();
  function entry(key: string, resultType?: string, bases?: string[]) {
    const [library, ...parts] = key.split('.');
    index.set(key, { library, language: 'python', group: 'core', name: parts.join('.'), bases, resultType });
  }

  function hits(code: string) {
    return analyze(code, index).map(m => m.key);
  }

  entry('networkx.Graph', 'networkx.Graph');
  entry('networkx.DiGraph', 'networkx.DiGraph', ['networkx.Graph']);
  entry('networkx.Graph.copy', 'networkx.Graph');
  entry('networkx.DiGraph.successors');
  entry('statsmodels.api.OLS', 'statsmodels.api.OLS', ['statsmodels.regression.linear_model.RegressionModel']);
  entry('statsmodels.formula.api.ols', 'statsmodels.api.OLS');
  entry('statsmodels.regression.linear_model.RegressionModel.fit', 'statsmodels.regression.linear_model.RegressionResults');
  entry('statsmodels.regression.linear_model.RegressionResults', undefined, ['statsmodels.base.model.Results']);
  entry('statsmodels.base.model.Results.predict');
  entry('statsmodels.tsa.api.acf');

  test('preserves a directed graph through a copy', () => {
    const keys = hits('import networkx as nx\ng = nx.DiGraph()\ng.copy().successors(1)');
    assert.ok(keys.includes('networkx.DiGraph.successors'));
  });

  test('follows linear models and formulas to fitted predictions', () => {
    for (const expr of ['sm.OLS(y, x)', 'sm.formula.ols("y ~ x", data=df)']) {
      const keys = hits('import statsmodels.api as sm\nmodel = ' + expr + '\nresult = model.fit()\nresult.predict(x)');
      assert.ok(keys.includes('statsmodels.base.model.Results.predict'), keys.join(', '));
    }
  });

  test('resolves nested time-series exports and respects shadowing', () => {
    const start = 'import statsmodels.api as sm\n';
    assert.ok(hits(start + 'sm.tsa.acf(x)').includes('statsmodels.tsa.api.acf'));
    assert.ok(!hits(start + 'sm = other\nsm.tsa.acf(x)').includes('statsmodels.tsa.api.acf'));
  });
});
