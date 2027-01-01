# Code Insights

Hover over a Python or Java call to see what it returns, which arguments it accepts and what it changes. Compare similar calls or run an editable example beside your code. Explore **456,638 references** across the built-in catalog and downloadable libraries.

## Get started

1. [Install Code Insights](https://marketplace.visualstudio.com/items?itemName=Lenex.code-insights) in VS Code desktop 1.107 or later.
2. Open a Python file or notebook and hover over `sorted` in `sorted([3, 1, 2])`. Choose **Learn More** to open the right sidebar, or **Compare** to see how `list.sort` differs.
3. Choose **Test** to change the example and run it with your interpreter. Reading and comparing references needs no runtime or account.

For a practice file, open **Code Insights: Getting Started** from the Command Palette.

![Hovering over Counter in VS Code with collections.Counter and list.count side by side in the Compare tab](images/v1-hover.png)

## What works offline

The extension includes **7,205 references** for Python built-ins, standard-library modules and eight Java methods. **72 optional packs** add **449,433 references**. In trusted workspaces, opening Python files or notebook cells with recognized imports downloads the matching documentation packs from `catalog.lenex.dev`. Requests identify libraries and their pack versions. Source code stays on the extension host. The first download needs a connection. Cached documentation works offline without signing in.

Open **Code Insights: Manage Libraries** from the Command Palette or the Library view to download individual packs, download all, check for updates, update, reinstall or remove them. The status bar shows downloads in progress. You can stop a bulk download after the current pack. Removal pauses automatic downloads for that library until you reinstall it manually. Documentation packs do not install Python packages or run examples.

Disable `code-insights.autoDownloadLibraries` to choose every download yourself. Optional startup checks (`code-insights.checkLibraryUpdates`) are off by default. Use **Check for updates** in Manage Libraries to discover new packs between extension releases.

## Find a function by task

Open **Code Insights: Search Functions** and type `remove duplicates from a list` or `combine dataframes on a common column`. Search uses local names, aliases and a curated set of task phrases. Results are limited to 100 at a time. Keep typing to narrow them down. Selecting a suggestion for a missing pack asks before downloading it.

In **Learn**, expand an example to see the code and any expected output. Parameter notes show defaults, guided choices and help for common arguments where available. In trusted workspaces, Code Insights looks for local package metadata near the selected playground interpreter or its default candidate. This does not run Python. Some environments, including remote notebook kernels, may differ from the detected environment.

Open **Code Insights: Getting Started** for a walkthrough, or **Code Insights: What's New** for release highlights. In a Python or Java editor, press **Ctrl+K** and then **Alt+S** for search. On macOS use **Cmd+K** and then **Option+S**. Replace S with **I** for Insight, **T** for Test, **C** for Compare or **A** for Ask AI.

## Try it in a Python file

```python
items = [3, 1, 2]
result = items.sort()
print(len(items))
```

Hover over `sort` to see why `result` is `None`. Open **Quick Fix** to use `sorted(items)` if you want a new list and want to keep the original order. Hover over `len` inside `print` to see the nested call separately.

![Code Insights showing list.sort, its return value, parameters and in-place behavior](images/v1-learn.png)

## Explore the library

The Library opens in the primary sidebar on the left by default. Selecting a function opens Insight in the secondary sidebar on the right. Learn, Test, Compare and Ask AI share that view. If you previously moved Insight, use **View: Move View** in the Command Palette to move it to the Secondary Side Bar.

In a Python notebook, Code Insights follows imports and assignments from earlier Python cells in document order. For example, put `import pandas as pd` in one cell and hover over `DataFrame` in `pd.DataFrame()` in the next. It does not inspect the running kernel or track out-of-order execution.

**Compare** opens two searchable fields. Change **Comparing with** or keep the current function, then choose **Comparing to**. Select **Compare something else** in the results to edit either choice.

Use the Code Insights icon in the Activity Bar or run **Code Insights: Search Functions**. Try `str.partition`, `Counter.most_common`, `np.linalg.solve`, `DataFrame.explode` or `plt.scatter`. Mark favorites, revisit recent entries or compare two calls side by side.

The table highlights selected libraries. The full catalog includes 118 Python libraries and modules across the bundled core and 72 optional packs, plus eight Java methods.

| Selected coverage | References |
| --- | ---: |
| Python built-ins and methods | 426 |
| collections and collections.abc | 217 |
| itertools | 21 |
| json | 15 |
| math and math.integer | 73 |
| os and os.path | 659 |
| pathlib | 107 |
| asyncio | 802 |
| random | 83 |
| re | 75 |
| statistics | 38 |
| time | 64 |
| Boto3 | 26,593 |
| SQLAlchemy | 35,998 |
| Transformers | 38,318 |
| PyQt6 | 29,318 |
| Plotly | 24,451 |
| SciPy | 14,132 |
| NumPy | 2,234 |
| pandas | 1,754 |
| Matplotlib | 5,561 |
| Seaborn | 238 |
| scikit-learn (sklearn) | 4,456 |
| MediaPipe | 876 |
| OpenCV (cv2) | 10,062 |
| Ultralytics | 4,920 |
| LangChain | 702 |
| LangChain Core | 6,126 |
| LangGraph | 1,004 |
| LangGraph SDK | 353 |
| LangSmith | 3,768 |
| Pydantic (including v1 compatibility) | 1,660 |
| Pydantic Core | 282 |
| Pydantic Settings | 332 |
| Starlette | 622 |
| typing | 211 |
| FastAPI | 680 |
| Streamlit | 566 |
| psycopg2 | 1,670 |
| Django | 32,812 |
| PyTorch (torch) | 9,094 |
| Keras | 3,317 |
| TensorFlow | 7,442 |
| Java · java.lang | 8 |

- **Learn** shows common call signatures, return values, behavior and argument descriptions. Long signatures are abbreviated, with common options listed under Parameters.
- **Test** opens an editable example. Only the snippet you choose to run is executed.
- **Compare** puts two references together, such as `numpy.random.shuffle` and `numpy.random.permutation`.
- **Ask AI** lets you ask about a reference or review a playground result before sending it.

The Python parser understands nested and multiline calls, imports and aliases, and common assignments. It uses static inference. Dynamic imports, branches, scopes and unusual return types can make a match uncertain. Review any suggested edit before applying it.

[os](https://docs.python.org/3.15/library/os.html) and [os.path](https://docs.python.org/3.15/library/os.path.html) use synthetic paths and metadata for hands-on examples. Operations that could modify files, permissions, processes or environment variables use **Inspect API**. The included examples avoid displaying environment values. Edited code runs with your own permissions.

[asyncio](https://docs.python.org/3.15/library/asyncio.html) includes 186 runnable examples and 616 **Inspect API** entries. Explore tasks, queues, synchronization and in-memory streams without connecting to a server. The catalog counts methods on each event loop class separately and includes Windows-specific APIs and legacy child watchers.

NumPy covers the callable names in the [2.5 API inventory](https://numpy.org/doc/2.5/reference/index.html), additional NumPy 2.6.0 exports and six constants. There are 2,005 direct examples and 229 **Inspect API** entries. Some examples require NumPy 2.6.0.

pandas covers the [3.1.2 API reference](https://pandas.pydata.org/docs/reference/index.html) for functions, classes, methods, exceptions, properties and data. Try hovering over `df.shape`, `df["name"].str.lower()` or a grouped selection. There are 1,674 direct examples and 80 **Inspect API** entries. Some examples use optional packages such as PyArrow or Matplotlib.

Django 6.1.4 includes 626 runnable examples, 595 of them guided, and 32,186 **Inspect API** entries. Counts include inherited methods and re-exported names. Try forms, templates, request handling and ORM queries in a fresh interpreter. Database examples use disposable in-memory SQLite tables. Optional backends and GeoDjango may require extra dependencies.

psycopg2 2.9.13 includes 732 runnable examples, 338 of them guided, and 938 **Inspect API** entries. Explore SQL composition, ranges, adapters and SQLSTATE codes offline. Connection, query execution, pool and replication examples inspect the API without contacting PostgreSQL. The playground offers `psycopg2-binary` when the module is missing.

Streamlit 1.69.0 includes 353 runnable examples, 344 of them guided, and 213 **Inspect API** entries. Try widgets, sidebar layouts, charts and session state with `AppTest`. Tests run in memory and print results without opening a browser. Login, secrets and database connections use inspection examples. A missing `ScriptRunContext` warning is expected in headless mode. If the first chart takes longer than 10 seconds to load, increase `code-insights.playgroundTimeout`.

FastAPI 0.163.2 includes 340 runnable examples, 224 of them guided, and 340 **Inspect API** entries. Test route decorators, dependency injection, request parameters and WebSockets using in-process clients. Some examples require HTTPX, python-multipart or optional JSON serializers.

Python 3.15.3 `typing` includes 211 references covering generics, protocols, annotations, decorators and stream interfaces. There are 200 runnable examples, including 75 guided examples. The 11 **Inspect API** entries cover file-specific behavior, the stub-only decorator and the global overload registry.

Starlette 1.11.2 includes 220 guided examples, 94 status and enum examples and 308 **Inspect API** entries. Try ASGI requests, responses, routing and WebSockets in memory. Use `starlette[full]` for optional dependencies such as form parsing, templates and the test client.

Pydantic 2.14.4, Pydantic Core 2.50.5 and Pydantic Settings 2.16.4 include 245 guided examples and 2,029 **Inspect API** entries. Explore model validation, serialization, schema construction and field constraints. Settings sources use inspection so examples avoid loading local secrets. Some entries require optional packages such as `mypy` or `email-validator`.

LangSmith 0.18.4 includes 49 guided examples, one constant example and 3,712 **Inspect API** entries. Try local run trees, feedback schemas and anonymization without an API key. Examples keep tracing disabled and skip remote operations. Optional integrations require their own dependencies.

LangGraph 1.3.6 and its SDK 0.4.17 include 134 guided examples, six constant examples and 1,217 **Inspect API** entries. Build a local graph, stream updates, resume an interrupt and inspect in-memory checkpoints. Remote SDK operations use inspection only.

LangChain 1.7.1 and LangChain Core 1.9.8 include 403 guided examples for prompts, messages, local tools, fake models, parsers and runnable pipelines. The other 6,423 entries use **Inspect API**. MCP adapter inspection requires the optional `langchain[mcp]` package. The examples need no provider key.

Ultralytics 8.4.265 includes 225 runnable examples and 4,695 **Inspect API** entries. Explore synthetic detection results, box conversions, overlap metrics and small CPU layers. Model loading, inference, training, tracking and exports use inspection. The playground disables Ultralytics automatic installs and sets its offline flag for these entries.

OpenCV 5.1.0 covers the Python bindings in `opencv-contrib-python`, including 3,098 constants. Try filters, contours, transformations and feature detectors on generated arrays. The examples use inspection for cameras, desktop windows, file access and model loading. Some modules require the contrib build or specific hardware.

MediaPipe 1.5.0 includes 626 runnable examples and 250 **Inspect API** entries. Explore images, landmarks, audio samples and task options using synthetic data. Model inference, microphone recording and native memory operations use inspection only. Coverage targets MediaPipe Tasks and excludes the legacy `mp.solutions` API.

[scikit-learn 1.10.0](https://scikit-learn.org/stable/api/index.html) includes 3,427 runnable examples and 1,029 **Inspect API** entries. Fit estimators on small datasets, inspect learned attributes and compare predictions. Remote dataset fetches and cache management use inspection only. Install with `python -m pip install scikit-learn` and import `sklearn`.

[Seaborn 0.13.2](https://seaborn.pydata.org/api.html) includes 187 runnable examples and 51 **Inspect API** entries. Explore plots using local data, follow grid methods and chain layers with `seaborn.objects`. Dataset downloads and notebook widgets are inspection examples.

[Keras](https://keras.io/api/) and [TensorFlow](https://www.tensorflow.org/api_docs/python/tf) include 2,502 CPU examples and 8,257 **Inspect API** entries. The catalog follows public exports, methods and properties in Keras 3.16.0 with the TensorFlow 2.22.1 backend. Shared names such as `tf.keras.layers.Dense` and `keras.layers.Dense` open the same reference. Legacy `tf.compat.v1.layers` and `tf.compat.v1.flags` are excluded.

PyTorch covers the [2.16 torch API](https://docs.pytorch.org/docs/2.16/index.html) and additional runtime exports. The count includes aliases, properties and inherited methods. There are 2,326 CPU examples and 6,768 **Inspect API** entries. Inspections read local documentation or show a reference link. Accelerator and distributed APIs depend on the installed build.

Matplotlib coverage follows the [3.11.2 API inventory](https://matplotlib.org/3.11.2/api/index.html). Each documented method has its own reference, including inherited methods listed under multiple classes. All 170 supported pyplot functions have direct examples. For APIs that require extra setup, **Inspect API** shows the installed documentation. Optional backends may require extra dependencies.

Use **Code Insights: Manage Libraries** to install the libraries you want to explore. Browse installed functions in the Library view or use **Code Insights: Search Functions**.

## Run a local experiment

Hover over a supported call and choose **Test**, or run **Code Insights: Open Playground**. No account is needed.

1. Open `numpy.mean` and switch to **Guided**. Change **Axis** from `None` to `0` or `1`. Inspect the generated Python, then switch to **Code** to edit it. All 456,638 entries support Code mode and 17,289 have guided controls.
2. Choose an interpreter or leave it on Auto for the first run. Discovery tries the Microsoft Python extension, workspace virtual environments and PATH. The interpreter picker also lets you browse. The runner needs Python 3.8 or later. Use 3.11 or newer for the full catalog and install the libraries used by each example. Some pandas examples need openpyxl, lxml or pyarrow.
3. Use **Run** or **Ctrl+Enter** (**Cmd+Enter** on macOS). Enter one line per `input()` call in **Standard input** before running. The console shows output, errors, elapsed time and a static preview of the current open Matplotlib figure. **Insert** adds the snippet at a matching editor cursor or opens an untitled file.
4. **Explain result**, **Explain error** and **Suggest fix** prepare an editable Ask AI message with code, output and available version information. Review it for sensitive content before sending. **Apply to playground** replaces the draft after confirmation. Review the suggestion before running it.

For Java, hover over `Math.abs`, `Math.max`, `Math.min`, `Math.round`, `Math.sqrt`, `Integer.parseInt`, `Double.parseDouble` or `System.out.println` in a Java file. **Test** runs the full example in single-file mode with JDK 11 or newer. Choose a Java executable in Test or set `code-insights.javaPath`. Automatic discovery checks `JAVA_HOME` and then PATH.

![Guided NumPy example with an editable array, axis selector and local output](images/v1-playground.png)

**Run only code and interpreters you trust.** Execution requires Workspace Trust and initial confirmation. Each run starts a fresh process in a temporary folder on the extension host, including in remote workspaces. Your code runs with your permissions and can access files, credentials on disk and the network. The temporary folder is not a sandbox. Package installation uses pip in the selected environment and requires separate approval.

**Stop** requests process tree termination. Runs time out after 10 seconds by default (`code-insights.playgroundTimeout`). Combined console output is capped at 256 KB and the PNG preview at 3 MB. Background processes that detach may survive. There is no memory or disk quota.

**Execution history** stores code, status and timing in VS Code workspace storage, independent of sign-in. It excludes standard input, console output and images. The limits are 20 entries per function, 100 overall and 1 MB per workspace. Restore a snippet and press Run to retry. Use **Code Insights: Clear Playground History** to erase saved runs or disable `code-insights.playgroundHistory` to opt out.

## Ask AI

Open an insight and select **Ask AI**. Only AI features require a Google account. Sign in through your browser and choose **Continue in VS Code**. If the editor does not open, use **Copy code** and paste it into the original sign-in prompt. No workspace `.env` file is required.

| Option | Billing |
| --- | --- |
| Free | 10 hosted answers per Google account each UTC calendar month. |
| Plus | 1,000 hosted answers each UTC month. In India, ₹465 monthly or ₹4,185 yearly. International pricing is US$5 monthly or US$45 yearly where available. See [Lenex billing](https://lenex.dev/billing/) for availability. |
| Personal API key | Choose OpenAI, Google Gemini, Anthropic Claude or an OpenAI-compatible Chat Completions endpoint. Your provider bills you directly. These requests do not consume your hosted allowance. |

Use **Code Insights: Configure Ask AI** to choose a provider, enter a model ID and save your API key. For a compatible API, supply a trusted HTTPS base URL such as `https://provider.example/v1`. **Remove API Key** clears a saved provider key. A provider's chat app subscription may have separate API billing.

There are no daily or weekly answer caps. Short-term request limits protect the service. Failed provider requests release their slot. On upgrade you start with all 1,000 Plus answers, even after using all 10 Free answers. Rejoining Plus in the same UTC month resumes your remaining Plus balance. Starting a new chat, switching devices and clearing chat history leave usage unchanged.

Use **Code Insights: Account, Usage and Billing** → **Manage plan and billing on lenex.dev** to review usage or turn off renewal. You can also sign in directly at [lenex.dev/billing/](https://lenex.dev/billing/) with the same Google account. Return to VS Code for an automatic status refresh or choose **Refresh usage**. The Account menu also lets you revoke sessions or delete your Code Insights account. Google accounts themselves are never deleted.

**Checkout charges real money.** Subscriptions renew automatically for up to 120 monthly or 10 yearly payments unless cancelled. Billing starts at payment. You can request a refund within seven days for individual review. [Review the refund and cancellation policy](https://lenex.dev/policies/#refunds).

![Example of a Code Insights conversation with a checkpoint, formatted code and usage counter](images/v1-chat.png)

Select **Simple**, **Complex** or **Monkey** independently of **Short** or **Detailed**. The default is Simple and Short. Monkey uses playful analogies. Ask AI requests self-contained examples. Applying Python code can fill in common missing imports such as `import time`. Always review the resulting draft.

Open **History** to search by title or function. Use **Delete** next to a conversation and confirm to remove it from this device. Separate branches remain available.

Choose **New** for a fresh chat, **Temporary** for a memory-only thread, or **Branch here** at a completed answer to continue from that checkpoint. **Regenerate** creates a branch so the original stays available. Long chats automatically use recent turns and short excerpts of earlier messages. Select **Compact context** in the conversation menu to shorten the context sooner. The excerpts can omit details.

## Privacy and controls

- Searches, favorites, recent lookups and static explanations work locally. For offline use, turn off AI, automatic library downloads and library update checks. Other settings control hover detail, warnings and recent lookups.
- API keys and the session credential are kept in VS Code SecretStorage. Each provider key is associated with the signed-in Google account on this profile. The extension does not automatically send editor text. Only send information you intend to share.
- A personal key goes to its configured provider. Code Insights checks the account session separately. Hosted chat sends your question, limited conversation history and optional function reference to the Code Insights service. If a provider is unavailable, the same context may go to another configured provider. Free defaults to Gemini and Groq. Plus can also use OpenRouter, OpenAI and Anthropic. Start a new chat to exclude earlier turns.
- Hosted usage is measured on the server. LangSmith receives model, timing, turn count and success information. Prompt and reply text are excluded from those traces.
- Account and subscription notices use your verified Google email. Razorpay handles payments. The account service stores an account identifier derived from Google, email, sessions, usage and the Razorpay subscription reference. Deleting the account leaves the current month's usage record in place through reset and cleanup.
- Saved chats are local JSON files in extension storage, organized by account. They stay on this device and expire after 30 days of inactivity when history is next read. Temporary chats are cleared when the panel closes. Delete local chats or keys separately before deleting your account. Existing v0.4 history can be imported from the History menu.

## Troubleshooting

Use VS Code desktop 1.107 or newer. Open a file in **Python** or **Java** language mode and hover over the name of a supported call. Run **Code Insights: Check Setup** to validate the packaged references. Check that editor hover is enabled. If the AI service is unavailable, the local library remains usable.

[Privacy and service policies](https://lenex.dev/policies/) · [Report an issue](https://github.com/ShailPatel27/Code-Insights/issues) · [Lenex](https://lenex.dev) · [MIT license](LICENSE)
