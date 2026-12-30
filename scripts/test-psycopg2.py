"""Run psycopg2 examples locally."""
import ast
import contextlib
import sys
import io
import json
from pathlib import Path
import subprocess
import warnings


def offline(event, args):
    # Windows asyncio creates a socket pair on the loopback interface.
    if event == "socket.connect" and args[1][0] in ("127.0.0.1", "::1"):
        return
    if event in ("socket.connect", "socket.getaddrinfo"):
        raise RuntimeError("Unexpected network call")


sys.addaudithook(offline)
import psycopg2

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = """
const {generate} = require('./media/guided.cjs');
const fs = require('fs');

const tasks = [];
for (const library of ['psycopg2']) {
  const dir = 'catalog/descriptions/python/' + library + '/';
  for (const file of fs.readdirSync(dir)) {
    for (const [key, entry] of Object.entries(JSON.parse(fs.readFileSync(dir + file)))) {
      tasks.push([library + '.' + key, entry.example]);
      if (!entry.playground) continue;
      let variants = [{}];
      for (const {name, options} of entry.playground.inputs) {
        if (options) variants = variants.flatMap(v => options.map(x => ({...v, [name]: x})));
      }
      for (const values of variants) {
        tasks.push([library + '.' + key + ' (guided)', generate(entry.playground, values)]);
      }
    }
  }
}
process.stdout.write(JSON.stringify(tasks));
"""


def main():
    tasks = json.loads(subprocess.check_output(["node", "-e", SCRIPT], cwd=ROOT))
    names = {key for key, code in tasks if not key.endswith(" (guided)")}
    assert len(names) >= 1670
    import inspect
    from psycopg2 import errors, errorcodes, extensions, extras, pool, sql, tz

    def blocked(*args, **kwargs):
        raise AssertionError("Database connections are disabled")

    psycopg2._connect = blocked
    for module in (psycopg2, errors, errorcodes, extensions, extras, pool, sql, tz):
        for name, value in vars(module).items():
            if name.startswith("_") or inspect.ismodule(value) or name in ("namedtuple", "OrderedDict", "lru_cache"):
                continue
            assert module.__name__ + "." + name in names, name
    for cls in (extensions.connection, extensions.cursor, extensions.lobject):
        for name in dir(cls):
            if not name.startswith("_") and name != "async":
                assert f"psycopg2.extensions.{cls.__name__}.{name}" in names, name
    protected = {"open", "connect", "connection", "cursor", "getconn", "execute", "executemany",
                 "execute_batch", "execute_values", "copy_from", "copy_to", "copy_expert", "lobject",
                 "ThreadedConnectionPool", "SimpleConnectionPool", "AbstractConnectionPool"}
    for key, code in tasks:
        for node in ast.walk(ast.parse(code)):
            if isinstance(node, ast.Call):
                target = ast.unparse(node.func).split(".")[-1]
                if target in protected:
                    raise ValueError(f"Unexpected operation in {key}")

    failures = 0
    for key, code in tasks:
        try:
            with contextlib.redirect_stdout(io.StringIO()) as output, warnings.catch_warnings():
                warnings.simplefilter("ignore")
                exec(compile(code, key, "exec"), {"__name__": "__main__"})
            if not output.getvalue().strip():
                raise ValueError("No output")
            result = output.getvalue().strip()
            if key == "psycopg2.errors.lookup" and result != "UniqueViolation":
                raise AssertionError(result)
            if key == "psycopg2.extensions.parse_dsn" and "sample" not in result:
                raise AssertionError(result)
        except Exception as error:
            failures += 1
            print(key, type(error).__name__, str(error)[:150], flush=True)
    print(f"psycopg2 {psycopg2.__version__}: {len(tasks)} checks, {failures} failures")
    if failures or not tasks:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
