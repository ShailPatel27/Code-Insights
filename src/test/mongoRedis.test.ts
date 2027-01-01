import { strict as assert } from 'node:assert';
import { suite, test } from 'mocha';
import type { SymbolInfo } from '../data/insightsLoader';
import { analyze } from '../detection/functionResolver';

suite('PyMongo and Redis', () => {
  const index = new Map<string, SymbolInfo>();
  function entry(key: string, resultType?: string, attribute = false) {
    const [library, ...parts] = key.split('.');
    index.set(key, { library, language: 'python', group: 'core', name: parts.join('.'), attribute, resultType });
  }

  function hits(code: string) {
    return analyze(code, index).map(m => m.key);
  }

  test('resolves MongoDB names, subscriptions and cursor chains', () => {
    for (const prefix of ['', 'Async']) {
      const client = 'pymongo.' + prefix + 'MongoClient';
      const path = prefix ? 'pymongo.asynchronous.' : 'pymongo.';
      const db = path + 'database.' + prefix + 'Database';
      const collection = path + 'collection.' + prefix + 'Collection';
      const cursor = path + 'cursor.' + prefix + 'Cursor';
      for (const type of [client, db, collection, cursor]) {entry(type, type);}
      entry(client + '.get_database', db);
      entry(db + '.get_collection', collection);
      entry(collection + '.find', cursor);
      entry(cursor + '.limit', cursor);
      const pre = 'import pymongo as pm\nclient = pm.' + prefix + 'MongoClient()\n';
      for (const expr of ['client.demo.items', 'client["demo"]["items"]', 'client.get_database("demo").get_collection("items")']) {
        const keys = hits(pre + expr + '.find({}).limit(3)');
        assert.ok(keys.includes(collection + '.find'), expr);
        assert.ok(keys.includes(cursor + '.limit'), expr);
      }
      assert.ok(!hits(pre + 'client = other\nclient.demo.items.find({})').includes(collection + '.find'));
    }
  });

  test('follows buffered Redis commands inside a pipeline', () => {
    const pipe = 'redis.client.Pipeline';
    entry('redis.Redis', 'redis.Redis');
    entry('redis.Redis.pipeline', pipe);
    entry(pipe + '.close');
    entry(pipe + '.get', pipe);
    entry(pipe + '.set', pipe);
    const keys = hits('from redis import Redis as Client\nwith Client().pipeline() as p:\n    p.set("a", "b").get("a")');
    assert.ok(keys.includes(pipe + '.set'));
    assert.ok(keys.includes(pipe + '.get'));
  });
});
