const fs = require('node:fs');
const path = require('node:path');
const { generate } = require('../media/guided.cjs');
const root = path.join(__dirname, '..', 'catalog');
const source = path.join(root, 'descriptions');
const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const word = /^[a-zA-Z_]\w*$/;
const nonempty = (x) => typeof x === 'string' && x.trim().length > 0;
// Defaults such as kernel_size=(3, 3) contain commas within one parameter.
function* signatureArgs(args) {
  let start = 0, depth = 0, quote = '';
  for (let i = 0; i < args.length; i++) {
    const ch = args[i];
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = '';
    } else if (ch === '"' || ch === "'") quote = ch;
    else if ('([{'.includes(ch)) depth++;
    else if (')]}'.includes(ch)) depth = Math.max(0, depth - 1);
    else if (ch === ',' && !depth) {
      yield args.slice(start, i);
      start = i + 1;
    }
  }
  yield args.slice(start);
}
function keyFor(language, library, name) {
  if (language === 'python') return library === 'base_python' ? name : library + '.' + name;
  return [language, library, name].join('.');
}
function build() {
  const supported = Object.create(null);
  const guided = Object.create(null);
  const index = Object.create(null);
  const files = new Map();
  for (const language of fs.readdirSync(source).sort()) {
    if (!word.test(language)) throw Error('Invalid language ' + language);
    const dir = path.join(source, language);
    supported[language] = Object.create(null);
    for (const library of fs.readdirSync(dir).sort()) {
      if (!word.test(library)) throw Error('Invalid library ' + library);
      const groups = (supported[language][library] = Object.create(null));
      for (const file of fs.readdirSync(path.join(dir, library)).sort()) {
        const group = path.basename(file, '.json');
        if (!word.test(group) || !file.endsWith('.json')) throw Error('Invalid file ' + file);
        const entries = read(path.join(dir, library, file));
        const names = (groups[group] = Object.keys(entries).sort());
        if (!names.length) throw Error('Empty group ' + group);
        for (const name of names) {
          const entry = entries[name];
          const key = keyFor(language, library, name);
          if (index[key]) throw Error('Duplicate entry ' + key);
          if (!name.split('.').every((part) => word.test(part))) throw Error('Invalid name ' + name);
          for (const field of ['signature', 'description', 'returns', 'example', 'note']) {
            if (!nonempty(entry[field])) throw Error(key + ' needs ' + field);
          }
          if (
            !entry.parameters ||
            typeof entry.parameters !== 'object' ||
            Array.isArray(entry.parameters) ||
            !Object.values(entry.parameters).every(nonempty)
          )
            throw Error('Invalid parameters ' + key);
          const args = group === 'constants' || entry.attribute ? '' : entry.signature.slice(
            entry.signature.indexOf('(') + 1,
            entry.signature.lastIndexOf(')'),
          );
          for (const arg of signatureArgs(args)) {
            const id = arg
              .trim()
              .replace(/^[\[\]* ]+/, '')
              .match(/^\w+/)?.[0];
            if (id && !Object.hasOwn(entry.parameters, id))
              throw Error(key + ' needs a description for ' + id);
          }
          for (const field of ['output', 'resultType']) {
            if (field in entry && !nonempty(entry[field])) throw Error('Invalid ' + key + ' ' + field);
          }
          if (entry.mutates !== undefined && typeof entry.mutates !== 'boolean')
            throw Error('Invalid mutation flag ' + key);
          if ('playground' in entry) {
            try {
              generate(entry.playground);
            } catch (err) {
              throw Error(key + ' playground: ' + err.message);
            }
            (((guided[language] ??= {})[library] ??= {})[group] ??= []).push(name);
          }
          index[key] = {
            language,
            library,
            group,
            name,
            resultType: entry.resultType,
            returnsSelf: library === 'torch' && entry.returns === 'Self' ? true : undefined,
            bases: entry.bases,
            ufunc: entry.ufunc,
            attribute: entry.attribute,
            mutates: entry.mutates,
          };
        }
        files.set([language, library, file].join('/'), JSON.stringify(entries));
      }
    }
  }
  return { supported, guided, index, files };
}
function pending(index, filter) {
  const backlog = read(path.join(root, 'backlog.json'));
  const remaining = {};
  for (const [language, libraries] of Object.entries(backlog)) {
    for (const [lib, groups] of Object.entries(libraries)) {
      if (filter && filter !== language && filter !== lib) continue;
      for (const [group, names] of Object.entries(groups)) {
        const missing = names.filter((name) => !index[keyFor(language, lib, name)]);
        if (missing.length) ((remaining[language] ??= {})[lib] ??= {})[group] = missing;
      }
    }
  }
  return remaining;
}
if (require.main === module) {
  const { supported, guided, index } = build();
  const output = path.join(root, 'supported.json');
  const serialized = JSON.stringify(supported, null, 2) + '\n';
  const action = process.argv[2];
  if (action === 'prompt') {
    console.log(
      'Write a separate JSON object per group for catalog/descriptions/<language>/<library>/<group>.json. Use the exact relative names as keys. Describe all named arguments in parameters. Use {} for no arguments. Cover only the missing names below. Verify with official documentation. Use this example schema, include a short self-contained example and expected output. Omit resultType when uncertain. Use the canonical type including the library. Set mutates to true only for operations that always mutate in place and return None.',
    );
    const queue = pending(index, process.argv[3]);
    const sample =
      queue.java && !queue.python
        ? { 'Math.abs': read(path.join(source, 'java', 'lang', 'core.json'))['Math.abs'] }
        : { sort: read(path.join(source, 'python', 'numpy', 'ordering.json')).sort };
    console.log(JSON.stringify(sample, null, 2));
    console.log(JSON.stringify(queue, null, 2));
  } else {
    const coverage = path.join(root, 'guided.json');
    const list = JSON.stringify(guided, null, 2) + '\n';
    if (action === 'sync') fs.writeFileSync(coverage, list);
    if (fs.readFileSync(coverage, 'utf8').replace(/\r\n/g, '\n') !== list)
      throw Error('Run npm run catalog:sync to update catalog/guided.json.');
    if (action === 'sync') fs.writeFileSync(output, serialized);
    if (fs.readFileSync(output, 'utf8').replace(/\r\n/g, '\n') !== serialized)
      throw Error('Run npm run catalog:sync to update catalog/supported.json.');
    console.log(Object.keys(index).length + ' insights in ' + Object.keys(supported).length + ' languages');
  }
}
module.exports = { build, pending, source };
