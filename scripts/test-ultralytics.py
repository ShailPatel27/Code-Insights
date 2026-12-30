"""Run Ultralytics examples locally."""
import ast
import contextlib
import sys
import io
import json
import os
from pathlib import Path
import subprocess
import warnings

for variable in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS", "LOKY_MAX_CPU_COUNT"):
    os.environ[variable] = "1"

config = Path(__file__).resolve().parents[1] / ".vscode-test" / "ultralytics-config"
config.mkdir(parents=True, exist_ok=True)
os.environ.update(YOLO_CONFIG_DIR=str(config), YOLO_OFFLINE="true", YOLO_AUTOINSTALL="false",
                  CUDA_VISIBLE_DEVICES="-1", YOLO_VERBOSE="false")


def offline(event, args):
    if event in ("socket.connect", "socket.getaddrinfo"):
        raise RuntimeError("Unexpected network call")


sys.addaudithook(offline)
import ultralytics

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = """
const {generate} = require('./media/guided.cjs');
const fs = require('fs');
const dir = 'catalog/descriptions/python/ultralytics/';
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
    assert len(names) >= 4920
    assert set(ultralytics.__all__) <= names
    protected = {"YOLO", "YOLOWorld", "YOLOE", "SAM", "FastSAM", "NAS", "RTDETR", "LLM",
                 "predict", "track", "export", "download", "save", "train", "imshow",
                 "VideoCapture", "imwrite", "load", "show", "cuda"}
    for key, code in tasks:
        for node in ast.walk(ast.parse(code)):
            if isinstance(node, ast.Call):
                target = ast.unparse(node.func).split(".")[-1]
                if target in protected:
                    raise ValueError(f"Unexpected operation in {key}")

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
    print(f"Ultralytics {ultralytics.__version__}: {len(tasks)} checks, {failures} failures")
    if failures or not tasks:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
