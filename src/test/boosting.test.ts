import { strict as assert } from 'node:assert';
import { suite, test } from 'mocha';
import type { SymbolInfo } from '../data/insightsLoader';
import { imports } from '../data/packs';
import { analyze } from '../detection/functionResolver';
import { missingPackage } from '../playground/runner';

suite('Gradient boosting libraries', () => {
  const index = new Map<string, SymbolInfo>();
  function entry(key: string, resultType?: string, attribute = false) {
    const [library, ...parts] = key.split('.');
    index.set(key, { library, language: 'python', group: 'core', name: parts.join('.'), attribute, resultType });
  }

  for (const [library, model] of [
    ['xgboost', 'XGBClassifier'],
    ['lightgbm', 'LGBMClassifier'],
    ['catboost', 'CatBoostClassifier'],
  ]) {
    const key = library + '.' + model;
    entry(key, key);
    entry(key + '.fit', key);
    entry(key + '.predict_proba');
    entry(key + '.feature_importances_', undefined, true);

    test(library + ' follows estimator methods through aliases and fit', () => {
      const code = 'from ' + library + ' import ' + model + ' as Model\nm = Model().fit(X, y)\nm.predict_proba(X)\nprint(m.feature_importances_)';
      const keys = analyze(code, index).map(m => m.key);
      assert.ok(keys.includes(key + '.predict_proba'));
      assert.ok(keys.includes(key + '.feature_importances_'));
      assert.ok(imports(code).has(library));
      assert.equal(missingPackage("No module named '" + library + "'"), library);
    });
  }

  test('distinguishes native boosters and estimator dependencies', () => {
    for (const library of ['xgboost', 'lightgbm']) {
      entry(library + '.train', library + '.Booster');
      entry(library + '.Booster.predict');
      const code = 'import ' + library + ' as gb\ngb.train(params, data).predict(X)';
      assert.ok(analyze(code, index).some(m => m.key === library + '.Booster.predict'));
    }
    assert.equal(missingPackage("No module named 'dask'"), 'dask[dataframe,distributed]');
    assert.equal(missingPackage('pyspark package needs to be installed to use this module'), 'pyspark');
    assert.equal(missingPackage('scikit-learn is required for lightgbm.sklearn'), 'scikit-learn');
    assert.equal(missingPackage('sklearn needs to be installed in order to use this module'), 'scikit-learn');
  });

  test('recognizes keyword metric properties accessed with getattr', () => {
    entry('catboost.metrics.QuerySoftMax.lambda', undefined, true);
    const code = 'from catboost import metrics\nprint(getattr(metrics.QuerySoftMax, "lambda"))';
    const hit = analyze(code, index).find(m => m.key === 'catboost.metrics.QuerySoftMax.lambda');
    assert.ok(hit);
    assert.equal(code.slice(hit.from, hit.to), 'lambda');
  });
});
