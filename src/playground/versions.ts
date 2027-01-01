import { readdir } from 'node:fs/promises';
import { dirname, join, basename } from 'node:path';
import { distributionName } from './runner';

const variants: Record<string, string[]> = {
  cv2: ['opencv-contrib-python', 'opencv-python', 'opencv-python-headless', 'opencv-contrib-python-headless'],
  psycopg2: ['psycopg2-binary', 'psycopg2'],
  tensorflow: ['tensorflow', 'tensorflow-cpu', 'tensorflow-intel'],
};
const normalize = (s: string) => s.replace(/[_.-]+/g, '-').toLowerCase();

export function installedVersions(library: string, names: string[]) {
  const wanted = variants[library] ?? [normalize(distributionName(library).split('[')[0])];
  const matches: string[] = [];
  for (const name of names) {
    const match = /^([a-z0-9_.-]+)-([0-9][a-z0-9_.!+-]*)\.dist-info$/i.exec(name);
    if (match && wanted.includes(normalize(match[1]))) {
      matches.push(normalize(match[1]) + ' ' + match[2]);
    }
  }
  return matches.sort();
}

// Probe only conventional metadata directories. Never start a workspace executable on hover.
export async function distributions(executable: string) {
  const bin = dirname(executable);
  const prefix = /^(bin|scripts)$/i.test(basename(bin)) ? dirname(bin) : bin;
  const names = async (path: string) => readdir(path).catch(() => [] as string[]);
  const roots = [join(prefix, 'Lib', 'site-packages')];
  if (process.platform !== 'win32') {
    const lib = join(prefix, 'lib');
    for (const dir of await names(lib)) {
      if (/^python3\.\d+t?$/.test(dir)) {
        roots.push(join(lib, dir, 'site-packages'), join(lib, dir, 'dist-packages'));
      }
    }
    roots.push(join(lib, 'python3', 'dist-packages'));
  }
  return [...new Set((await Promise.all(roots.map(names))).flat().filter((n) => n.endsWith('.dist-info')))];
}
