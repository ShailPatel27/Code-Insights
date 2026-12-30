"""Run OpenCV examples locally."""
import ast
import contextlib
import inspect
import io
import json
import os
from pathlib import Path
import subprocess
import warnings

for variable in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS", "LOKY_MAX_CPU_COUNT"):
    os.environ[variable] = "1"

import cv2

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = """
const {generate} = require('./media/guided.cjs');
const fs = require('fs');
const dir = 'catalog/descriptions/python/cv2/';
const tasks = [];
for (const file of fs.readdirSync(dir)) {
  for (const [key, entry] of Object.entries(JSON.parse(fs.readFileSync(dir + file)))) {
    tasks.push([key, entry.example]);
    if (!entry.playground) continue;
    let variants = [{}];
    for (const {name, options} of entry.playground.inputs) {
      if (options) variants = variants.flatMap(v => options.map(x => ({...v, [name]: x})));
    }
    for (const values of variants) {
      tasks.push([key + ' (guided)', generate(entry.playground, values)]);
    }
  }
}
process.stdout.write(JSON.stringify(tasks));
"""


def main():
    tasks = json.loads(subprocess.check_output(["node", "-e", SCRIPT], cwd=ROOT))
    names = {key for key, code in tasks if not key.endswith(" (guided)")}
    assert len(names) >= 10062
    # Check Python bindings from the wheel without instantiating native objects.
    seen = set()

    def check_exports(module, prefix=""):
        if module in seen:
            return
        seen.add(module)
        for name, obj in vars(module).items():
            if name.startswith("_") or not name.isidentifier():
                continue
            key = prefix + name
            if inspect.ismodule(obj):
                if obj.__name__.startswith("cv2.") and name not in {
                    "typing", "version", "load_config_py3", "misc", "mat_wrapper"
                }:
                    check_exports(obj, key + ".")
            elif inspect.isbuiltin(obj) or inspect.isclass(obj) or isinstance(obj, int):
                assert key in names, key

    check_exports(cv2)
    protected = {"VideoCapture", "VideoWriter", "imshow", "waitKey", "imwrite", "imread",
                 "namedWindow", "createTrackbar", "setMouseCallback", "FileStorage", "save",
                 "open", "load", "readNet", "setNumThreads", "redirectError"}
    for key, code in tasks:
        for node in ast.walk(ast.parse(code)):
            if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute):
                if node.func.attr in protected:
                    raise ValueError(f"Unexpected external operation in {key}")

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
    print(f"OpenCV {cv2.__version__}: {len(tasks)} checks, {failures} failures")
    if failures or not tasks:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
