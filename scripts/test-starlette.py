"""Run Starlette examples locally."""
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
from importlib.metadata import version

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = """
const {generate} = require('./media/guided.cjs');
const fs = require('fs');

const tasks = [];
for (const library of ['starlette']) {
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
    assert len(names) >= 622
    import starlette.status
    for name in dir(starlette.status):
        if name.startswith(("HTTP_", "WS_")):
            assert "starlette.status." + name in names, name
    for name in ("applications", "authentication", "background", "concurrency", "config",
                 "convertors", "datastructures", "endpoints", "exceptions", "formparsers",
                 "requests", "responses", "routing", "schemas", "staticfiles", "templating",
                 "testclient", "websockets"):
        module = __import__("starlette." + name, fromlist=["*"])
        for key, value in vars(module).items():
            if key.startswith("_") or getattr(value, "__module__", None) != module.__name__:
                continue
            if callable(value):
                assert module.__name__ + "." + key in names, key
    protected = {"open", "mount", "Config", "StaticFiles", "FileResponse", "bind", "listen"}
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
        except Exception as error:
            failures += 1
            print(key, type(error).__name__, str(error)[:150], flush=True)
    print(f"Starlette {version('starlette')}: {len(tasks)} checks, {failures} failures")
    if failures or not tasks:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
