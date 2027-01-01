import { strict as assert } from 'node:assert';
import { join } from 'node:path';
import { suite, test } from 'mocha';
import { remember, type Experiment } from '../playground/history';
import { execute, executionEnv, missingPackage } from '../playground/runner';
import type { Catalog } from '../data/insightsLoader';
import { analyze } from '../detection/functionResolver';

const { generate, literal } = require('../../media/guided.cjs');
const catalog: Catalog = require('../../scripts/test-data.cjs').load();

suite('Guided playground', () => {
  test('every guide generates code for its own function', function () {
    this.timeout(120000);
    let count = 0;
    for (const key of catalog.index.keys()) {
      const schema = catalog.get(key).playground;
      if (!schema) {
        continue;
      }
      count++;
      const matches = analyze(generate(schema), catalog.index).map((m) => m.key);
      assert.ok(matches.includes(key), key);
    }
    assert.ok(count >= 17289);
  });
  test('math includes guides for functions, integer aliases and constants', () => {
    const keys = [...catalog.index.keys()].filter((key) => key.startsWith('math.'));
    assert.ok(keys.length >= 73);
    for (const key of keys) {
      assert.ok(catalog.get(key).playground, key);
    }
    assert.match(generate(catalog.get('math.atan2').playground, { y: 3, x: 4 }), /atan2\(3, 4\)/);
    assert.match(generate(catalog.get('math.isclose').playground, { abs: 0.1 }), /abs_tol=0.1/);
  });
  test('JSON guides support version-aware array conversion and literal input', () => {
    const keys = [...catalog.index.keys()].filter((key) => key.startsWith('json.'));
    assert.ok(keys.length >= 15);
    for (const key of keys) {
      assert.ok(catalog.get(key).playground, key);
    }
    const text = '{"id": [1, 2]}';
    const code = generate(catalog.get('json.loads').playground, { text, tuples: true });
    assert.ok(code.includes('text = ' + JSON.stringify(text)));
    assert.ok(code.includes('sys.version_info >= (3, 15)'));
    assert.ok(code.includes('options["array_hook"] = tuple'));
  });
  test('itertools guides cover every public call and bound infinite streams', () => {
    const keys = [...catalog.index.keys()].filter((key) => key.startsWith('itertools.'));
    assert.ok(keys.length >= 21);
    for (const key of keys) {
      assert.ok(catalog.get(key).playground, key);
    }
    for (const key of ['itertools.count', 'itertools.cycle']) {
      const guide = catalog.get(key).playground;
      assert.match(generate(guide), /itertools\.islice/);
      assert.throws(() => generate(guide, { limit: -1 }));
    }
    assert.match(generate(catalog.get('itertools.batched').playground, { strict: true }), /"strict": True/);
  });
  test('accepts literals only and rejects missing or invalid fields', () => {
    const schema = catalog.get('numpy.mean').playground;
    assert.match(generate(schema, { axis: 1, keep: true }), /axis=1, keepdims=True/);
    assert.throws(() => generate(schema, { axis: 2 }));
    assert.throws(() => generate(schema, { a: '1; print(1)' }));
    assert.throws(() => literal([Infinity]));
    assert.throws(() => literal([{}]));
    assert.equal(literal(['"\nprint(1)', false, null]), '["\\"\\nprint(1)", False, None]');
    assert.throws(() => generate({ template: 'print({{unknown}})', inputs: [] }));
  });
  test('history caps individual functions, total rows and byte size', () => {
    let rows: Experiment[] = [];
    const row = { key: 'a', ms: 1, status: 'success' as const, id: 'a', time: 1, code: 'print(1)' };
    for (let i = 0; i < 25; i++) {
      rows = remember(rows, { ...row, id: String(i) });
    }
    assert.equal(rows.length, 20);
    assert.equal(rows[0].id, '24');
    for (let i = 0; i < 110; i++) {
      rows = remember(rows, { ...row, key: String(i) });
    }
    assert.equal(rows.length, 100);
    for (let i = 0; i < 10; i++) {
      rows = remember(rows, { ...row, code: '€'.repeat(65000) });
    }
    assert.ok(Buffer.byteLength(JSON.stringify(rows)) <= 1024 * 1024);
  });
  test('rejects arbitrary pip packages and omits host credentials', async () => {
    assert.equal(missingPackage("No module named 'numpy.random'"), 'numpy');
    assert.equal(missingPackage("No module named 'fastapi'"), 'fastapi');
    assert.equal(missingPackage("No module named 'streamlit'"), 'streamlit');
    assert.equal(missingPackage("No module named 'psycopg2'"), 'psycopg2-binary');
    assert.equal(missingPackage("No module named 'django'"), 'django');
    assert.equal(missingPackage("No module named 'starlette'"), 'starlette');
    assert.equal(missingPackage("No module named 'pydantic'"), 'pydantic');
    assert.equal(missingPackage("No module named 'pydantic_core'"), 'pydantic-core');
    assert.equal(missingPackage("No module named 'pydantic_settings'"), 'pydantic-settings');
    assert.equal(missingPackage("No module named 'langsmith'"), 'langsmith');
    assert.equal(missingPackage("No module named 'langgraph'"), 'langgraph');
    assert.equal(missingPackage("No module named 'langgraph_sdk'"), 'langgraph-sdk');
    assert.equal(missingPackage("No module named 'langchain'"), 'langchain');
    assert.equal(missingPackage("No module named 'langchain_core'"), 'langchain-core');
    assert.equal(missingPackage("No module named 'ultralytics'"), 'ultralytics');
    assert.equal(missingPackage("No module named 'cv2'"), 'opencv-contrib-python');
    assert.equal(missingPackage("No module named 'mediapipe.tasks'"), 'mediapipe');
    assert.equal(missingPackage("No module named 'sklearn.linear_model'"), 'scikit-learn');
    assert.equal(missingPackage("No module named 'torch'"), 'torch');
    assert.equal(missingPackage("Missing optional dependency 'pyarrow'."), 'pyarrow');
    assert.equal(missingPackage("No module named 'untrusted'"), undefined);
    process.env.CI_TEST_API_KEY = 'secret';
    try {
      assert.ok(!('CI_TEST_API_KEY' in executionEnv()));
    } finally {
      delete process.env.CI_TEST_API_KEY;
    }
    await assert.rejects(
      execute({
        executable: 'python',
        signal: new AbortController().signal,
        timeout: 100,
        stream: () => {},
        install: 'unknown',
      }),
    );
  });
});

