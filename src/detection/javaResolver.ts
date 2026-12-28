import { parser } from '@lezer/java';
import type { SymbolInfo } from '../data/insightsLoader';
import type { Match } from './functionResolver';

export function analyzeJava(code: string, index: ReadonlyMap<string, SymbolInfo>): Match[] {
  const matches: Match[] = [];
  const imports = new Map<string, string>();
  const available = (key: string) => index.get(key)?.language === 'java';
  parser.parse(code).iterate({
    enter(node) {
      if (node.name === 'ImportDeclaration' && node.node.getChild('static')) {
        const path = node.node.getChild('ScopedIdentifier');
        if (!path) {
          return;
        }
        const key = code.slice(path.from, path.to).replace(/\s+/g, '');
        if (available(key)) {
          imports.set(key.slice(key.lastIndexOf('.') + 1), key);
        }
        if (node.node.getChild('*')) {
          for (const name of index.keys()) {
            if (name.startsWith(key + '.') && available(name)) {
              imports.set(name.slice(key.length + 1), name);
            }
          }
        }
      }
      if (node.name !== 'MethodInvocation') {
        return;
      }
      const method = node.node.getChild('MethodName');
      if (!method) {
        return;
      }
      const call = code.slice(node.from, method.to).replace(/\s+/g, '');
      const key = call.includes('.') ? (available(call) ? call : 'java.lang.' + call) : imports.get(call);
      if (key && available(key)) {
        matches.push({ key, from: method.from, to: method.to });
      }
    },
  });
  return matches;
}
