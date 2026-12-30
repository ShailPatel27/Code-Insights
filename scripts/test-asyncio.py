"""Check the asyncio catalog on the current Python version, including guided defaults."""
import contextlib
import warnings
import io
import json
from pathlib import Path
import asyncio
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = """
const {generate} = require('./media/guided.cjs');
const fs = require('fs');
const dir = 'catalog/descriptions/python/asyncio/';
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
    warnings.filterwarnings("ignore", category=DeprecationWarning)
    for name in asyncio.__all__:
        if name.startswith("_"):
            continue
        assert name in entries, name
        obj = getattr(asyncio, name)
        if isinstance(obj, type) and not issubclass(obj, BaseException):
            for member in dir(obj):
                if not member.startswith("_"):
                    assert name + "." + member in entries, (name, member)
    checks = 0
    failures = 0
    for key, entry in entries.items():
        for mode in ("example", "guided"):
            if mode not in entry:
                continue
            try:
                with contextlib.redirect_stdout(io.StringIO()) as result:
                    exec(compile(entry[mode], key, "exec"), {"__name__": "__main__"})
            except Exception as error:
                failures += 1
                print(key, mode, type(error).__name__, str(error)[:120], flush=True)
                continue
            actual = result.getvalue().strip()
            assert actual, (key, mode)
            if "output" in entry:
                assert actual == entry["output"], (key, mode, actual, entry["output"])
            checks += 1
    print(f"Python {sys.version.split()[0]} | {len(entries)} references, {checks} examples passed, {failures} failures")
    if failures:
        sys.exit(1)


if __name__ == "__main__":
    main()
