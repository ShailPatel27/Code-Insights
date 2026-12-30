"""Check the random catalog on the current Python version, including guided defaults."""
import contextlib
import inspect
import io
import json
from pathlib import Path
import random
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = """
const {generate} = require('./media/guided.cjs');
const fs = require('fs');
const dir = 'catalog/descriptions/python/random/';
const entries = {};
for (const file of fs.readdirSync(dir)) {
  Object.assign(entries, JSON.parse(fs.readFileSync(dir + file)));
}
for (const entry of Object.values(entries)) {
  if (entry.playground) entry.guided = generate(entry.playground);
}
process.stdout.write(JSON.stringify(entries));
"""


def main():
    entries = json.loads(subprocess.check_output(["node", "-e", SCRIPT], cwd=ROOT))
    for owner in (random, random.Random, random.SystemRandom):
        prefix = "" if owner is random else owner.__name__ + "."
        for name in dir(owner):
            if name.startswith("_"):
                continue
            key = prefix + name
            assert key in entries, key
            obj = getattr(owner, name)
            if callable(obj):
                params = set(inspect.signature(obj).parameters) - {"self"}
                assert params == entries[key]["parameters"].keys(), (key, params)
            else:
                assert entries[key]["attribute"], key
    checks = 0
    for key, entry in entries.items():
        for mode in ("example", "guided"):
            if mode not in entry:
                continue
            with contextlib.redirect_stdout(io.StringIO()) as result:
                exec(compile(entry[mode], key, "exec"), {})
            actual = result.getvalue().strip()
            assert actual, (key, mode)
            if "output" in entry:
                assert actual == entry["output"], (key, mode, actual, entry["output"])
            checks += 1
    print(f"Python {sys.version.split()[0]} | {len(entries)} references, {checks} examples passed")


if __name__ == "__main__":
    main()
