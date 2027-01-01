import { strict as assert } from 'node:assert';
import { suite, test } from 'mocha';
import type { SymbolInfo } from '../data/insightsLoader';
import { imports } from '../data/packs';
import { analyze } from '../detection/functionResolver';
import { missingPackage } from '../playground/runner';

suite('Hugging Face Transformers', () => {
  const index = new Map<string, SymbolInfo>();
  function entry(key: string, resultType?: string, attribute = false) {
    const [library, ...parts] = key.split('.');
    index.set(key, { library, language: 'python', group: 'core', name: parts.join('.'), attribute, resultType });
  }

  test('follows inherited factories through deep imports and aliases', () => {
    const base = 'transformers.PreTrainedModel';
    const bert = 'transformers.BertModel';
    entry(bert, bert);
    index.set(bert, { ...index.get(bert)!, bases: [base] });
    entry(base + '.from_pretrained', base);
    entry(base + '.eval');
    entry(bert + '.forward');
    const code = 'from transformers.models.bert.modeling_bert import BertModel as B\nm = B.from_pretrained(path).eval()\nm.forward(ids)';
    const hits = analyze(code, index).map(m => m.key);
    for (const key of [bert, base + '.from_pretrained', base + '.eval', bert + '.forward']) {assert.ok(hits.includes(key), key);}
    assert.ok(imports(code).has('transformers'));
    assert.equal(missingPackage("No module named 'transformers'"), 'transformers');
  });

  test('distinguishes generation models from plain encoders', () => {
    const generate = 'transformers.GenerationMixin.generate';
    entry(generate);
    for (const name of ['AutoModelForCausalLM', 'AutoModel']) {
      const type = 'transformers.' + name;
      entry(type, type);
      entry(type + '.from_config', 'transformers.PreTrainedModel');
      const code = 'import transformers as hf\nmodel = hf.' + name + '.from_config(cfg)\nmodel.generate(ids)';
      const hits = analyze(code, index).map(m => m.key);
      assert.ok(hits.includes(type));
      assert.equal(hits.includes(generate), name === 'AutoModelForCausalLM');
    }
  });
});
