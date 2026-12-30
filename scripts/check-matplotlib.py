"""Audit the offline catalog against a Matplotlib Sphinx objects.inv file."""
import inspect
import json
from pathlib import Path
import sys
import zlib

import matplotlib.pyplot as plt


def documented(path):
    header, project, _, _, compressed = path.read_bytes().split(b"\n", 4)
    if not header.endswith(b"version 2") or b"matplotlib" not in project.lower():
        raise ValueError("Expected a Matplotlib Sphinx v2 inventory")
    for line in zlib.decompress(compressed).decode().splitlines():
        name, kind, *_ = line.split()
        if name.startswith("matplotlib.") and kind in {
            "py:function", "py:class", "py:method", "py:exception",
            "py:classmethod", "py:staticmethod",
        }:
            yield name.removeprefix("matplotlib.")


if __name__ == "__main__":
    catalog = Path(__file__).resolve().parents[1] / "catalog"
    data = json.loads((catalog / "supported.json").read_text(encoding="utf-8"))
    supported = set().union(*data["python"]["matplotlib"].values())
    expected = set(documented(Path(sys.argv[1])))
    pyplot = {
        "pyplot." + name for name, obj in vars(plt).items()
        if not name.startswith("_") and inspect.isfunction(obj)
        and getattr(obj, "__module__", "") != "typing"
    }
    print(f"{len(expected)} documented callables | {len(pyplot - expected)} extra pyplot functions | {len(supported)} references")
    missing = (expected | pyplot) - supported
    if missing:
        sys.exit("Missing references: " + ", ".join(sorted(missing)))
