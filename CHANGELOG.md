# Changelog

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
