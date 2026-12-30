# Releasing Code Insights

## Build and validate the extension

Use Node 24 with npm, VS Code desktop, Python and Chrome or Edge. Set `CHROME_PATH` for a nonstandard browser path. Set `INSIGHTS_TEST_VSCODE` to the VS Code executable to test a specific version. The installation and playground checks use isolated profiles.

```sh
npm ci
npm run release:check
npm run verify:vsix -- --links
```

The release check runs the compiler, lint, unit tests, production build, VSIX verification, panel tests and installed-extension tests. It does not publish anything. The verifier compares the archive contents with the build, checks every catalog topic and prints the SHA-256 digest. The optional `--links` check visits the public URLs in the packaged listing.

- Run `npm run test:upgrade` with the original `code-insights-1.0.0.vsix` in the project root to exercise the update path. The legacy package is installed in a fresh profile before installing the candidate.
- Run `python scripts/check-base.py` on CPython 3.15 for the full base Python audit. Older interpreters check the subset they provide. The audit covers public callables in `builtins`, public methods of built-in types, generator and coroutine methods, dictionary views, file streams and the three documented catalog helpers with double underscores. Inherited exception methods share one reference. Constants, data attributes and implicit special methods are outside this inventory.
- Run `npm run test:examples -- base_python` to exercise every base Python example and guided preset with the interpreter selected by `INSIGHTS_PYTHON`.
- Run `python scripts/check-math.py` to check math functions, constants and math.integer aliases. Run `npm run test:examples -- math` to exercise examples and guided presets.
- Run `python scripts/check-stdlib.py` on CPython 3.11 through 3.15 to check pathlib, re and statistics coverage and parameter names. Use `npm run test:examples -- pathlib`, `npm run test:examples -- re` and `npm run test:examples -- statistics` to exercise those three libraries separately.
- Run `python -B scripts/test-os.py` to validate the os examples and all guided selections before execution. Keep system-changing calls and environment values out of the examples.
- Run `python scripts/test-asyncio.py` with Python 3.11 and 3.15 to check public exports and guided defaults. Network and subprocess examples inspect API documentation.
- Run `python scripts/test-django.py` with `Django==6.1.4` and `psycopg[binary]` in a separate environment. It checks minimal and bundled-app settings in separate processes with in-memory SQLite.
- Run `python scripts/test-psycopg2.py` with `psycopg2-binary==2.9.13` in a separate environment. No PostgreSQL server or credentials are needed.
- Run `python scripts/test-streamlit.py` with `streamlit==1.69.0` in a separate environment. It checks exported commands, container methods and headless widget interactions.
- Run `python scripts/test-fastapi.py` with `fastapi==0.163.2`, `starlette==0.52.1`, `httpx==0.29.0`, `python-multipart`, `jinja2`, `itsdangerous`, `orjson` and `ujson` in a separate environment. This checks route responses, parameter binding, WebSocket echoes and guided examples.
- Run `python scripts/test-typing.py` with Python 3.15.3. Pass the Python 3.15.3 Sphinx `objects.inv` as an optional argument to check documented members alongside public exports.
- Run `python scripts/test-starlette.py` with `starlette[full]==1.11.2` and `httpx2==2.18.4` for in-process HTTP and WebSocket examples, status codes and guided defaults.
- Run `python scripts/test-pydantic.py` with `pydantic==2.14.4`, `pydantic-core==2.50.5`, `pydantic-settings==2.16.4`, `mypy==2.5.0` and `email-validator` for public exports, inspection examples and guided defaults.
- Run `python scripts/test-langsmith.py` with `langsmith==0.18.4`, `pytest`, `opentelemetry-exporter-otlp-proto-http`, `strands-agents`, `google-adk` and `cachetools`. This covers optional integration imports and blocks external socket connections.
- Run `python scripts/test-langgraph.py` with `langgraph==1.3.6`, `langgraph-checkpoint==4.4.2`, `langgraph-prebuilt==1.2.0` and `langgraph-sdk==0.4.17` for local graph examples, guided defaults and SDK inspection.
- Run `python scripts/test-langchain.py` with `langchain[mcp]==1.7.1` and `langchain-core==1.9.8` for public exports, examples and guided defaults. External connections are blocked during these checks.
- Run `python scripts/test-ultralytics.py` with Ultralytics 8.4.265 for public exports, example code and guided defaults and presets. These checks use synthetic inputs and require no weights.
- Run `python scripts/test-cv2.py` with opencv-contrib-python 5.1.0.95 to verify the OpenCV examples and all guided presets using synthetic data.
- Run `python scripts/test-mediapipe.py` with MediaPipe 1.5.0 to verify public exports, examples and guided defaults without a camera, microphone or model.
- Run `python scripts/test-sklearn.py path/to/objects.inv` with scikit-learn 1.10.0 and its [API inventory](https://scikit-learn.org/1.10/objects.inv) to verify public paths and run all scikit-learn examples and guided defaults.
- Run `python scripts/test-seaborn.py` with Seaborn 0.13.2 and SciPy to check the examples and render plots headlessly.
- Run `python scripts/check-tensorflow.py` for API coverage and `python scripts/test-tensorflow.py` for CPU examples after reviewing them. Tested with Python 3.13, Keras 3.16.0, TensorFlow 2.22.1, NumPy 2.4.6, SciPy and Pillow in a separate environment.
- With Python 3.11+, PyTorch 2.16.0 and NumPy, run `python scripts/check-torch.py path/to/objects.inv` against the [PyTorch 2.16 inventory](https://docs.pytorch.org/docs/2.16/objects.inv). Run `python scripts/test-torch.py` after reviewing the examples. This uses a single CPU process and reports unavailable inspections separately. Optional integrations such as TensorBoard require additional dependencies.
- With pandas 3.1.2, run `python scripts/check-pandas.py path/to/objects.inv` against the [pandas inventory](https://pandas.pydata.org/docs/objects.inv). Run `python scripts/test-pandas.py` after reviewing the examples. The pandas checks use Python 3.11+, Matplotlib, SciPy, Jinja2, openpyxl, PyArrow, lxml, html5lib, beautifulsoup4 and tabulate.
- With NumPy 2.6.0, run `python scripts/check-numpy.py path/to/objects.inv` against the [NumPy Sphinx inventory](https://numpy.org/doc/stable/objects.inv) (baseline 2.5). Run `python scripts/test-numpy.py` after reviewing the examples to exercise NumPy and its guided defaults in a temporary directory.
- With Matplotlib 3.11.2 installed, download the [official Sphinx inventory](https://matplotlib.org/3.11.2/objects.inv) and run `python scripts/check-matplotlib.py path/to/objects.inv`. The audit includes every documented callable in the matplotlib namespace plus pyplot functions exposed at runtime.
- Run `python scripts/test-matplotlib.py` with Python 3.11+ after reviewing the examples. This runs the catalog in one headless process with a temporary working directory. It reports unavailable optional APIs separately. Use `npm run test:examples -- pyplot.scatter` for a fresh playground process. The packaged third-party notices include the Matplotlib license for summaries adapted from its docstrings.
- Run `python scripts/check-json.py` to verify JSON coverage and documented parameters. Run `npm run test:examples -- json` to exercise all JSON examples and presets.
- Run `python scripts/check-itertools.py` to check public itertools functions and methods against both inventories. Run `npm run test:examples -- itertools` to exercise their examples and guided presets.
- Run `python scripts/check-collections.py` to audit collections and collections.abc exports, their public methods and named tuple helpers. Run `npm run test:examples -- collections` to exercise the examples and guided presets.
- To test the full catalog, set `INSIGHTS_PYTHON` to a Python interpreter with NumPy, pandas, Matplotlib, PyTorch, openpyxl, pyarrow and lxml, and `INSIGHTS_JAVA` to the Java executable from JDK 11+. Run `npm run test:examples` after reviewing catalog changes. The examples execute with your permissions.
- To retest a specific OS or VS Code version without rebuilding, use the same verified VSIX and run `npm run test:installed` followed by `npm run test:playground`. The UI test needs a desktop session. Also check Restricted Mode, interpreter selection and cancellation.

## Listing and release notes

`MARKETPLACE.md` is the public listing for `Lenex.code-insights`. The repository README links to screenshots and the developer catalog using relative paths. The listing loads the screenshots over HTTPS from a specific Git commit. These images stay out of the VSIX.

When refreshing the screenshots, review the captures from `npm run test:panel` under `.vscode-test/` and copy the approved images into `images/`. Commit them before updating the listing so you can use the full commit ID in each raw GitHub URL. After pushing, run the public link check above. Keep the listing, changelog, release notes and package version consistent.

## Service checks

- This repository contains the VS Code extension. The hosted service and billing site are maintained separately. You can build, package and test the extension without service credentials.
- Before launch, check service availability, Google redirects, guest access restrictions and advertised plan limits against the intended environment.
- In a test account, verify Google consent, one hosted reply, a personal key, session revocation and account-specific history. Use an isolated payment environment for subscription and cancellation tests. The live billing page charges real money.
- Test login and checkout against the correct environment. Keep local secret files, credentials, receipts and account data out of Git and the VSIX.

## Publication

Publish the exact verified VSIX with the Lenex publisher account after approval. Do not rebuild it between verification and upload. Confirm the Marketplace version, install it in a fresh profile and run **Code Insights: Check Setup**. Check the hosted service from the published client.

Once the published client can deliver Plus answers, coordinate any changes to early-access messaging with the billing site and hosted service. Recheck offers, consent text and guest access.
