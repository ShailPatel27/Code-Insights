"""Check json module references and parameter coverage on the running Python."""
import inspect
import json
import sys
from pathlib import Path


def inventory():
    for name, obj in vars(json).items():
        if name.startswith("_") or not callable(obj):
            continue
        yield name, obj
        if isinstance(obj, type):
            for method in dir(obj):
                fn = getattr(obj, method)
                if not method.startswith("_") and callable(fn):
                    yield f"{name}.{method}", fn


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1] / "catalog"
    entries = {}
    for path in (root / "descriptions/python/json").glob("*.json"):
        entries.update(json.loads(path.read_text(encoding="utf-8")))
    expected = dict(inventory())
    errors = []
    for index in ("supported", "guided"):
        data = json.loads((root / f"{index}.json").read_text(encoding="utf-8"))
        names = set().union(*data["python"]["json"].values())
        for key in expected.keys() - names:
            errors.append(f"{key} missing from {index}")
    for key, fn in expected.items():
        try:
            params = inspect.signature(fn).parameters
        except (TypeError, ValueError):
            # Some inherited C exception methods have no inspectable signature.
            continue
        for name, param in params.items():
            if name == "object" and param.kind == inspect.Parameter.POSITIONAL_ONLY:
                # Some CPython versions give both inherited methods a generic argument name.
                name = {"JSONDecodeError.add_note": "note", "JSONDecodeError.with_traceback": "tb"}.get(key, name)
            if name != "self" and not name.startswith("_") and name not in entries[key]["parameters"]:
                errors.append(f"{key} missing parameter {name}")
    print(f"Python {sys.version.split()[0]} | {len(expected)} runtime names | {len(entries)} references")
    if errors:
        sys.exit("\n".join(errors))
