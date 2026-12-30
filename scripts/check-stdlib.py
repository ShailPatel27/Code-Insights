"""Check pathlib, re and statistics coverage on the running CPython version."""
import inspect
import json
import pathlib
import re
import statistics
import sys
from pathlib import Path


def inventory(module):
    names = {name: getattr(module, name) for name in module.__all__}
    if module is pathlib:
        classes = [pathlib.Path, pathlib.PurePath]
        if sys.version_info >= (3, 14):
            from pathlib.types import PathInfo
            names["types.PathInfo"] = PathInfo
            classes.append(PathInfo)
    elif module is re:
        classes = [re.Pattern, re.Match, re.Scanner]
        names.update(DEBUG=re.DEBUG, Scanner=re.Scanner)
        names.update(re.RegexFlag.__members__)
        for name in ("msg", "pattern", "pos", "lineno", "colno"):
            names["PatternError." + name] = None
    else:
        classes = [statistics.NormalDist]
        names["LinearRegression"] = statistics.LinearRegression
        names.update({"LinearRegression." + field: None for field in statistics.LinearRegression._fields})
    for cls in classes:
        prefix = "types.PathInfo" if cls.__name__ == "PathInfo" else cls.__name__
        for name in dir(cls):
            if not name.startswith("_"):
                names[prefix + "." + name] = getattr(cls, name)
    return names


def check(module):
    lib = module.__name__
    root = Path(__file__).resolve().parents[1] / "catalog"
    entries = {}
    for path in (root / "descriptions/python" / lib).glob("*.json"):
        entries.update(json.loads(path.read_text(encoding="utf8")))
    errors = []
    expected = inventory(module)
    for index in ("supported", "guided"):
        data = json.loads((root / f"{index}.json").read_text(encoding="utf8"))
        actual = set().union(*data["python"][lib].values())
        for name in (set(expected) | set(entries)) - actual:
            errors.append(f"{lib}.{name} missing from {index}")
    for name, obj in expected.items():
        if name not in entries or not callable(obj) or inspect.isclass(obj):
            continue
        try:
            params = inspect.signature(obj).parameters
        except (ValueError, TypeError):
            continue
        for param, spec in params.items():
            if param.startswith("_"):
                continue
            if spec.kind == inspect.Parameter.VAR_POSITIONAL and name.endswith(".joinpath"):
                param = "pathsegments"  # Named *args in Python 3.11.
            if param not in {"self", "cls"} and param not in entries[name]["parameters"]:
                errors.append(f"{lib}.{name} missing parameter {param}")
    print(f"{lib}: {len(expected)} required, {len(entries)} references")
    return errors


if __name__ == "__main__":
    errors = [msg for module in (pathlib, re, statistics) for msg in check(module)]
    if errors:
        sys.exit("\n".join(errors))
