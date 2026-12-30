"""Exercise only Seaborn entries with rendered figures and no network downloads."""
import contextlib
import io
import json
import os
from pathlib import Path
import subprocess
import warnings

os.environ["MPLBACKEND"] = "Agg"
import matplotlib.pyplot as plt
import seaborn as sns
import seaborn.objects as so

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = """
const {generate} = require('./media/guided.cjs');
const fs = require('fs');
const dir = 'catalog/descriptions/python/seaborn/';
const tasks = [];
for (const file of fs.readdirSync(dir)) {
  for (const [key, entry] of Object.entries(JSON.parse(fs.readFileSync(dir + file)))) {
    tasks.push([key, entry.example]);
    if (entry.playground) tasks.push([key + ' (guided)', generate(entry.playground)]);
  }
}
process.stdout.write(JSON.stringify(tasks));
"""


def main():
    tasks = json.loads(subprocess.check_output(["node", "-e", SCRIPT], cwd=ROOT))
    names = {key for key, _ in tasks}
    for module, prefix in [(sns, ""), (so, "objects.")]:
        for name, obj in vars(module).items():
            if not name.startswith("_") and callable(obj) and getattr(obj, "__module__", "").startswith("seaborn"):
                assert prefix + name in names, prefix + name
    warnings.simplefilter("ignore")
    failures = 0
    for key, code in tasks:
        try:
            with plt.rc_context(), contextlib.redirect_stdout(io.StringIO()) as output:
                exec(compile(code, key, "exec"), {})
                for number in plt.get_fignums():
                    plt.figure(number).canvas.draw()
            if not output.getvalue().strip():
                raise ValueError("No output")
        except Exception as error:
            failures += 1
            print(key, type(error).__name__, str(error)[:150], flush=True)
        finally:
            plt.close("all")
    print(f"Seaborn {sns.__version__}: {len(tasks)} checks, {failures} failures")
    if failures or not tasks:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
