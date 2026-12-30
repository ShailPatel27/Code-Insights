"""Check the NumPy catalog against a Sphinx inventory and installed exports."""
import importlib
import json
from pathlib import Path
import sys
import warnings
import zlib

import numpy as np

ROOT = Path(__file__).resolve().parents[1]


def resolve(name):
    obj = np
    for i, part in enumerate(name.split(".")):
        try:
            obj = getattr(obj, part)
        except AttributeError:
            obj = importlib.import_module("numpy." + ".".join(name.split(".")[:i+1]))
    return obj


def documented(path):
    header, project, version, _, blob = path.read_bytes().split(b"\n", 4)
    if not header.endswith(b"version 2") or project != b"# Project: NumPy":
        raise ValueError("Expected a NumPy Sphinx v2 inventory")
    print(version.decode(), "| Runtime", np.__version__)
    for line in zlib.decompress(blob).decode().splitlines():
        key, role, *_ = line.split()
        # numpy.class is a documentation placeholder for user-defined classes.
        if not key.startswith("numpy.") or key.startswith("numpy.class."):
            continue
        name = key.removeprefix("numpy.")
        if role in {"py:function", "py:method", "py:class", "py:exception",
                    "py:classmethod", "py:staticmethod"}:
            yield name
        elif role == "py:data" and callable(resolve(name)):
            yield name


def exports():
    modules = [
        "", "linalg", "fft", "ma", "random", "strings", "char", "rec",
        "polynomial", "polynomial.polynomial", "polynomial.hermite_e",
        "polynomial.hermite", "polynomial.laguerre", "polynomial.legendre",
        "polynomial.chebyshev", "lib.recfunctions", "lib.stride_tricks",
        "testing", "dtypes", "exceptions", "lib.array_utils", "lib.format", "ctypeslib",
    ]
    for name in modules:
        obj = resolve(name) if name else np
        for attr in getattr(obj, "__all__", dir(obj)):
            if (hasattr(obj, "__all__") or not attr.startswith("_")) and callable(getattr(obj, attr)):
                yield f"{name}.{attr}" if name else attr
    for name in ["ndarray", "random.Generator", "random.RandomState", "ufunc", "dtype", "ma.MaskedArray"]:
        obj = resolve(name)
        for attr in dir(obj):
            if not attr.startswith("_") and callable(getattr(obj, attr)):
                yield f"{name}.{attr}"


if __name__ == "__main__":
    warnings.simplefilter("ignore", DeprecationWarning)
    catalog = json.loads((ROOT / "catalog/supported.json").read_text(encoding="utf8"))
    supported = set().union(*catalog["python"]["numpy"].values())
    docs = set(documented(Path(sys.argv[1])))
    public = set(exports())
    expected = docs | public | {"e", "pi", "inf", "nan", "newaxis", "euler_gamma"}
    print(f"{len(docs)} documented callables | {len(public - docs)} additional exports | {len(supported)} references")
    if missing := expected - supported:
        sys.exit("Missing: " + ", ".join(sorted(missing)))
    for name in sorted(supported):
        resolve(name)
