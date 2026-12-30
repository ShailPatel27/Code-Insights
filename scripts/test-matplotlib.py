"""Exercise reviewed Matplotlib examples in one headless interpreter."""
import contextlib
import io
import json
import logging
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import warnings

os.environ['MPLBACKEND'] = 'Agg'
import matplotlib.pyplot as plt

root = Path(__file__).resolve().parents[1]
def examples():
    script = """
const {build} = require('./scripts/catalog.cjs');
const {generate} = require('./media/guided.cjs');
const tasks = [];
for (const [path, content] of build().files) {
  if (!path.startsWith('python/matplotlib/')) continue;
  for (const [key, entry] of Object.entries(JSON.parse(content))) {
    tasks.push([key, entry.example, !!entry.inspection, !!entry.preview]);
    if (entry.playground) tasks.push([key + ' (guided)', generate(entry.playground), false, !!entry.preview]);
  }
}
process.stdout.write(JSON.stringify(tasks));
"""
    return json.loads(subprocess.check_output(['node', '-e', script], cwd=root))

def main():
    tasks = examples()
    logging.disable(logging.WARNING)
    warnings.filterwarnings('ignore')
    failures = []
    plots = inspected = unavailable = passed = 0
    with tempfile.TemporaryDirectory() as tmp, contextlib.chdir(tmp):
        for key, code, inspection, preview in tasks:
            if len(sys.argv) > 1 and not key.startswith(tuple(sys.argv[1:])):
                continue
            try:
                with plt.rc_context(), contextlib.redirect_stdout(io.StringIO()) as output:
                    exec(compile(code, key, 'exec'), {'__name__': '__main__'})
                    if plt.get_fignums():
                        plt.gcf().canvas.draw()
                        plots += 1
                    elif preview:
                        raise ValueError("Missing figure preview")
                    if inspection:
                        inspected += 1
                        unavailable += output.getvalue().startswith('Unavailable in this environment')
                    passed += 1
            except Exception as error:
                failures.append(key)
                print(key, type(error).__name__, str(error)[:110], flush=True)
            finally:
                plt.close('all')
    print(f'{passed} passed, {plots} plots, {inspected} inspections ({unavailable} unavailable), {len(failures)} failed')
    if failures or not passed:
        sys.exit(1)

if __name__ == '__main__':
    main()
