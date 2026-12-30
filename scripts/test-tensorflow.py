"""Run only Keras and TensorFlow examples and guided defaults, with CPU tensors and a temporary cwd."""
import contextlib
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import warnings

os.environ["CUDA_VISIBLE_DEVICES"] = "-1"
os.environ["KERAS_BACKEND"] = "tensorflow"
os.environ["TF_NUM_INTRAOP_THREADS"] = "1"
os.environ["TF_NUM_INTEROP_THREADS"] = "1"
import tensorflow as tf
import keras

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = """
const {generate} = require('./media/guided.cjs');
const fs = require('fs');
const tasks = [];
for (const lib of ['keras', 'tensorflow']) {
const dir = 'catalog/descriptions/python/' + lib + '/';
for (const file of fs.readdirSync(dir)) {
  for (const [key, entry] of Object.entries(JSON.parse(fs.readFileSync(dir + file)))) {
    tasks.push([lib + '.' + key, entry.example, !!entry.inspection]);
    if (entry.playground) tasks.push([lib + '.' + key + ' (guided)', generate(entry.playground), false]);
  }
}
}
process.stdout.write(JSON.stringify(tasks));
"""


def main():
    tasks = json.loads(subprocess.check_output(["node", "-e", SCRIPT], cwd=ROOT))
    tf.get_logger().setLevel("ERROR")
    warnings.simplefilter("ignore", FutureWarning)
    warnings.simplefilter("ignore", DeprecationWarning)
    failures = passed = guided = inspected = 0
    unavailable = []
    with tempfile.TemporaryDirectory() as tmp, contextlib.chdir(tmp):
        for key, code, inspection in tasks:
            if len(sys.argv) > 1 and not key.startswith(tuple(sys.argv[1:])):
                continue
            try:
                with contextlib.redirect_stdout(io.StringIO()) as output:
                    exec(compile(code, key, "exec"), {"__name__": "__main__"})
                actual = output.getvalue().strip()
                if inspection and "Unavailable in this build:" in actual:
                    unavailable.append(key)
                    continue
                if not actual:
                    raise ValueError("No output")
                inspected += inspection
                guided += key.endswith(" (guided)")
                passed += 1
            except Exception as error:
                failures += 1
                print(key, type(error).__name__, str(error)[:150], flush=True)
    print(f"Keras {keras.__version__}, TensorFlow {tf.__version__} | {passed} passed ({guided} guided, {inspected} inspections), "
          f"unavailable ({unavailable[:4]}), {len(unavailable)} unavailable, {failures} failed")
    if failures or unavailable or not passed:
        sys.exit(1)


if __name__ == "__main__":
    main()
