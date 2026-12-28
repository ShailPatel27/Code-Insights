import { strict as assert } from 'node:assert';
import { join } from 'node:path';
import { mkdtempSync, readFileSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { suite, test } from 'mocha';
import { analyze, at } from '../detection/functionResolver';
import { Catalog } from '../data/insightsLoader';
import { ChatStore } from '../ai/chatStore';
import { compact, direct, endpoint, type Provider, providers } from '../ai/providers';

const catalog = new Catalog(join(__dirname, '../../dist/catalog'));
const parse = (code: string) => analyze(code, catalog.index);
const keys = (code: string) => parse(code).map((m) => m.key);
suite('Packaged catalog', () => {
  test('opens every group, including legacy identifiers', () => {
    assert.ok(catalog.index.size >= 505);
    for (const key of catalog.index.keys()) {
      assert.ok(catalog.get(key).example);
    }
    assert.equal(catalog.get('np.random.shuffle').signature, 'random.shuffle(x)');
    assert.equal(catalog.get('python.len').key, 'len');
  });
  test('includes optional controls and zero-argument references', () => {
    const params = catalog.get('matplotlib.pyplot.bar').parameters!;
    for (const key of ['x', 'height', 'width', 'bottom', 'align', 'color', 'label']) {
      assert.ok(params[key]);
    }
    assert.ok(catalog.get('print').parameters?.flush);
    assert.deepEqual(catalog.get('list.reverse').parameters, {});
    assert.equal([...catalog.index.values()].filter((m) => m.language === 'java').length, 5);
  });
  test('each example demonstrates its own hover target', () => {
    for (const key of catalog.index.keys()) {
      const entry = catalog.get(key);
      assert.ok(
        analyze(entry.example, catalog.index, entry.language).some((m) => m.key === key),
        key + ' is missing from its example',
      );
    }
  });
  test('all documented names are reachable through the resolver', () => {
    for (const key of catalog.index.keys()) {
      const meta = catalog.index.get(key)!;
      const source =
        meta.language === 'java'
          ? 'class T { void run(){' + key + '();}}'
          : (meta.library === 'base_python' ? '' : 'import ' + meta.library + '\n') + key + '()';
      assert.ok(
        analyze(source, catalog.index, meta.language).some((m) => m.key === key),
        key,
      );
    }
  });
});
suite('Java detection', () => {
  test('recognizes nested calls and static imports, skips strings and comments', () => {
    const code =
      'import static java.lang.Math.max; class T {void run(){ System.out.println(max(Math.abs(-2),java.lang.Integer.parseInt("3"))); String s="Math.max(1,2)"; /* Math.sqrt(2) */ }}';
    const calls = analyze(code, catalog.index, 'java');
    assert.deepEqual(
      calls.map((m) => code.slice(m.from, m.to)),
      ['println', 'max', 'abs', 'parseInt'],
    );
    assert.deepEqual(keys('import java\njava.lang.Math.max(1,2)'), []);
    assert.deepEqual(analyze('class T {void run(){print(2);}}', catalog.index, 'java'), []);
  });
});
suite('Python detection', () => {
  for (const [source, expected] of [
    [
      'import numpy as np\nnp.random.shuffle(x)\nnp.sort(x)\nnp.copy(x)',
      ['numpy.random.shuffle', 'numpy.sort', 'numpy.copy'],
    ],
    ['from numpy.random import shuffle\nshuffle(x)', ['numpy.random.shuffle']],
    ['from numpy import (sort as order,\n zeros)\norder(zeros(3))', ['numpy.sort', 'numpy.zeros']],
    ['import numpy.random as r\nr.shuffle(x)', ['numpy.random.shuffle']],
    ['import pandas as pd\npd.sort(x)', []],
    ['# len(x)\n"np.sort(a)"\n"""sorted(items)"""', []],
    ['items=[1]\nitems.sort()\nitems=other()\nitems.sort()', ['list.sort']],
    [
      'import numpy as n\nx=n.arange(4)\nx.sort()\nn.arange(3).reshape(1,3)',
      ['numpy.arange', 'numpy.ndarray.sort', 'numpy.arange', 'numpy.ndarray.reshape'],
    ],
    [
      'import pandas as pd\ndf=pd.read_csv("x")\ndf.head()\ndf["a"].value_counts()',
      ['pandas.read_csv', 'pandas.DataFrame.head', 'pandas.Series.value_counts'],
    ],
    ['def fun(len):\n  len(x)\nlen(y)', ['len']],
    ['foo.array([1]).sort()\nobj.len(x)\nlen = f\nlen(x)', []],
    ['x.sort()\nx=[]\nx.sort()', ['list.sort']],
    ['import numpy as np\nnp = other\nnp.sort(y)', []],
    ['print(len(\n sorted(a)))', ['print', 'len', 'sorted']],
    ['items = (1, 2)\nitems.count(1)\ntuple(items).index(2)', ['tuple.count', 'tuple', 'tuple.index']],
    [
      'a=0xEA\nb=-3e4\na.bit_length()\nb.is_integer()\n(3j).is_integer()',
      ['int.bit_length', 'float.is_integer'],
    ],
    ['b"abc".decode().removeprefix("a")\nbr"a".lower()', ['bytes.decode', 'str.removeprefix']],
    ['{v for v in x}.difference(y)\n{k: 1 for k in x}.copy()', ['set.difference', 'dict.copy']],
    [
      'from collections import Counter as T\nc = T("a")\nc.most_common()',
      ['collections.Counter', 'collections.Counter.most_common'],
    ],
    [
      'from numpy.random import default_rng as rng\nrng().normal()',
      ['numpy.random.default_rng', 'numpy.random.Generator.normal'],
    ],
    [
      'from pathlib import Path\nPath("test").with_suffix(".py").exists()',
      ['pathlib.Path', 'pathlib.Path.with_suffix', 'pathlib.Path.exists'],
    ],
    [
      'import matplotlib.pyplot as plt\nplt.scatter(x, y)\nplt.show()',
      ['matplotlib.pyplot.scatter', 'matplotlib.pyplot.show'],
    ],
    [
      'import pandas as pd\npd.DataFrame().assign(x=[1]).query("x>0").head()',
      ['pandas.DataFrame', 'pandas.DataFrame.assign', 'pandas.DataFrame.query', 'pandas.DataFrame.head'],
    ],
  ] as [string, string[]][]) {
    test(source.replaceAll('\n', ' / '), () => assert.deepEqual(keys(source), expected));
  }
  test('only the exact name triggers a hover', () => {
    const hits = parse('print(len(items))');
    assert.equal(at(hits, 7)?.key, 'len');
    assert.equal(at(hits, 5), undefined);
    assert.equal(at(hits, 11), undefined);
  });
  test('in-place assignment fix preserves arguments and respects shadowing', () => {
    const code = 'a=[1]\nx=a.sort(reverse=True)\na.sort()\nsorted = other\ny=a.sort()';
    const hits = parse(code);
    assert.equal(hits[0].warning?.replacement, 'sorted(a, reverse=True)');
    assert.ok(!hits[1].warning);
    assert.ok(hits[2].warning && !hits[2].warning.replacement);
    assert.ok(!parse('a=[1]\nx=a.pop()')[0].warning);
    assert.ok(parse('s={1, 2}\nx=s.update({3})')[0].warning);
    assert.ok(!parse('s={1, 2}\nx=s.pop()')[0].warning);
  });
});
suite('Chat checkpoints', () => {
  const root = mkdtempSync(join(tmpdir(), 'insights-'));
  const owner = 'a'.repeat(64);
  test('branches, compaction and temporary chats keep originals intact', () => {
    const store = new ChatStore(root, owner);
    const first = store.commit(store.create('len', false), 'Question', 'Answer', 0);
    const later = store.commit(first, 'More', 'More details', 0);
    const branch = store.commit(store.branch(later, 2), 'Other', 'Other details', 0);
    assert.equal(store.get(later.id)?.messages[3].content, 'More details');
    assert.equal(branch.parent, later.id);
    const temp = store.commit(store.create('len', true), 'temporary question', 'private', 0);
    assert.ok(!new ChatStore(root, owner).get(temp.id));
    assert.ok(!readFileSync(join(root, 'chats-' + owner + '.json'), 'utf8').includes('private'));
    assert.equal(new ChatStore(root, 'b'.repeat(64)).list().length, 0);
    const long = Array(50).fill({ role: 'user', content: 'a'.repeat(1000) });
    const context = compact(long, 'last question', true);
    assert.ok(context.omitted > 0 && context.summary.length < 2000);
    assert.equal(context.messages.at(-1)?.content, 'last question');
    assert.equal(long.length, 50);
  });
  test('imports 0.4 chat history once for the selected account and retains the original file', () => {
    const folder = mkdtempSync(join(tmpdir(), 'insights-upgrade-'));
    const store = new ChatStore(folder, owner);
    const legacy = join(folder, 'chats.json');
    const now = new Date().toISOString();
    const row = {
      id: 'chat-123',
      title: 'Shuffle',
      functionKey: 'np.random.shuffle',
      createdAt: now,
      updatedAt: now,
      messages: [{ role: 'user', content: 'Does it return a copy?', createdAt: now }],
    };
    const original = JSON.stringify({
      chats: [
        row,
        { ...row, id: 'chat-456', functionKey: 'python.sorted' },
        { ...row, id: 'temp-789' },
        { ...row, id: 'expired', updatedAt: new Date(Date.now() - 31 * 86400000).toISOString() },
      ],
    });
    writeFileSync(legacy, original);
    assert.ok(store.legacy);
    assert.equal(store.list().length, 0);
    store.importLegacy();
    store.importLegacy();
    assert.deepEqual(
      store
        .list()
        .map((chat) => catalog.get(chat.functionKey).key)
        .sort(),
      ['numpy.random.shuffle', 'sorted'],
    );
    assert.deepEqual(store.get(row.id)?.messages, row.messages);
    assert.equal(new ChatStore(folder, 'b'.repeat(64)).list().length, 0);
    assert.equal(readFileSync(legacy, 'utf8'), original);
  });
  test('corrupt history cannot be overwritten', () => {
    const file = join(root, 'chats-' + 'c'.repeat(64) + '.json');
    writeFileSync(file, 'broken');
    assert.throws(() => new ChatStore(root, 'c'.repeat(64)).list());
    assert.ok(existsSync(file));
    assert.equal(readFileSync(file, 'utf8'), 'broken');
  });
});
suite('Provider contracts', () => {
  test('custom API only accepts HTTPS without embedded credentials', () => {
    assert.throws(() => endpoint('http://api.example.org'));
    assert.throws(() => endpoint('https://user:secret@api.example.org'));
    assert.equal(endpoint('https://api.example.org/v1/'), 'https://api.example.org/v1/chat/completions');
  });
  for (const provider of Object.keys(providers) as Provider[]) {
    test(provider + ' sends credentials only in headers and reads its response', async () => {
      const mock = {
        openai: { output: [{ content: [{ text: 'yes' }] }] },
        gemini: { candidates: [{ content: { parts: [{ text: 'yes' }] } }] },
        claude: { content: [{ type: 'text', text: 'yes' }] },
        custom: { choices: [{ message: { content: 'yes' } }] },
      };
      const original = global.fetch;
      global.fetch = async (url, init) => {
        assert.ok(!String(url).includes('test_secret'));
        assert.ok(!String(init?.body).includes('test_secret'));
        assert.equal(init?.redirect, 'error');
        assert.ok(JSON.stringify(init?.headers).includes('test_secret'));
        return Response.json(mock[provider]);
      };
      try {
        const text = await direct(
          { provider, key: 'test_secret', model: 'test', url: 'https://example.org/v1' },
          'system',
          [{ role: 'user', content: 'hello' }],
          new AbortController().signal,
        );
        assert.equal(text, 'yes');
      } finally {
        global.fetch = original;
      }
    });
  }
});
