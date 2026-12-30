"""Run Django examples locally."""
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
for (const library of ['django']) {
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
    assert len(names) >= 32000
    from django import forms
    from django.db import models
    from django import http, urls
    for module in (forms, models, http, urls):
        for name in getattr(module, "__all__", ()):
            if isinstance(getattr(module, name), type):
                assert module.__name__ + "." + name in names, name
    from django.db.backends.base.base import BaseDatabaseWrapper
    from unittest.mock import patch

    def offline_database(self):
        if self.vendor != "sqlite" or self.settings_dict["NAME"] != ":memory:":
            raise AssertionError("Only in-memory SQLite is allowed")
        return original(self)

    original = BaseDatabaseWrapper.connect
    patch.object(BaseDatabaseWrapper, "connect", offline_database).start()
    bundled = "--bundled" in sys.argv
    tasks = [(key, code) for key, code in tasks if ("INSTALLED_APPS=[" in code) == bundled]
    # Let the first snippet configure this interpreter exactly as in the playground.
    protected = {"open", "send_mail", "execute_from_command_line", "call_command", "unlink", "rmtree"}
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
            if key == "django.utils.text.slugify" and result != "hello-django":
                raise ValueError(result)
            if key == "django.db.models.QuerySet.count" and result != "1":
                raise ValueError(result)
        except Exception as error:
            failures += 1
            print(key, type(error).__name__, str(error)[:150], flush=True)
    print(f"Django {version('django')}: {len(tasks)} checks, {failures} failures")
    if failures or not tasks:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
    if "--bundled" not in sys.argv:
        subprocess.run([sys.executable, __file__, "--bundled"], check=True)
