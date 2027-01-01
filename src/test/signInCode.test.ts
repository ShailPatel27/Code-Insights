import { strict as assert } from 'node:assert';
import { suite, test } from 'mocha';
import { signInCode } from '../ai/signInCode';

suite('Browser sign-in', () => {
  const challenge = 'a'.repeat(64);
  const uri = {
    scheme: 'vscode',
    authority: 'Lenex.code-insights',
    path: '/sign-in/' + challenge,
    fragment: 'b'.repeat(64),
  };
  test('accepts a callback for the active challenge and editor', () => {
    for (const scheme of ['vscode', 'vscode-insiders']) {
      assert.equal(signInCode({ ...uri, scheme }, scheme, challenge), uri.fragment);
    }
  });
  test('ignores wrong destinations, stale attempts and malformed codes', () => {
    for (const change of [
      { scheme: 'other' },
      { authority: 'other' },
      { path: '/sign-in/' + 'c'.repeat(64) },
      { fragment: '' },
      { fragment: 'X'.repeat(64) },
      { fragment: uri.fragment + '0' },
    ]) {
      assert.equal(signInCode({ ...uri, ...change }, uri.scheme, challenge), undefined);
    }
  });
});
