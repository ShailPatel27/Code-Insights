import { strict as assert } from 'node:assert';
import { suite, test } from 'mocha';
import type { SymbolInfo } from '../data/insightsLoader';
import { analyze } from '../detection/functionResolver';

suite('Multiprocessing and subprocess', () => {
  const index = new Map<string, SymbolInfo>();
  function entry(key: string, resultType?: string, attribute = false) {
    const [library, ...parts] = key.split('.');
    index.set(key, { library, language: 'python', group: 'core', name: parts.join('.'), attribute, resultType });
  }

  function hits(code: string) {
    return analyze(code, index).map(m => m.key);
  }

  test('tracks both pipe ends and context factories', () => {
    entry('multiprocessing.get_context', 'multiprocessing.context.BaseContext');
    entry('multiprocessing.Pipe');
    entry('multiprocessing.Queue', 'multiprocessing.Queue');
    entry('multiprocessing.Queue.put');
    entry('multiprocessing.connection.Connection.recv');
    entry('multiprocessing.connection.Connection.send');
    const keys = hits([
      'import multiprocessing as mp',
      'ctx = mp.get_context("spawn")',
      'rx, tx = ctx.Pipe(False)',
      'tx.send(1)',
      'ctx.Queue().put(rx.recv())',
    ].join('\n'));
    for (const name of ['Pipe', 'Queue.put', 'connection.Connection.recv', 'connection.Connection.send']) {
      assert.ok(keys.includes('multiprocessing.' + name), name);
    }
  });

  test('follows pool tasks and asynchronous results', () => {
    entry('multiprocessing.Pool', 'multiprocessing.pool.Pool');
    entry('multiprocessing.pool.Pool.apply_async', 'multiprocessing.pool.AsyncResult');
    entry('multiprocessing.pool.AsyncResult.get');
    const keys = hits('from multiprocessing import Pool\nwith Pool(1) as pool:\n    job = pool.apply_async(abs, (-1,))\n    job.get(timeout=2)');
    assert.ok(keys.includes('multiprocessing.pool.AsyncResult.get'));
  });

  test('distinguishes completed results from running subprocesses', () => {
    entry('subprocess.run', 'subprocess.CompletedProcess');
    entry('subprocess.CompletedProcess.stdout', undefined, true);
    entry('subprocess.Popen', 'subprocess.Popen');
    entry('subprocess.Popen.communicate');
    const keys = hits('import subprocess as sp\nprint(sp.run(cmd).stdout)\nwith sp.Popen(cmd) as proc:\n    proc.communicate()');
    assert.ok(keys.includes('subprocess.CompletedProcess.stdout'));
    assert.ok(keys.includes('subprocess.Popen.communicate'));
  });
});
