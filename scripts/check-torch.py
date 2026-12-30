"""Audit the torch namespace against PyTorch's official Sphinx inventory and installed exports."""
import json
import keyword
from pathlib import Path
import sys
import warnings
import zlib

import torch


def documented(path):
    header, project, version, _, blob = path.read_bytes().split(b"\n", 4)
    if not header.endswith(b"version 2") or project != b"# Project: PyTorch":
        raise ValueError("Expected a PyTorch Sphinx v2 inventory")
    print(version.decode(), "| Runtime", torch.__version__)
    for line in zlib.decompress(blob).decode().splitlines():
        name, role, *_ = line.split()
        if name.startswith("torch.") and role in {
            "py:function", "py:class", "py:method", "py:classmethod", "py:staticmethod",
            "py:exception", "py:attribute", "py:property", "py:data",
        }:
            yield name.removeprefix("torch.")


def extras():
    for prefix, obj in [
        ("", torch), ("Tensor.", torch.Tensor), ("nn.", torch.nn),
        ("nn.functional.", torch.nn.functional), ("optim.", torch.optim),
        ("optim.lr_scheduler.", torch.optim.lr_scheduler), ("linalg.", torch.linalg),
        ("fft.", torch.fft), ("special.", torch.special), ("utils.data.", torch.utils.data),
        ("distributions.", torch.distributions), ("autograd.", torch.autograd),
        ("jit.", torch.jit), ("func.", torch.func), ("nn.init.", torch.nn.init),
    ]:
        for name in dir(obj):
            if name.startswith("_") or not name.isidentifier() or keyword.iskeyword(name):
                continue
            value = getattr(obj, name, None)
            if prefix == "Tensor." or isinstance(value, (torch.dtype, torch.layout, torch.memory_format)):
                yield prefix + name
            elif callable(value) and (getattr(value, "__module__", "") or "").startswith("torch"):
                yield prefix + name
    yield from ("pi", "e", "nan", "inf", "newaxis")


if __name__ == "__main__":
    warnings.simplefilter("ignore", DeprecationWarning)
    root = Path(__file__).resolve().parents[1]
    data = json.loads((root / "catalog/supported.json").read_text(encoding="utf8"))
    supported = set().union(*data["python"]["torch"].values())
    docs = set(documented(Path(sys.argv[1])))
    public = set(extras())
    print(f"{len(docs)} documented names | {len(public - docs)} extra runtime names | {len(supported)} total")
    if missing := (docs | public) - supported:
        sys.exit("Missing: " + ", ".join(sorted(missing)))
