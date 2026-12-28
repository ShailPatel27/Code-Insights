"""Run a reviewed snippet in a fresh interpreter. This is not a sandbox."""
import json
import os
import sys
import traceback


def main():
    versions = {"python": sys.version.split()[0]}
    if len(sys.argv) > 1:
        from importlib import metadata

        try:
            versions[sys.argv[1]] = metadata.version(sys.argv[1])
        except metadata.PackageNotFoundError:
            pass
    print("CI_VERSIONS " + json.dumps(versions), file=sys.stderr, flush=True)
    path = os.path.abspath("example.py")
    sys.argv = [path]
    namespace = {"__name__": "__main__", "__file__": path, "__package__": None}
    try:
        with open(path, encoding="utf8") as source:
            program = compile(source.read(), "example.py", "exec")
        exec(program, namespace)
        plt = sys.modules.get("matplotlib.pyplot")
        if plt and plt.get_fignums():
            plt.gcf().savefig("preview.png", format="png", dpi=110)
    except Exception as error:
        traceback.print_exception(type(error), error, error.__traceback__.tb_next)
        raise SystemExit(1)


if __name__ == "__main__":
    main()
