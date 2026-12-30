"""Check the time catalog on the current Python version, including guided defaults."""
import contextlib
from unittest.mock import patch
import io
import json
from pathlib import Path
import time
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = """
const {generate} = require('./media/guided.cjs');
const fs = require('fs');
const dir = 'catalog/descriptions/python/time/';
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
    for owner, prefix in [(time, ""), (time.struct_time, "struct_time."),
                          (time.get_clock_info("time"), "get_clock_info.")]:
        for name in dir(owner):
            if not name.startswith("_"):
                key = prefix + name
                assert key in entries, key
                assert bool(entries[key].get("attribute")) == (not callable(getattr(owner, name))), key
    for name in ("clock_settime", "clock_settime_ns"):
        assert entries[name]["inspection"]
    checks = 0
    unavailable = 0
    for key, entry in entries.items():
        for mode in ("example", "guided"):
            if mode not in entry:
                continue
            with contextlib.redirect_stdout(io.StringIO()) as result:
                exec(compile(entry[mode], key, "exec"), {})
            actual = result.getvalue().strip()
            assert actual, (key, mode)
            if "unavailable on this platform" in actual:
                unavailable += 1
            if "output" in entry:
                assert actual == entry["output"], (key, mode, actual, entry["output"])
            checks += 1
    print(f"Python {sys.version.split()[0]} | {len(entries)} references, {checks} checks passed ({unavailable} platform fallbacks)")


if __name__ == "__main__":
    with patch.object(time, "clock_settime", create=True) as setter, \
         patch.object(time, "clock_settime_ns", create=True) as setter_ns:
        setter.__doc__ = setter_ns.__doc__ = "Inspection only"
        main()
        setter.assert_not_called()
        setter_ns.assert_not_called()
