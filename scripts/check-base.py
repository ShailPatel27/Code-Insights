"""Check the base Python inventory against the running interpreter."""
import builtins
import io
import json
import sys
import types
from pathlib import Path


def methods(cls, owner):
    for name in dir(cls):
        if name.startswith("_") or not callable(getattr(cls, name, None)):
            continue
        # Share inherited exception methods across the exception hierarchy.
        if issubclass(cls, BaseException) and name in dir(BaseException):
            yield f"BaseException.{name}"
        else:
            yield f"{owner}.{name}"


def expected_names():
    for name, obj in vars(builtins).items():
        if name.startswith("_") and name not in {"__import__", "__lazy_import__", "__build_class__"}:
            continue
        if callable(obj):
            yield name
        if isinstance(obj, type):
            yield from methods(obj, name)
    for cls, owner in (
        (types.GeneratorType, "generator"),
        (types.AsyncGeneratorType, "agen"),
        (types.CoroutineType, "coroutine"),
        (type({}.keys()), "dict_keys"),
        (type({}.items()), "dict_items"),
    ):
        yield from methods(cls, owner)
    for cls in (io.FileIO, io.TextIOWrapper, io.BufferedRandom, io.BufferedReader, io.BufferedWriter):
        yield from methods(cls, "file")


if __name__ == "__main__":
    catalog = Path(__file__).resolve().parents[1] / "catalog" / "supported.json"
    groups = json.loads(catalog.read_text(encoding="utf-8"))["python"]["base_python"]
    supported = set().union(*groups.values())
    expected = set(expected_names())
    missing = expected - supported
    print(f"Python {sys.version.split()[0]} | {len(expected)} runtime names | {len(supported)} references")
    if missing:
        sys.exit("Missing references: " + ", ".join(sorted(missing)))
