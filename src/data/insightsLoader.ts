import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export type SymbolInfo = {
  language: string;
  library: string;
  group: string;
  name: string;
  resultType?: string;
  returnsSelf?: boolean;
  bases?: string[];
  ufunc?: boolean;
  attribute?: boolean;
  mutates?: boolean;
};
export type Insight = SymbolInfo & {
  key: string;
  signature: string;
  description: string;
  returns: string;
  note: string;
  example: string;
  inspection?: boolean;
  output?: string;
  parameters: Record<string, string>;
  playground?: {
    template: string;
    inputs: { name: string; label: string; type: string; default: unknown; options?: unknown[] }[];
  };
};

export function canonical(key: string): string {
  return key
    .replace(/^python\./, '')
    .replace(/^np\./, 'numpy.')
    .replace(/^ndarray\./, 'numpy.ndarray.');
}

export class Catalog {
  readonly index: Map<string, SymbolInfo>;
  private groups = new Map<string, Record<string, Insight>>();
  constructor(private readonly root: string) {
    this.index = new Map(Object.entries(this.read('index')));
    if (!this.index.size) {
      throw new Error('Empty Code Insights catalog');
    }
  }
  private read(name: string) {
    return JSON.parse(readFileSync(join(this.root, name + '.json'), 'utf8'));
  }
  get(key: string): Insight {
    key = canonical(key);
    const meta = this.index.get(key);
    if (!meta) {
      throw new Error('Unsupported function: ' + key);
    }
    const file = meta.language + '/' + meta.library + '/' + meta.group;
    if (!this.groups.has(file)) {
      this.groups.set(file, this.read(file));
    }
    const entry = this.groups.get(file)?.[meta.name];
    if (!entry?.signature) {
      throw new Error('Incomplete entry in ' + file + ': ' + key);
    }
    return { ...entry, ...meta, key };
  }
}
