"""Validate only os snippets, including every Guided selection, before executing any."""
import ast
import contextlib
import io
import json
import os
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = """
const {generate} = require('./media/guided.cjs');
const fs = require('fs');
const dir = 'catalog/descriptions/python/os/';
const jobs = {};
for (const file of fs.readdirSync(dir)) {
  for (const [key, entry] of Object.entries(JSON.parse(fs.readFileSync(dir + file)))) {
    const codes = new Set([entry.example]);
    const guide = entry.playground;
    if (guide) {
      function visit(i, values) {
        if (i === guide.inputs.length) {
          codes.add(generate(guide, values));
          return;
        }
        const field = guide.inputs[i];
        if (field.type !== "select") throw Error(key + ": review unbounded input");
        for (const value of field.options) visit(i+1, {...values, [field.name]: value});
      }
      visit(0, {});
    }
    jobs[key] = [...codes];
  }
}
process.stdout.write(JSON.stringify(jobs));
"""

# Only string operations, numeric conversions and synthetic result constructors.
ALLOWED = set("""
print repr type inspect.getdoc record.index record.count
os.stat_result os.terminal_size os.statvfs_result os.times_result os.sched_param os.uname_result
os.makedev os.major os.minor os.fsencode os.fsdecode os.fspath os.strerror os.get_exec_path
os.WTERMSIG os.WIFSIGNALED os.WCOREDUMP os.WIFEXITED os.WIFCONTINUED os.WIFSTOPPED
os.WEXITSTATUS os.waitstatus_to_exitcode os.WSTOPSIG
os.path.basename os.path.isreserved os.path.isabs os.path.normcase os.path.samestat
os.path.commonprefix os.path.join os.path.splitdrive os.path.commonpath os.path.split
os.path.splitext os.path.normpath os.path.splitroot os.path.dirname
""".split())
NODES = (ast.Module, ast.Import, ast.alias, ast.Try, ast.ExceptHandler, ast.Expr, ast.Assign,
         ast.Call, ast.Attribute, ast.Name, ast.Load, ast.Store, ast.Constant, ast.Tuple,
         ast.List, ast.Dict, ast.Subscript, ast.BinOp, ast.LShift, ast.BitOr, ast.Add, ast.BoolOp, ast.Or)


def check(code):
    tree = ast.parse(code)
    parents = {child: parent for parent in ast.walk(tree) for child in ast.iter_child_nodes(parent)}
    for node in ast.walk(tree):
        if not isinstance(node, NODES):
            raise ValueError(type(node).__name__)
        if isinstance(node, ast.alias) and (node.asname or node.name not in {"os", "inspect"}):
            raise ValueError("Unexpected import")
        if isinstance(node, ast.Assign) and any(ast.unparse(t) not in {"record", "a"} for t in node.targets):
            raise ValueError("Unexpected assignment")
        if isinstance(node, ast.Attribute):
            if node.attr in {"environ", "environb", "defpath"}:
                parent = parents[node]
                if isinstance(parent, ast.Attribute) and parent.attr in {
                    "clear", "copy", "get", "items", "keys", "pop", "popitem", "setdefault", "update", "values"
                }:
                    outer = parents[parent]
                    if isinstance(outer, ast.Call) and ast.unparse(outer.func) == "inspect.getdoc":
                        continue
                if not isinstance(parent, ast.Call) or ast.unparse(parent.func) != "type":
                    raise ValueError("Environment values must stay private")
            if node.attr.startswith("_") and node.attr not in {"_exit", "__fspath__", "__name__"}:
                raise ValueError(node.attr)
        if isinstance(node, ast.Call):
            func = ast.unparse(node.func)
            if func == "os.get_exec_path" and (len(node.args) != 1 or not isinstance(node.args[0], ast.Dict)):
                raise ValueError("Only use a synthetic PATH")
            if isinstance(node.func, ast.Attribute) and node.func.attr == "encode" and isinstance(node.func.value, ast.Constant):
                continue
            if func not in ALLOWED:
                raise ValueError(func)
    return tree


def main():
    jobs = json.loads(subprocess.check_output(["node", "-e", SCRIPT], cwd=ROOT))
    for module, prefix in [(os, ""), (os.path, "path.")]:
        missing = {prefix + n for n in module.__all__ if n != "path"} - jobs.keys()
        if missing:
            raise ValueError(sorted(missing))
    for prohibited in ["os.remove('demo')", "os.system('demo')", "os._exit(1)",
                       "print(os.environ)", "os.environ['KEY'] = 'demo'", "os.get_exec_path()",
                       "os.environ.clear()", "print(os.environ.items())", "print(os.environ.copy)"]:
        try:
            check(prohibited)
        except ValueError:
            continue
        raise ValueError("Unsafe snippet accepted")
    checked = [(key, check(code)) for key, variants in jobs.items() for code in variants]
    unavailable = 0
    for key, tree in checked:
        with contextlib.redirect_stdout(io.StringIO()) as output:
            exec(compile(tree, key, "exec"), {})
        if not output.getvalue().strip():
            raise ValueError(key)
        unavailable += output.getvalue().startswith("Unavailable on this platform:")
    print(f"Python {sys.version.split()[0]} | {len(jobs)} entries, {len(checked)} variants, "
          f"{unavailable} platform fallbacks")


if __name__ == "__main__":
    main()
