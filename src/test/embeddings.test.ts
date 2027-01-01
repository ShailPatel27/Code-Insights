import { strict as assert } from 'node:assert';
import { suite, test } from 'mocha';
import type { SymbolInfo } from '../data/insightsLoader';
import { imports } from '../data/packs';
import { analyze } from '../detection/functionResolver';
import { missingPackage } from '../playground/runner';

suite('Datasets and Sentence Transformers', () => {
  const index = new Map<string, SymbolInfo>();
  function entry(key: string, resultType?: string, attribute = false) {
    const [library, ...parts] = key.split('.');
    index.set(key, { library, language: 'python', group: 'core', name: parts.join('.'), attribute, resultType });
  }

  test('tracks split indexing and streaming through aliased imports', () => {
    entry('datasets.load_dataset', 'datasets.DatasetDict');
    for (const cls of ['Dataset', 'IterableDataset', 'DatasetDict', 'IterableDatasetDict']) {
      entry('datasets.' + cls + '.map', 'datasets.' + cls);
    }
    for (const [expression, expected] of [
      ["load('demo', split='train')", 'Dataset'],
      ["load('demo', split=None)", 'DatasetDict'],
      ["load('demo', streaming=True)", 'IterableDatasetDict'],
      ["load('demo', streaming=True)['train']", 'IterableDataset'],
      ["load('demo', split='train', streaming=True)", 'IterableDataset'],
      ["load('demo', data_files='split=foo')['train']", 'Dataset'],
    ]) {
      const code = 'from datasets import load_dataset as load\nrows = ' + expression + '\nrows.map(fn)';
      assert.ok(analyze(code, index).some(m => m.key === 'datasets.' + expected + '.map'), expression);
      assert.ok(imports(code).has('datasets'));
    }
    assert.equal(missingPackage("No module named 'datasets'"), 'datasets');
  });

  test('recognizes model aliases, legacy modules and similarity utilities', () => {
    const model = 'sentence_transformers.SentenceTransformer';
    const pooling = 'sentence_transformers.sentence_transformer.modules.Pooling';
    entry(model, model);
    entry(model + '.encode');
    entry(pooling, pooling);
    entry('sentence_transformers.util.cos_sim');
    const code = [
      'from sentence_transformers import SentenceTransformer as ST, util, models',
      'layer = models.Pooling(16)',
      'model = ST(modules=[layer])',
      'vectors = model.encode(texts)',
      'util.cos_sim(vectors, vectors)',
    ].join('\n');
    const keys = analyze(code, index).map(m => m.key);
    for (const key of [model, model + '.encode', pooling, 'sentence_transformers.util.cos_sim']) {assert.ok(keys.includes(key), key);}
    assert.ok(imports(code).has('sentence_transformers'));
    assert.equal(missingPackage("No module named 'sentence_transformers'"), 'sentence-transformers');
  });
});
