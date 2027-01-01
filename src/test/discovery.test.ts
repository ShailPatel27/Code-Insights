import { strict as assert } from 'node:assert';
import { suite, test } from 'mocha';
import { search, maxHits, tasks } from '../data/search';
import { installedVersions } from '../playground/versions';
import type { Catalog } from '../data/insightsLoader';
import { analyze } from '../detection/functionResolver';

const catalog: Catalog = require('../../scripts/test-data.cjs').load();
const { defaults, parameterNotes, examples, tips } = require('../../media/learn.cjs');

suite('Offline function discovery', () => {
  test('all task recommendations exist in the release catalog', () => {
    for (const [, keys] of tasks) {
      for (const key of keys.split(' ')) {
        assert.ok(catalog.index.has(key), key);
      }
    }
  });
  test('orders exact names, aliases and task matches and excludes the comparison target', async function () {
    this.timeout(10000);
    for (const [q, key] of [
      ['How do I combine two DataFrames using a common column?', 'pandas.merge'],
      ['remove duplicates from a list', 'dict.fromkeys'],
      ['np.mean', 'numpy.mean'],
      ['pd.DataFrame', 'pandas.DataFrame'],
      ['tf.keras.layers.Dense', 'keras.layers.Dense'],
      ['open a file', 'open'],
      ['sort a list in reverse order', 'sorted'],
    ]) {
      assert.equal((await search(catalog.index, q))[0].label, key, q);
    }
    const hits = await search(catalog.index, 'get', 'dict.get');
    assert.equal(hits.length, maxHits);
    assert.ok(hits.every((h) => h.label !== 'dict.get'));
  });
  test('can suggest an available pack offline and handles cancelled searches', async () => {
    const options = await search(
      new Map(),
      'combine dataframes on a key',
      undefined,
      (id) => id === 'pandas',
    );
    assert.equal(options[0].label, 'pandas.merge');
    assert.match(options[0].description, /Download/);
    assert.deepEqual(await search(new Map(), 'combine dataframes on a key'), []);
    assert.deepEqual(await search(catalog.index, 'list', undefined, undefined, () => true), []);
  });
  test('understands metadata aliases and ignores unrelated installed packages', () => {
    const files = [
      'scikit_learn-1.7.1.dist-info',
      'opencv_python_headless-4.12.0.88.dist-info',
      'PyQt6-6.9.1.dist-info',
      'numpy',
      'torch-2.9.1+cpu.dist-info',
    ];
    assert.deepEqual(installedVersions('sklearn', files), ['scikit-learn 1.7.1']);
    assert.deepEqual(installedVersions('cv2', files), ['opencv-python-headless 4.12.0.88']);
    assert.deepEqual(installedVersions('PyQt6', files), ['pyqt6 6.9.1']);
    assert.deepEqual(installedVersions('torch', files), ['torch 2.9.1+cpu']);
    assert.deepEqual(installedVersions('numpy', files), []);
  });
  test('preserves nested and quoted defaults and never guesses omitted values', () => {
    const values = defaults("f(a, /, shape=(1, 2), *, x='a,b', y=..., z: list[int] = [1, 2])");
    assert.deepEqual(
      [...values],
      [
        ['shape', '(1, 2)'],
        ['x', "'a,b'"],
        ['z', '[1, 2]'],
      ],
    );
    assert.match(parameterNotes(catalog.get('numpy.mean'))('axis'), /Default None.*Try None, 0, 1/);
    for (const key of Object.keys(tips)) {
      for (const name of Object.keys(tips[key])) {
        assert.ok(Object.hasOwn(catalog.get(key).parameters, name), key + '.' + name);
      }
    }
    for (const key of Object.keys(examples)) {
      assert.ok(
        analyze(examples[key][1], catalog.index).some((m) => m.key === key),
        key,
      );
    }
  });
});