suite('Local Python runner', function () {
  this.timeout(15000);
  const run = (
    code: string,
    timeout = 5000,
    controller = new AbortController(),
    stream = (_out: string, _err: string) => {},
  ) =>
    execute({
      executable: process.env.INSIGHTS_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3'),
      signal: controller.signal,
      timeout,
      code,
      stream,
      library: 'base_python',
      stdin: 'π\n',
      script: join(__dirname, '../../runtime/play.py'),
    });
  test('streams UTF-8 output and separates tracebacks', async () => {
    let partial = '';
    const result = await run('import time\nprint(input())\ntime.sleep(0.25)\n1/0', 5000, undefined, (s) => {
      partial = s;
    });
    assert.equal(partial.trim(), 'π');
    assert.equal(result.status, 'failed');
    assert.match(result.versions.python, /^3\./);
    assert.match(result.stderr, /example\.py/);
    assert.match(result.stderr, /ZeroDivisionError/);
    assert.doesNotMatch(result.stderr, /play\.py/);
  });
  test('fresh processes, no inherited state and no workspace files', async () => {
    const first = await run('open("test.txt", "w").close()');
    assert.equal(first.status, 'success');
    const second = await run('import os\nprint(os.path.exists("test.txt"))');
    assert.equal(second.stdout.trim(), 'False');
  });
  test('times out infinite loops', async () => {
    assert.equal((await run('while True: pass', 300)).status, 'timeout');
  });
  test('cancels a running process and child with inherited streams', async () => {
    const controller = new AbortController();
    const result = await run(
      'import subprocess, sys, time\nsubprocess.Popen([sys.executable,"-c","import time;time.sleep(20)"])\nprint("started")\ntime.sleep(20)',
      5000,
      controller,
      (out) => {
        if (out) {
          controller.abort();
        }
      },
    );
    assert.equal(result.status, 'stopped');
  });
  test('caps output', async () => {
    const result = await run('print("x"*500000)');
    assert.equal(result.status, 'limit');
    assert.ok(result.stdout.length <= 262144);
  });
});
