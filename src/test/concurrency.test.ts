import { strict as assert } from 'node:assert';
import { suite, test } from 'mocha';
import type { SymbolInfo } from '../data/insightsLoader';
import { analyze } from '../detection/functionResolver';

suite('Threading, queues and futures', () => {
  const index = new Map<string, SymbolInfo>();
  function entry(key: string, resultType?: string, attribute = false) {
    const [library, ...parts] = key.split('.');
    index.set(key, { library, language: 'python', group: 'core', name: parts.join('.'), attribute, resultType });
  }

  function hits(code: string) {
    return analyze(code, index).map(m => m.key);
  }

  test('follows executor context managers and submitted futures', () => {
    const future = 'concurrent.futures.Future';
    entry(future + '.result');
    for (const pool of ['ThreadPoolExecutor', 'ProcessPoolExecutor', 'InterpreterPoolExecutor']) {
      const key = 'concurrent.futures.' + pool;
      entry(key, key);
      entry(key + '.submit', future);
      const keys = hits('from concurrent.futures import ' + pool + ' as Pool\nwith Pool() as p:\n    f = p.submit(abs, -1)\n    f.result()');
      assert.ok(keys.includes(key + '.submit'), pool);
      assert.ok(keys.includes(future + '.result'), pool);
    }
  });

  test('tracks futures returned by as_completed and wait', () => {
    const prefix = 'concurrent.futures.';
    for (const k of ['as_completed', 'wait', 'Future.result']) {entry(prefix + k);}
    for (const source of ['cf.as_completed(jobs)', 'done', 'pending']) {
      const keys = hits('import concurrent.futures as cf\ndone, pending = cf.wait(jobs)\nfor f in ' + source + ':\n    f.result()');
      assert.ok(keys.includes(prefix + 'Future.result'), source);
    }
  });

  test('distinguishes queue methods and enumerated thread properties', () => {
    entry('queue.Queue', 'queue.Queue');
    entry('queue.Queue.get');
    entry('threading.enumerate');
    entry('threading.Thread.name', undefined, true);
    const keys = hits('import threading as t\nfrom queue import Queue as Q\nq = Q()\nq.get(timeout=1)\nfor worker in t.enumerate():\n    print(worker.name)');
    assert.ok(keys.includes('queue.Queue.get'));
    assert.ok(keys.includes('threading.Thread.name'));
  });
});
