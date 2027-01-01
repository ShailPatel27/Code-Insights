# Changelog

## [1.1.0]

- Find functions offline by name, alias or common task. Search returns up to 100 matches and skips outdated queries while you type.
- Preview examples in Learn. See parameter defaults, sample choices and tips, plus local package versions when available.
- Follow the Getting Started walkthrough, revisit What's New and use editor shortcuts for frequent actions.
- Track automatic downloads in the status bar and stop a bulk download between packs.
- Use `Math.min`, `Math.round` and `Double.parseDouble` with offline Java examples.

- Explore 456,638 references across the bundled core and 72 optional packs. Additions include Boto3, SQLAlchemy, Transformers, PyQt6, Plotly, SciPy, Polars and Playwright.
- Finish Google sign-in with **Continue in VS Code** or copy the one-time code from your browser.

- Keep the core references offline and download signed, compressed third-party documentation on import. Use Manage Libraries to prefetch, update or remove packs.

- Resolve Python imports and assigned values across notebook cells in document order.
- Edit both sides of a comparison and reuse the current pair.
- Search chats by title or function, browse by date and delete individual conversations directly from History.
- Choose Simple, Complex or Monkey with independent Short and Detailed answers. Start with Simple and Short.
- Ask for standalone examples and fill in common missing Python imports when applying a suggestion to the playground.

- Explore 426 base Python references, including the built-ins and public built-in methods in Python 3.15, exception types, generators and file streams.
- Explore 217 collections and collections.abc references, including named tuple helpers, mapping views and abstract types in annotations.
- Try all 21 itertools calls in Guided mode, including batched with optional strict checking.
- Explore 15 JSON references with guided examples, including streaming output, parsing errors and Python 3.15 array hooks.
- Explore all 62 math functions, six math.integer aliases and five constants with guided examples and hover support.
- Explore 5,561 Matplotlib references, including 170 pyplot examples and 332 guided presets. Hover over figure, axes and artist methods after creating a plot.
- Explore 2,234 NumPy references with 1,486 guided examples, including array methods, linear algebra, Fourier transforms and random sampling.
- Explore 1,754 pandas references and 755 guided examples, including string accessors, datetime properties, grouped selections, rolling windows and 36 plot previews.
- Try 220 guided examples across pathlib, re and statistics. Inspect path components, regex captures and normal distributions directly in your code.
- Explore 9,094 PyTorch references, including 2,326 direct examples and 2,185 guided presets. Follow tensors through layers, indexing, activations and gradient calculations.
- Explore 10,759 Keras and TensorFlow references with 1,772 guided examples. Follow model methods, gradients and dataset pipelines through common imports and aliases.
- Explore 238 Seaborn references with 158 guided examples, including grid methods and the objects interface.
- Explore 83 random module references and 73 guided examples. Compare seeded sequences, sampling with and without replacement, and operating system randomness.
- Explore 64 time references and 44 guided examples covering clocks, timestamp conversions, time zones and calendar fields.
- Explore 802 asyncio references with 127 guided examples. Follow awaited streams, server handles, task groups and timeouts through assignments.
- Explore 659 os and os.path references with 58 guided examples. Try path operations with synthetic inputs and inspect system-changing APIs without calling them.
- Explore 4,456 scikit-learn references including fitted attributes and 2,177 guided examples.
- Explore 876 MediaPipe references with 100 guided examples using synthetic inputs.
- Explore 10,062 OpenCV references including contrib modules and 212 guided image processing examples.
- Follow Ultralytics predictions into result fields and explore 4,920 references with 162 guided examples.
- Explore 6,828 LangChain and LangChain Core references with 403 guided examples that run without API keys.
- Follow LangGraph graphs from construction to execution with 1,357 references and 134 guided examples covering routing, streaming and checkpointing.
- Explore 3,768 LangSmith references and 49 guided examples for local run trees, evaluation data and anonymization.
- Explore 2,274 Pydantic, Core and Settings references and 245 guided examples. Hover over validation and serialization calls on your own model subclasses.
- Explore 622 Starlette references and 220 guided examples, including in-memory HTTP requests and WebSocket sessions.
- Explore 211 Python typing references and 75 guided examples covering type annotations, decorators, generic parameters and streams.
- Explore 680 FastAPI references and 224 guided examples covering route decorators, requests, dependencies and WebSockets.
- Explore 566 Streamlit references and 344 guided examples for widgets, charts, layout and state.
- Explore 1,670 psycopg2 references and 338 guided examples for SQL composition, adapters, ranges and PostgreSQL errors.
- Explore 32,812 Django references and 595 guided examples, including forms, views, templates and in-memory queries.
- Try 17,289 guided examples across the catalog. Version-specific examples explain when a newer interpreter is required.
- Inspect decorators, builtins aliases, exception handlers and file or memoryview context managers on hover.

## [1.0.0]

### Learn and test

- Browse 500 Python references and five Java methods offline. Search by function or alias, compare examples, and save favorites.
- Open insights beside your code from a hover. The Library stays on the left and Learn, Test, Compare and Ask AI share the right sidebar.
- Run editable examples in a trusted workspace with first-run approval. The playground includes 219 guided Python examples, standard input, plot previews, local history and support for Java source files with JDK 11+.
- See warnings when an in-place Python call returns `None` and its result is assigned. A quick fix can replace `list.sort()` with `sorted()` for a new list.

### Ask AI

- Sign in with Google for 10 Free hosted answers per UTC month. Upgrading gives you a separate 1,000-answer Plus allowance. Manage your subscription on [lenex.dev](https://lenex.dev/billing/).
- Use a personal OpenAI, Gemini, Anthropic or compatible API key with provider billing.
- Branch, compact and cancel requests, or start a temporary chat. Saved conversations stay local to each signed-in account. Import eligible 0.4 conversations from History.

### Fixes

- Bundle the extension, webview and offline catalog together. The installed extension no longer depends on a development workspace or a local environment file.
- Parse nested and multiline Python calls, aliases and common reassignments. Ignore function names inside comments and strings.

## [0.4.0] - 2026-05-25

- Added the guided static Test tab with curated code samples, explanations, and expected behavior.
- Added Python built-in insights for `sorted`, `len`, and `list.sort`.
- Fixed resolver support for two-part NumPy calls such as `np.sort(...)` and `np.copy(...)`.
- Added resolver tests for NumPy aliases, direct imports, Python built-ins, list methods, and non-NumPy aliases.
- Added a working Ask AI tab with environment-driven OpenAI and Gemini support.
- Updated Ask AI to use the hosted Code Insights AI API by default, so provider keys do not need to be configured in the published extension.
- Added FAQ starter questions, multi-turn chat memory, local JSON chat storage, temporary chats, rename/delete, 30-day auto cleanup, response style controls, code/response copy actions, responsive Markdown rendering, and styled code block rendering.
- Kept direct OpenAI/Gemini API key fallback support available for local development.
- Kept Test educational only: no code execution, sandboxing, or Python runtime.
- Fixed Marketplace packaging so bundled insight data is available after install.
- Updated release metadata and documentation for v0.4.0.
