"""Check pandas references against the official Sphinx inventory and installed API."""
import importlib
import json
from pathlib import Path
import sys
import warnings
import zlib

import pandas as pd


def resolve(name):
    obj = pd
    for i, part in enumerate(name.split(".")):
        try:
            obj = getattr(obj, part)
        except AttributeError:
            obj = importlib.import_module("pandas." + ".".join(name.split(".")[:i+1]))
    return obj


def inventory(path):
    header, project, version, _, blob = path.read_bytes().split(b"\n", 4)
    if not header.endswith(b"version 2") or project != b"# Project: pandas":
        raise ValueError("Expected a pandas Sphinx v2 inventory")
    print(version.decode(), "| Runtime", pd.__version__)
    for line in zlib.decompress(blob).decode().splitlines():
        name, role, *_ = line.split()
        if name.startswith("pandas.") and role in {
            "py:function", "py:class", "py:method", "py:classmethod", "py:staticmethod",
            "py:exception", "py:attribute", "py:property", "py:data",
        }:
            yield name.removeprefix("pandas.")


def exports():
    for name in [
        "", "Series", "DataFrame", "Index", "Series.str", "Series.dt", "Series.cat",
        "api.typing.DataFrameGroupBy", "api.typing.SeriesGroupBy", "api.types",
        "api.typing.Rolling", "api.typing.Resampler", "Timestamp", "Timedelta",
        "Period", "io.formats.style.Styler",
    ]:
        obj = resolve(name) if name else pd
        for key in dir(obj):
            if not key.startswith("_") and callable(getattr(obj, key, None)):
                yield f"{name}.{key}" if name else key


if __name__ == "__main__":
    warnings.simplefilter("ignore", DeprecationWarning)
    root = Path(__file__).resolve().parents[1]
    data = json.loads((root / "catalog/supported.json").read_text(encoding="utf8"))
    supported = set().union(*data["python"]["pandas"].values())
    docs = set(inventory(Path(sys.argv[1])))
    public = set(exports())
    print(f"{len(docs)} documented references | {len(public - docs)} extra callables | {len(supported)} total")
    if missing := (docs | public) - supported:
        sys.exit("Missing: " + ", ".join(sorted(missing)))
    for name in sorted(supported):
        resolve(name)
