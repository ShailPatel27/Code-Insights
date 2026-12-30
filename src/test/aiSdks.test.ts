import { strict as assert } from 'node:assert';
import { suite, test } from 'mocha';
import type { SymbolInfo } from '../data/insightsLoader';
import { analyze } from '../detection/functionResolver';
import { missingPackage } from '../playground/runner';

suite('Python AI clients', () => {
  const index = new Map<string, SymbolInfo>();
  function entry(key: string, resultType?: string, attribute = false) {
    const [library, ...parts] = key.split('.');
    index.set(key, { library, language: 'python', group: 'core', name: parts.join('.'), attribute, resultType });
  }
  entry('openai.AsyncOpenAI', 'openai.AsyncOpenAI');
  entry('openai.AsyncOpenAI.close');
  entry('openai.AsyncOpenAI.responses.create', 'openai.types.responses.Response');
  entry('openai.types.responses.Response.output_text', undefined, true);
  entry('openai.OpenAI.responses', undefined, true);
  entry('openai.OpenAI.responses.create');
  entry('anthropic.Client', 'anthropic.Anthropic');
  entry('anthropic.Anthropic.messages', undefined, true);
  entry('anthropic.Anthropic.with_raw_response.messages', undefined, true);
  entry('anthropic.Anthropic.with_raw_response.messages.create');
  const keys = (code: string) => analyze(code, index).map(m => m.key);

  test('follows an awaited response through an async client alias', () => {
    const code = [
      'from openai import AsyncOpenAI as Client',
      'async def demo():',
      '    async with Client() as client:',
      '        result = await client.responses.create(input="Hello")',
      '        print(result.output_text)',
    ].join('\n');
    assert.ok(keys(code).includes('openai.types.responses.Response.output_text'));
  });

  test('recognizes module resources and stops after reassignment', () => {
    const code = 'from openai import responses as r\nr.create()\nr = other\nr.create()';
    assert.equal(keys(code).filter(key => key === 'openai.OpenAI.responses.create').length, 1);
  });

  test('maps a raw response wrapper on a nested Anthropic resource', () => {
    const code = 'from anthropic import Client\nc = Client()\nc.messages.with_raw_response.create()';
    assert.ok(keys(code).includes('anthropic.Anthropic.with_raw_response.messages.create'));
  });

  test('recognizes provider and transport dependencies', () => {
    for (const name of ['openai', 'anthropic', 'httpx2'])
      assert.equal(missingPackage("No module named '" + name + "'"), name);
  });
});
