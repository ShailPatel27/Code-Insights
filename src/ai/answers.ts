import { parser } from '@lezer/python';

const voices = {
  simple: 'Use plain language and explain unfamiliar terms.',
  complex: 'Use precise technical language for an experienced programmer.',
  monkey:
    'Explain like a playful monkey teaching a friend. Use tiny sentences and a concrete banana or jungle analogy. Keep facts and code accurate, never mock the reader.',
};

export function answerPreferences(style?: string, length?: string) {
  const voice = style === 'complex' || style === 'monkey' ? style : 'simple';
  const detail = length === 'detailed' ? 'detailed' : 'short';
  return {
    detail,
    instruction: [
      voices[voice],
      detail === 'short'
        ? 'Lead with the answer. Use at most 3 sentences and 60 words, no headings or recap.'
        : 'Explain the reasoning step by step, including relevant tradeoffs or pitfalls. Avoid repetition.',
      'When code helps, give one compact, standalone fenced example. Include every import, sample input and visible output. Check for undefined names. No placeholders, REPL prompts or separate setup blocks. For Java use class Main with main().',
    ].join(' '),
  };
}

// Only fill familiar missing imports. Never guess packages from arbitrary names.
const imports = new Map([
  ...[
    'time',
    'math',
    'random',
    'json',
    're',
    'asyncio',
    'statistics',
    'itertools',
    'collections',
    'functools',
    'numpy',
    'pandas',
    'torch',
  ].map((name): [string, string] => [name, 'import ' + name]),
  ['np', 'import numpy as np'],
  ['pd', 'import pandas as pd'],
  ['plt', 'import matplotlib.pyplot as plt'],
  ['sns', 'import seaborn as sns'],
  ['sleep', 'from time import sleep'],
  ['Path', 'from pathlib import Path'],
  ['Counter', 'from collections import Counter'],
]);

export function completePythonImports(code: string) {
  const tree = parser.parse(code);
  const missing = new Set<string>();
  const reserved = new Set<string>();
  let invalid = false;
  tree.iterate({
    enter(ref) {
      if (ref.type.isError) {
        invalid = true;
      }
      if (ref.name !== 'VariableName') {
        return;
      }
      const name = code.slice(ref.from, ref.to);
      if (!imports.has(name)) {
        return;
      }
      const parent = ref.node.parent;
      const call = ['sleep', 'Path', 'Counter'].includes(name);
      if (
        parent?.name === (call ? 'CallExpression' : 'MemberExpression') &&
        parent.firstChild?.from === ref.from &&
        (call || parent.firstChild.nextSibling?.name === '.')
      ) {
        missing.add(name);
      } else if (parent?.name !== 'ImportStatement' || ref.node.prevSibling?.name !== 'from') {
        reserved.add(name);
      }
    },
  });
  if (invalid) {
    return code;
  }
  const lines = [...missing].filter((name) => !reserved.has(name)).map((name) => imports.get(name));
  if (!lines.length) {
    return code;
  }
  // Preserve module docstrings, encoding comments and future directives.
  let offset = 0;
  for (let node = tree.topNode.firstChild; node; node = node.nextSibling) {
    if (
      node.name !== 'Comment' &&
      node.firstChild?.name !== 'String' &&
      !/^from\s+__future__\s+import\b/.test(code.slice(node.from, node.to))
    ) {
      break;
    }
    offset = node.to;
  }
  return (
    (offset ? code.slice(0, offset) + '\n' : '') + lines.join('\n') + '\n' + code.slice(offset).trimStart()
  );
}
