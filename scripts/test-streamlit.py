"""Run Streamlit examples locally."""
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
for (const library of ['streamlit']) {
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
    assert len(names) >= 566
    import inspect
    import linecache
    import streamlit
    from streamlit.testing.v1 import AppTest
    for name, value in vars(streamlit).items():
        if not name.startswith("_") and not inspect.ismodule(value):
            assert "streamlit." + name in names, name
    for prefix, cls in [("testing.v1.AppTest", AppTest), ("sidebar", type(streamlit.sidebar)),
                        ("bottom", type(streamlit.sidebar)), ("column_config", streamlit.column_config)]:
        for name in dir(cls):
            if not name.startswith("_") and name != "dg" and callable(getattr(cls, name)):
                assert f"streamlit.{prefix}.{name}" in names, name
    protected = {"open", "login", "logout", "connection", "from_file", "listen", "bind"}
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
                # AppTest.from_function reads the original script through inspect.
                linecache.cache[key] = (len(code), None, code.splitlines(True), key)
                exec(compile(code, key, "exec"), {"__name__": "__main__"})
            if not output.getvalue().strip():
                raise ValueError("No output")
            result = output.getvalue().strip()
            if ".click().run()" in code and result != "True":
                raise ValueError(f"Button did not fire: {result}")
            if ('.select("Blue")' in code or '.set_value("Blue")' in code) and "Blue" not in result:
                raise ValueError(f"Selection did not change: {result}")
        except Exception as error:
            failures += 1
            print(key, type(error).__name__, str(error)[:150], flush=True)
    print(f"Streamlit {version('streamlit')}: {len(tasks)} checks, {failures} failures")
    if failures or not tasks:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
