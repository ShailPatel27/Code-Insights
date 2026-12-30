"""Run MediaPipe examples locally."""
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

import mediapipe

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = """
const {generate} = require('./media/guided.cjs');
const fs = require('fs');
const dir = 'catalog/descriptions/python/mediapipe/';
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
    assert len(names) >= 876

    def check_exports(module, prefix):
        for name in getattr(module, "__all__", ()):
            obj = getattr(module, name)
            key = prefix + name
            if inspect.ismodule(obj):
                check_exports(obj, key + ".")
            else:
                assert key in names, key

    check_exports(mediapipe.tasks, "tasks.")
    for group in ("vision", "audio", "text", "decision", "retrieval", "components"):
        check_exports(getattr(mediapipe.tasks, group), f"tasks.{group}.")

    protected = {"create_from_file", "create_from_options", "create_from_model_path",
                 "create_audio_record", "delete_all", "delete_record", "delete_with_metadata_filter"}
    for key, code in tasks:
        for node in ast.walk(ast.parse(code)):
            if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute):
                if node.func.attr in protected or "ctypes" in node.func.attr:
                    raise ValueError(f"Unexpected native, file or model call in {key}")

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
    print(f"MediaPipe {mediapipe.__version__}: {len(tasks)} checks, {failures} failures")
    if failures or not tasks:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
