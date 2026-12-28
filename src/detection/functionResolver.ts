import { analyzeJava } from './javaResolver';
import { parser } from '@lezer/python';
import type { SyntaxNode } from '@lezer/common';
import type { SymbolInfo } from '../data/insightsLoader';

export type Span = { from: number; to: number };
export type Match = Span & {
  key: string;
  warning?: Span & { replacement?: string };
};

type Scope = Map<string, string | undefined>;

function children(node: SyntaxNode) {
  const parts: SyntaxNode[] = [];
  for (let child = node.firstChild; child; child = child.nextSibling) {
    if (child.name !== 'Comment') {
      parts.push(child);
    }
  }
  return parts;
}

export function analyze(code: string, index: ReadonlyMap<string, SymbolInfo>, language = 'python'): Match[] {
  if (language === 'java') {
    return analyzeJava(code, index);
  }
  if (language !== 'python') {
    return [];
  }
  const matches: Match[] = [];
  const text = (node: SyntaxNode) => code.slice(node.from, node.to);
  const names = new Map<string, string | undefined>();
  for (const [key, meta] of index) {
    if (meta.library === 'base_python' && !key.includes('.')) {
      names.set(key, key);
    }
  }
  function symbol(node: SyntaxNode | null, scope: Scope): string | undefined {
    if (!node) {
      return;
    }
    switch (node.name) {
      case 'VariableName':
        return scope.get(text(node));
      case 'ArrayExpression':
      case 'ArrayComprehensionExpression':
        return 'list';
      case 'DictionaryExpression':
      case 'DictionaryComprehensionExpression':
        return 'dict';
      case 'SetExpression':
      case 'SetComprehensionExpression':
        return 'set';
      case 'TupleExpression':
        return 'tuple';
      case 'Number': {
        const literal = text(node);
        if (/j$/i.test(literal)) {
          return;
        }
        return /^0[xob]/i.test(literal) || !/[.e]/i.test(literal) ? 'int' : 'float';
      }
      case 'UnaryExpression':
        if (node.lastChild?.name === 'Number' && /^[+-]$/.test(text(node.firstChild!))) {
          return symbol(node.lastChild, scope);
        }
        return;
      case 'String':
        return /^(?:br?|rb)['"]/i.test(text(node)) ? 'bytes' : 'str';
      case 'FormatString':
        return 'str';
      case 'ParenthesizedExpression':
        return symbol(node.firstChild?.nextSibling ?? null, scope);
      case 'CallExpression': {
        const key = symbol(node.firstChild, scope);
        if (!key) {
          return;
        }
        const args = text(node.lastChild ?? node);
        if (
          key.startsWith('pandas.') &&
          /\b(?:inplace\s*=\s*True|chunksize\s*=|iterator\s*=\s*True|sheet_name\s*=\s*None)/.test(args)
        ) {
          return;
        }
        return index.get(key)?.resultType;
      }
      case 'MemberExpression': {
        const base = symbol(node.firstChild, scope);
        if (!base) {
          return;
        }
        if (node.lastChild?.name === 'PropertyName') {
          return base + '.' + text(node.lastChild);
        }
        if (base === 'pandas.DataFrame' && node.lastChild?.getChild('String')) {
          return 'pandas.Series';
        }
        return;
      }
    }
  }
  function imports(node: SyntaxNode, scope: Scope) {
    const parts = children(node);
    const i = parts.findIndex((n) => n.name === 'import');
    if (i < 0) {
      return;
    }
    const prefix = i ? parts.slice(1, i).map(text).join('') + '.' : '';
    const items = parts
      .slice(i + 1)
      .filter((n) => !['(', ')'].includes(n.name))
      .map(text)
      .join(' ');
    for (const item of items.split(',')) {
      const [raw, alias] = item.trim().split(/\s+as\s+/);
      const name = raw.replace(/\s/g, '');
      if (!name || name === '*') {
        continue;
      }
      const local = alias ?? name.split('.')[0];
      scope.set(local, prefix ? prefix + name : alias ? name : local);
    }
  }
  function visit(node: SyntaxNode, scope: Scope): void {
    if (node.name === 'ImportStatement') {
      imports(node, scope);
      return;
    }
    if (['FunctionDefinition', 'ClassDefinition', 'LambdaExpression'].includes(node.name)) {
      const name = node.getChild('VariableName');
      if (name && node.name !== 'LambdaExpression') {
        scope.set(text(name), undefined);
      }
      const inner = new Map(scope);
      for (const part of children(node)) {
        if (part.name === 'ParamList') {
          for (const param of part.getChildren('VariableName')) {
            if (param.prevSibling?.name !== 'AssignOp') {
              inner.set(text(param), undefined);
            }
          }
        }
        visit(part, inner);
      }
      return;
    }
    if (node.name === 'ForStatement') {
      for (const part of children(node)) {
        if (part.name === 'in') {
          break;
        }
        if (part.name === 'VariableName') {
          scope.set(text(part), undefined);
        }
      }
    }
    if (node.name === 'CallExpression') {
      const callee = node.firstChild;
      const key = symbol(callee, scope);
      const meta = key && index.get(key);
      const id = callee?.name === 'MemberExpression' ? callee.lastChild : callee;
      if (
        key &&
        meta &&
        meta.language === 'python' &&
        id &&
        ['VariableName', 'PropertyName'].includes(id.name)
      ) {
        const hit: Match = { key, from: id.from, to: id.to };
        const parent = node.parent;
        if (
          meta.mutates &&
          parent?.name === 'AssignStatement' &&
          parent.lastChild?.from === node.from &&
          parent.firstChild?.name === 'VariableName' &&
          parent.getChildren('AssignOp').length === 1 &&
          text(parent.firstChild) !== '_' &&
          node.lastChild?.lastChild?.name === ')'
        ) {
          const receiver = callee?.firstChild;
          let replacement: string | undefined;
          if (
            key === 'list.sort' &&
            scope.get('sorted') === 'sorted' &&
            receiver?.name === 'VariableName' &&
            text(receiver) !== 'list'
          ) {
            const args = text(node.lastChild).slice(1, -1);
            replacement = 'sorted(' + text(receiver) + (args.trim() ? ', ' + args : '') + ')';
          }
          hit.warning = { from: node.from, to: node.to, replacement };
        }
        matches.push(hit);
      }
    }
    for (let child = node.firstChild; child; child = child.nextSibling) {
      visit(child, scope);
    }
    if (
      node.name === 'AssignStatement' ||
      node.name === 'UpdateStatement' ||
      node.name === 'DeleteStatement'
    ) {
      const parts = children(node);
      const end = parts.findLastIndex((p) => p.name === 'AssignOp' || p.name === 'UpdateOp');
      const rhs = parts.at(-1);
      const targets = (end < 0 ? parts : parts.slice(0, end)).filter((p) => p.name === 'VariableName');
      const type =
        node.name === 'AssignStatement' &&
        end === parts.length - 2 &&
        rhs &&
        targets.length === node.getChildren('AssignOp').length
          ? symbol(rhs, scope)
          : undefined;
      for (const target of targets) {
        scope.set(text(target), type);
      }
    }
  }
  visit(parser.parse(code).topNode, names);
  return matches.sort((a, b) => a.from - b.from);
}

export function at(matches: Match[], offset: number) {
  return matches.find((m) => offset >= m.from && offset < m.to);
}
