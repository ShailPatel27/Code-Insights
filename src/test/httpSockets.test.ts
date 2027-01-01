import { strict as assert } from 'node:assert';
import { suite, test } from 'mocha';
import type { SymbolInfo } from '../data/insightsLoader';
import { analyze } from '../detection/functionResolver';

suite('aiohttp and websockets', () => {
  const index = new Map<string, SymbolInfo>();
  function entry(key: string, resultType?: string, attribute = false) {
    const [library, ...parts] = key.split('.');
    index.set(key, { library, language: 'python', group: 'core', name: parts.join('.'), attribute, resultType });
  }

  function hits(code: string) {
    return analyze(code, index).map(m => m.key);
  }

  test('tracks session responses through async with and await', () => {
    const session = 'aiohttp.ClientSession';
    const response = 'aiohttp.ClientResponse';
    entry(session, session);
    for (const name of ['close', 'get', 'ws_connect']) {entry(session + '.' + name);}
    entry(response + '.close');
    entry(response + '.json');
    entry('aiohttp.ClientWebSocketResponse.receive');
    const start = 'import aiohttp\nasync with aiohttp.ClientSession() as session:\n    ';
    for (const body of ['async with session.get(url) as r:\n        await r.json()', 'r = await session.get(url)\n    await r.json()']) {
      assert.ok(hits(start + body).includes(response + '.json'));
    }
    assert.ok(hits(start + 'ws = await session.ws_connect(url)\n    await ws.receive()').includes('aiohttp.ClientWebSocketResponse.receive'));
    assert.ok(!hits(start + 'session.get(url).json()').includes(response + '.json'));
  });

  test('resolves route decorators', () => {
    entry('aiohttp.web.RouteTableDef', 'aiohttp.web.RouteTableDef');
    entry('aiohttp.web.RouteTableDef.get');
    assert.ok(hits('from aiohttp import web\nroutes = web.RouteTableDef()\n@routes.get("/")\nasync def handler(request): pass')
      .includes('aiohttp.web.RouteTableDef.get'));
  });

  test('distinguishes synchronous and asynchronous WebSocket clients', () => {
    for (const mode of ['', 'asyncio.client.', 'sync.client.', 'trio.client.']) {
      const prefix = 'websockets.' + mode;
      entry(prefix + 'connect');
      entry(prefix + 'ClientConnection.' + (mode === 'trio.client.' ? 'aclose' : 'close'));
      entry(prefix + 'ClientConnection.recv');
      const code = 'from ' + prefix.slice(0, -1) + ' import connect\n' +
        (mode === 'sync.client.' ? '' : 'async ') + 'with connect(url) as socket:\n    ' +
        (mode === 'sync.client.' ? '' : 'await ') + 'socket.recv()';
      assert.ok(hits(code).includes(prefix + 'ClientConnection.recv'), mode);
    }
  });
});
