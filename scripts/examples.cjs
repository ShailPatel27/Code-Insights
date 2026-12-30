/* Opt-in integration test. Only run with reviewed catalog content. */
const { build } = require('./catalog.cjs');
const { generate } = require('../media/guided.cjs');
const { execute } = require('../out/playground/runner');
const { resolve } = require('node:path');
const python = process.env.INSIGHTS_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const tasks = [];
if (process.argv[2] === 'lang' && !process.env.INSIGHTS_JAVA)
  throw Error('Set INSIGHTS_JAVA to the java executable from JDK 11 or newer.');
for (const [path, data] of build().files) {
  for (const [key, e] of Object.entries(JSON.parse(data))) {
    const [language, library] = path.split('/');
    if (language !== 'python' && !process.env.INSIGHTS_JAVA) continue;
    if (process.argv[2] && ![library, key].includes(process.argv[2])) continue;
    const plot = library === 'matplotlib' && e.preview === true;
    tasks.push({ key, language, library, code: e.example, expected: e.output, plot });
    if (e.playground) tasks.push({ key: key + ' (guided)', library, code: generate(e.playground), plot });
  }
}
if (!tasks.length) throw Error('No matching examples. Check your filter and runtime configuration.');
let passed = 0;
async function worker() {
  while (tasks.length) {
    const task = tasks.shift();
    const result = await execute({
      ...task,
      executable: task.language === 'java' ? process.env.INSIGHTS_JAVA : python,
      script: resolve('runtime/play.py'),
      stdin: '21\n',
      timeout: 20000,
      signal: new AbortController().signal,
      stream: () => {},
    });
    if (
      result.status !== 'success' ||
      (task.language === 'java' && result.stdout.trim() !== task.expected) ||
      (task.plot && !result.image)
    ) {
      console.error(task.key, result.status, result.stderr.slice(-500));
      process.exitCode = 1;
    } else passed++;
  }
}
Promise.all([worker(), worker()]).then(() => console.log('Executed successfully:', passed));
