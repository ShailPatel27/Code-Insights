"""Run scikit-learn examples locally. Optionally check the official Sphinx inventory."""
import contextlib
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import warnings
import zlib

for variable in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS", "LOKY_MAX_CPU_COUNT"):
    os.environ[variable] = "1"

import sklearn

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = """
const {generate} = require('./media/guided.cjs');
const fs = require('fs');
const dir = 'catalog/descriptions/python/sklearn/';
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
    names = {key for key, code in tasks if not key.endswith(" (guided)")}
    if len(sys.argv) > 1:
        inventory = Path(sys.argv[1]).read_bytes().split(b"\n", 4)[4]
        documented = set()
        for line in zlib.decompress(inventory).decode().splitlines():
            name, role = line.split()[:2]
            if name.startswith("sklearn.") and role.startswith("py:") and role != "py:module":
                parts = name.split(".")
                if not any(part.startswith("_") for part in parts[1:-1]):
                    documented.add(name.removeprefix("sklearn."))
        assert documented and not documented - names, sorted(documented - names)
        print(f"Verified {len(documented)} documented public paths")

    failures = 0
    for key, code in tasks:
        try:
            with contextlib.redirect_stdout(io.StringIO()) as output, warnings.catch_warnings():
                warnings.simplefilter("ignore")
                exec(compile(code, key, "exec"), {})
            if not output.getvalue().strip():
                raise ValueError("No output")
        except Exception as error:
            failures += 1
            print(key, type(error).__name__, str(error)[:150], flush=True)
    print(f"scikit-learn {sklearn.__version__}: {len(tasks)} checks, {failures} failures")
    if failures or not tasks:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
