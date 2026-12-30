"""Inventory the public Python namespaces of Keras and TensorFlow on the current build."""
import collections
import inspect
import json
import keyword
import os
from pathlib import Path
import sys
import types
import warnings

os.environ["KERAS_BACKEND"] = "tensorflow"
os.environ["CUDA_VISIBLE_DEVICES"] = "-1"
import tensorflow as tf
import keras


def exports():
    objects = {}
    aliases = {}
    classes = {}
    bases = {}

    def visit(module, prefix, parents):
        for name in sorted(dir(module)):
            if name.startswith("_") or not name.isidentifier() or keyword.iskeyword(name):
                continue
            key = prefix + "." + name
            if key in {"keras.src", "keras.api", "tensorflow.compat.v2", "tensorflow.compat.v1.compat",
                       "tensorflow.compat.v1.keras", "tensorflow.compat.v1.layers", "tensorflow.compat.v1.flags", "tensorflow.keras", "tensorflow.python"}:
                continue
            obj = getattr(module, name)
            if isinstance(obj, types.ModuleType):
                if getattr(obj, "__name__", "").startswith(("keras.", "tensorflow._api.")) and id(obj) not in parents:
                    visit(obj, key, parents | {id(obj)})
            elif callable(obj) or isinstance(obj, (int, float, str, tf.dtypes.DType)):
                objects[key] = obj

    for root, prefix in [(keras, "keras"), (tf, "tensorflow"), (tf.keras, "tensorflow.keras")]:
        visit(root, prefix, {id(root)})
    for key in sorted(objects, key=lambda s: (s.startswith("tensorflow.compat."), s.count("."), s)):
        obj = objects[key]
        if key.startswith("tensorflow.keras.") or key.startswith("tensorflow.compat.v1."):
            target = key.replace("tensorflow.keras.", "keras.").replace("tensorflow.compat.v1.", "tensorflow.")
            if target in objects and objects[target] is obj:
                aliases[key] = target
                continue
        if inspect.isclass(obj):
            classes.setdefault(obj, key)
    for key in list(objects):
        if key in aliases:
            del objects[key]
            continue
        cls = objects[key]
        if not inspect.isclass(cls):
            continue
        if classes[cls] != key:
            bases[key] = [classes[cls]]
            continue
        parents = [c for c in cls.__mro__[1:] if c in classes]
        bases[key] = [classes[c] for c in parents]
        for name in dir(cls):
            if name.startswith("_") or not name.isidentifier() or keyword.iskeyword(name):
                continue
            raw = inspect.getattr_static(cls, name, None)
            if raw is None or any(raw is inspect.getattr_static(c, name, None) for c in parents):
                continue
            if isinstance(raw, (staticmethod, classmethod)):
                raw = raw.__func__
            if callable(raw) or inspect.isdatadescriptor(raw) or isinstance(raw, (str, int, float)):
                objects[key + "." + name] = raw
    for name, instance in [("Tensor", tf.constant(1)), ("Variable", tf.Variable(1))]:
        for attr in ("numpy", "device", "shape", "dtype"):
            key = "tensorflow." + name + "." + attr
            if key not in objects and hasattr(instance, attr):
                objects[key] = inspect.getattr_static(type(instance), attr)
    for key, parents in bases.items():
        for parent in list(parents):
            for ancestor in bases.get(parent, []):
                if ancestor not in parents:
                    parents.append(ancestor)
    return objects, aliases, bases

if __name__ == "__main__":
    warnings.simplefilter("ignore")
    tf.get_logger().setLevel("ERROR")
    objects, aliases, bases = exports()
    path = Path(__file__).resolve().parents[1] / "catalog/supported.json"
    catalog = json.loads(path.read_text(encoding="utf8"))["python"]
    entries = {lib + "." + key for lib in ("tensorflow", "keras")
               for group in catalog[lib].values() for key in group}
    missing = (set(objects) | set(aliases.values())) - entries
    print(f"Keras {keras.__version__}, TensorFlow {tf.__version__}: {len(objects)} entries, "
          f"{len(aliases)} aliases, {len(missing)} missing")
    if missing:
        sys.exit(str(sorted(missing)[:20]))
