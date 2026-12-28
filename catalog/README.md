# Maintaining the function catalog

`supported.json` is the generated developer inventory. The hierarchy is language → library → topic. Use `python/base_python` for Python built-ins and `java/lang` for java.lang. The lists hold names relative to the library, such as `zeros`, `random.shuffle` or `ndarray.sort`. Only entries with a complete description appear in this file.

## Adding references

1. Record the planned names in `backlog.json`. Add a library under its language. Use the Python import name for Python libraries. Pick short topic names that work as file names.
2. Run `npm run catalog:prompt -- numpy` or filter by language with `npm run catalog:prompt -- java`. This prints a prompt with the schema, an example and only the names still missing. It makes no network calls and spends no API credits.
3. Review the generated text against the library docs and merge it into `descriptions/<language>/<library>/<topic>.json`. Keep each file an object keyed by relative function name. Never execute unreviewed generated examples.
4. Run `npm run catalog:sync` to rebuild the developer list. The prompt now skips those names, even if they remain in the backlog. Run `npm test` before packaging. The tests parse each example and verify it triggers its own hover without executing snippets. `npm run catalog:check` fails on missing fields, duplicate functions across topics, bad names or a stale inventory.

For signature and behavior checks, see the [Python standard library](https://docs.python.org/3/library/), [NumPy routines](https://numpy.org/doc/stable/reference/routines.html), [pandas API](https://pandas.pydata.org/docs/reference/index.html) and [Matplotlib pyplot API](https://matplotlib.org/stable/api/pyplot_summary.html). Check conditional returns such as pandas `inplace` and NumPy `axis` before assigning a result type. When reviewing plots, a noninteractive backend can check the objects and saved figures, while displaying a window requires an interactive backend.

A new module such as `matplotlib.pyplot` fits under `descriptions/python/matplotlib/plotting.json` with the key `pyplot.plot`. The resolver uses the import path, so both `import matplotlib.pyplot as plt` and `from matplotlib.pyplot import plot` work without a new alias rule.

Java keys such as `Math.abs` in `descriptions/java/lang/core.json` resolve to `java.lang.Math.abs`. Python identifiers remain unchanged to preserve saved history and favorites. New languages also need a parser, VS Code activation and hover registration, and a corresponding playground runtime.

Set the environment variable `INSIGHTS_JAVA` to a JDK 11+ java executable and run `npm run test:examples -- lang` to verify the Java examples and expected output. The default run covers the Python catalog unless the Java executable is supplied.

## Description format

```json
{
  "zeros": {
    "signature": "zeros(shape, dtype=float)",
    "description": "Creates an array filled with zeros.",
    "returns": "ndarray",
    "note": "Use a tuple to specify more than one dimension.",
    "example": "import numpy as np\nprint(np.zeros(2).tolist())",
    "output": "[0.0, 0.0]",
    "parameters": { "shape": "An integer or tuple of dimensions.", "dtype": "Element type of the resulting array." },
    "resultType": "numpy.ndarray"
  }
}
```

The five required strings are `signature`, `description`, `returns`, `note` and `example`. Include `output` when possible. The required `parameters` object maps every named argument in the signature to an explanation. Add common optional arguments even for abbreviated signatures. Use an empty object for zero-argument methods. `resultType` connects a constructor or function to receiver methods using a canonical type such as `pandas.DataFrame`. Leave it out when the type is ambiguous. Set `mutates` to true **only** when assigning the result is a likely mistake because the action changes its receiver or argument and returns `None`. Methods such as `list.pop` change data but return a value, so they do not get this flag.

Webpack packages a small symbol index and independent topic files. The extension caches each topic on first access. Type inference for new return patterns can be extended in `src/detection/functionResolver.ts`.

## Guided playground

Every entry opens in Code mode using its `example`. For Guided mode, include an optional `playground` alongside `example` as in [numpy.mean](descriptions/python/numpy/statistics.json). Each input needs a unique `name`, a `label`, a `type` and a `default`. Use `array` for JSON arrays, `number`, `integer`, `boolean`, `string`, or `select` with an `options` array. Place each `{{name}}` in the template as a complete Python literal, never inside quotes, comments or identifiers. The generator quotes strings and maps JSON booleans and null to Python literals.

`npm run catalog:sync` also rebuilds [guided.json](guided.json) with guided coverage by topic. The catalog check validates the defaults. After reviewing any new code, run `npm run test:examples -- numpy` for one library or `npm run test:examples` for the full catalog. This separate command executes examples and guided defaults with your permissions. Set `INSIGHTS_PYTHON` to select an interpreter. The ordinary unit suite runs fixed Python runner tests and parses catalog code without executing it.
