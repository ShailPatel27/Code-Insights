"""Compare the math reference and guided indexes with the running interpreter."""
import inspect
import json
import math
import sys
from pathlib import Path


def inventory(module, prefix=""):
    for name, obj in vars(module).items():
        if name.startswith("_"):
            continue
        if inspect.ismodule(obj) and name == "integer":
            yield from inventory(obj, "integer.")
        elif callable(obj) or isinstance(obj, (int, float)):
            yield prefix + name, obj


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1] / "catalog"
    expected = dict(inventory(math))
    entries = {}
    for path in (root / "descriptions/python/math").glob("*.json"):
        entries.update(json.loads(path.read_text(encoding="utf-8")))
    errors = []
    for index in ("supported", "guided"):
        data = json.loads((root / f"{index}.json").read_text(encoding="utf-8"))
        names = set().union(*data["python"]["math"].values())
        for name in expected.keys() - names:
            errors.append(f"{name} missing from {index}")
    for name, obj in expected.items():
        if not callable(obj):
            continue
        try:
            params = inspect.signature(obj).parameters
        except ValueError:
            # Some CPython builtins have no introspectable signature.
            continue
        for param in params:
            if param not in entries[name]["parameters"]:
                errors.append(f"{name} missing parameter {param}")
    print(f"Python {sys.version.split()[0]} | {len(expected)} runtime names | {len(entries)} references")
    if errors:
        sys.exit("\n".join(errors))
