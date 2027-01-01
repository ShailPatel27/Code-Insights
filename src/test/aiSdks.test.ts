import { strict as assert } from 'node:assert';
import { suite, test } from 'mocha';
import type { SymbolInfo } from '../data/insightsLoader';
import { imports } from '../data/packs';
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
  entry('google_genai.Client', 'google_genai.Client');
  entry('google_genai.Client.models', 'google_genai.models.Models', true);
  entry('google_genai.models.Models.generate_content', 'google_genai.types.GenerateContentResponse');
  entry('google_genai.types.GenerateContentResponse.candidates', undefined, true);
  entry('google_genai.types.Candidate.content', 'google_genai.types.Content', true);
  entry('google_genai.types.Content.parts', undefined, true);
  entry('google_genai.types.Part.text', undefined, true);
  entry('ollama.AsyncClient', 'ollama.AsyncClient');
  entry('ollama.AsyncClient.chat', 'ollama.ChatResponse');
  entry('ollama.ChatResponse.message', 'ollama.Message', true);
  entry('ollama.Message.content', undefined, true);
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

  test('loads Google Gen AI for its own namespace and resolves nested content', () => {
    for (const code of [
      'import google.genai', 'from google import genai as ai', 'import google.genai as ai',
      'from google.genai.types import Part', 'from google import (auth, genai)',
    ]) {assert.ok(imports(code).has('google_genai'), code);}
    for (const code of ['from google import auth', 'import google.genai_extra', 'from google import auth as genai'])
      {assert.ok(!imports(code).has('google_genai'), code);}
    const code = 'from google import genai\nclient = genai.Client()\nr = client.models.generate_content()\nprint(r.candidates[0].content.parts[0].text)';
    assert.ok(keys(code).includes('google_genai.types.Part.text'));
  });

  test('follows an awaited Ollama response to message content', () => {
    const code = 'import ollama\nasync def demo():\n    result = await ollama.AsyncClient().chat()\n    print(result.message.content)';
    assert.ok(keys(code).includes('ollama.Message.content'));
  });

  test('maps missing Google imports to the correct distribution', () => {
    assert.equal(missingPackage("No module named 'google.genai'"), 'google-genai');
    assert.equal(missingPackage("from google import genai\nNo module named 'google'"), 'google-genai');
    assert.equal(missingPackage("cannot import name 'genai' from 'google'"), 'google-genai');
    assert.equal(missingPackage("No module named 'google.auth'"), undefined);
    assert.equal(missingPackage("No module named 'ollama'"), 'ollama');
  });

  test('recognizes provider and transport dependencies', () => {
    for (const name of ['openai', 'anthropic', 'httpx2'])
      {assert.equal(missingPackage("No module named '" + name + "'"), name);}
  });
});
