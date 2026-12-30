"""Run only PyTorch examples and guided defaults, with CPU tensors and a temporary cwd."""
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
import torch

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = """
const {generate} = require('./media/guided.cjs');
const fs = require('fs');
const dir = 'catalog/descriptions/python/torch/';
const tasks = [];
for (const file of fs.readdirSync(dir)) {
  for (const [key, entry] of Object.entries(JSON.parse(fs.readFileSync(dir + file)))) {
    tasks.push([key, entry.example, !!entry.inspection]);
    if (entry.playground) tasks.push([key + ' (guided)', generate(entry.playground), false]);
  }
}
process.stdout.write(JSON.stringify(tasks));
"""


def main():
    tasks = json.loads(subprocess.check_output(["node", "-e", SCRIPT], cwd=ROOT))
    torch.set_num_threads(1)
    warnings.simplefilter("ignore", FutureWarning)
    warnings.simplefilter("ignore", DeprecationWarning)
    failures = passed = guided = inspected = no_docs = 0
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
                if inspection and "https://docs.pytorch.org/docs/2.16/" in actual:
                    no_docs += 1
                inspected += inspection
                guided += key.endswith(" (guided)")
                passed += 1
            except Exception as error:
                failures += 1
                print(key, type(error).__name__, str(error)[:150], flush=True)
    print(f"PyTorch {torch.__version__} | {passed} passed ({guided} guided, {inspected} inspections, "
          f"{no_docs} reference links), {len(unavailable)} unavailable, {failures} failed")
    if failures or not passed:
        sys.exit(1)


if __name__ == "__main__":
    main()
