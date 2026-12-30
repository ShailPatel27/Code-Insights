"""Check public itertools callables and their methods against both inventories."""
import itertools
import json
import sys
from pathlib import Path


def inventory():
    for name, obj in vars(itertools).items():
        if name.startswith("_") or not callable(obj):
            continue
        yield name
        for member in dir(obj):
            if not member.startswith("_") and callable(getattr(obj, member)):
                yield f"{name}.{member}"


if __name__ == "__main__":
    catalog = Path(__file__).resolve().parents[1] / "catalog"
    expected = set(inventory())
    for index in ("supported", "guided"):
        data = json.loads((catalog / f"{index}.json").read_text(encoding="utf-8"))
        entries = set().union(*data["python"]["itertools"].values())
        print(f"Python {sys.version.split()[0]} | {len(expected)} runtime names | {len(entries)} {index}")
        if expected - entries:
            sys.exit(f"Missing from {index}: " + ", ".join(sorted(expected - entries)))
