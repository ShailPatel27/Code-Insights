"""Run reviewed pandas examples and guided defaults in one Python 3.11+ process."""
import contextlib
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import warnings

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

root = Path(__file__).resolve().parents[1]
script = """
const {generate} = require('./media/guided.cjs');
const fs = require('fs');
const dir = 'catalog/descriptions/python/pandas/';
const tasks = [];
for (const file of fs.readdirSync(dir)) {
  for (const [key, entry] of Object.entries(JSON.parse(fs.readFileSync(dir + file)))) {
    tasks.push([key, entry.example, entry.inspection, entry.output, entry.preview]);
    if (entry.playground) tasks.push([key + ' (guided)', generate(entry.playground), false, null, entry.preview]);
  }
}
process.stdout.write(JSON.stringify(tasks));
"""


def main():
    tasks = json.loads(subprocess.check_output(["node", "-e", script], cwd=root))
    warnings.filterwarnings("ignore", category=DeprecationWarning)
    failed = passed = inspected = guided = 0
    with tempfile.TemporaryDirectory() as tmp, contextlib.chdir(tmp):
        for key, code, inspection, expected, preview in tasks:
            if len(sys.argv) > 1 and not key.startswith(tuple(sys.argv[1:])):
                continue
            try:
                with contextlib.redirect_stdout(io.StringIO()) as output:
                    exec(compile(code, key, "exec"), {"__name__": "__main__"})
                if preview:
                    if not plt.get_fignums():
                        raise ValueError("No plot generated")
                    plt.gcf().canvas.draw()
                actual = output.getvalue().strip()
                if expected is not None and actual != expected.strip():
                    raise ValueError(f"Expected {expected!r}, got {actual!r}")
                if inspection and not actual:
                    raise ValueError("Empty API inspection")
                inspected += bool(inspection)
                guided += key.endswith(" (guided)")
                passed += 1
            except Exception as error:
                failed += 1
                print(key, type(error).__name__, str(error)[:130])
            finally:
                plt.close("all")
    print(f"{passed} passed ({guided} guided, {inspected} inspections), {failed} failed")
    if failed or not passed:
        sys.exit(1)


if __name__ == "__main__":
    main()
