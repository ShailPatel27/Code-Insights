import { strict as assert } from 'node:assert';
import { suite, test } from 'mocha';

const { generate } = require('../../media/guided.cjs');

suite('Web templates', () => {
  test('preserves escaped Jinja expressions alongside guided fields', () => {
    const inputs = [{ name: 'value', type: 'string', label: 'Name', default: 'Ada' }];
    const template = 'template = "\\{{ name }}"\nprint(template, {{value}})';
    assert.equal(generate({ template, inputs }), 'template = "{{ name }}"\nprint(template, "Ada")');
    assert.throws(() => generate({ template: '{{unknown}} {{value}}', inputs }), /Unknown field/);
  });
});
