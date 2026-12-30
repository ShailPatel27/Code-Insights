"""Compare collections coverage with the current Python runtime."""
import collections
import collections.abc
import json
import sys
from pathlib import Path


def methods(owner, cls):
    for name in dir(cls):
        if not name.startswith("_") and callable(getattr(cls, name)):
            yield f"{owner}.{name}"


def inventory():
    for module, prefix in [(collections, ""), (collections.abc, "abc.")]:
        for name in module.__all__:
            obj = getattr(module, name)
            yield prefix + name
            if isinstance(obj, type):
                yield from methods(prefix + name, obj)
    record = collections.namedtuple("Record", "field")
    yield from methods("namedtuple", record)
    for name in ("_make", "_asdict", "_replace"):
        if callable(getattr(record, name, None)):
            yield "namedtuple." + name


if __name__ == "__main__":
    catalog = Path(__file__).resolve().parents[1] / "catalog" / "supported.json"
    groups = json.loads(catalog.read_text(encoding="utf-8"))["python"]["collections"]
    supported = set().union(*groups.values())
    expected = set(inventory())
    print(f"Python {sys.version.split()[0]} | {len(expected)} runtime names | {len(supported)} references")
    if expected - supported:
        sys.exit("Missing references: " + ", ".join(sorted(expected - supported)))
