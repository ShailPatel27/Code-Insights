# Code Insights

Hover over a Python or Java call to see what it returns, which arguments it accepts and what it changes. Compare similar calls or run an editable example beside your code. The library includes **505 offline references** and works without an account.

In the hover, choose **Learn More** to open the right sidebar. To see how two calls differ, choose **Compare** and search for a second function.

![Hovering over Counter in VS Code with collections.Counter and list.count side by side in the Compare tab](images/v1-hover.png)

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

Use the Code Insights icon in the Activity Bar or run **Code Insights: Search Functions**. Try `str.partition`, `Counter.most_common`, `np.linalg.solve`, `DataFrame.explode` or `plt.scatter`. Mark favorites, revisit recent entries or compare two calls side by side.

| Coverage | References |
| --- | ---: |
| Python built-ins and methods | 153 |
| Standard library · collections, itertools, json, math, pathlib, re, statistics | 114 |
| NumPy | 128 |
| pandas | 82 |
| Matplotlib | 23 |
| Java · java.lang | 5 |

- **Learn** shows common call signatures, return values, behavior and argument descriptions. Long signatures are abbreviated, with common options listed under Parameters.
- **Test** opens an editable example. Only the snippet you choose to run is executed.
- **Compare** puts two references together, such as `numpy.random.shuffle` and `numpy.random.permutation`.
- **Ask AI** lets you ask about a reference or review a playground result before sending it.

The Python parser understands nested and multiline calls, imports and aliases, and common assignments. It uses static inference. Dynamic imports, branches, scopes and unusual return types can make a match uncertain. Review any suggested edit before applying it.

[Browse the complete list of supported functions](catalog/supported.json).

## Run a local experiment

Hover over a supported call and choose **Test**, or run **Code Insights: Open Playground**. No account is needed.

1. Open `numpy.mean` and switch to **Guided**. Change **Axis** from `None` to `0` or `1`. Inspect the generated Python, then switch to **Code** to edit it. All 505 entries support Code mode and [219 have guided controls](catalog/guided.json).
2. Choose an interpreter or leave it on Auto for the first run. Discovery tries the Microsoft Python extension, workspace virtual environments and PATH. The interpreter picker also lets you browse. The runner needs Python 3.8 or later. Use 3.11 or newer for the full catalog and install the libraries used by each example. Some pandas examples need openpyxl, lxml or pyarrow.
3. Use **Run** or **Ctrl+Enter** (**Cmd+Enter** on macOS). Enter one line per `input()` call in **Standard input** before running. The console shows output, errors, elapsed time and a static preview of the current open Matplotlib figure. **Insert** adds the snippet at a matching editor cursor or opens an untitled file.
4. **Explain result**, **Explain error** and **Suggest fix** prepare an editable Ask AI message with code, output and available version information. Review it for sensitive content before sending. **Apply to playground** replaces the draft after confirmation. Review the suggestion before running it.

For Java, hover over `Math.abs`, `Math.max`, `Math.sqrt`, `Integer.parseInt` or `System.out.println` in a Java file. **Test** runs the full example in single-file mode with JDK 11 or newer. Choose a Java executable in Test or set `code-insights.javaPath`. Automatic discovery checks `JAVA_HOME` and then PATH.

![Guided NumPy example with an editable array, axis selector and local output](images/v1-playground.png)

**Run only code and interpreters you trust.** Execution requires Workspace Trust and initial confirmation. Each run starts a fresh process in a temporary folder on the extension host, including in remote workspaces. Your code runs with your permissions and can access files, credentials on disk and the network. The temporary folder is not a sandbox. Package installation uses pip in the selected environment and requires separate approval.

**Stop** requests process tree termination. Runs time out after 10 seconds by default (`code-insights.playgroundTimeout`). Combined console output is capped at 256 KB and the PNG preview at 3 MB. Background processes that detach may survive. There is no memory or disk quota.

**Execution history** stores code, status and timing in VS Code workspace storage, independent of sign-in. It excludes standard input, console output and images. The limits are 20 entries per function, 100 overall and 1 MB per workspace. Restore a snippet and press Run to retry. Use **Code Insights: Clear Playground History** to erase saved runs or disable `code-insights.playgroundHistory` to opt out.

## Ask AI

Open an insight and select **Ask AI**. Only AI features require a Google account. Sign in through your browser, then paste the one-time code back into the VS Code prompt. No workspace `.env` file is required.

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

Choose **New** for a fresh chat, **Temporary** for a memory-only thread, or **Branch here** at a completed answer to continue from that checkpoint. **Regenerate** creates a branch so the original stays available. Long chats automatically use recent turns and short excerpts of earlier messages. Select **Compact context** in the conversation menu to shorten the context sooner. The excerpts can omit details.

## Privacy and controls

- Searches, favorites, recent lookups and static explanations work locally. Turn off `code-insights.aiEnabled` for offline-only use. Other settings control hover detail, warnings and recent lookups.
- API keys and the session credential are kept in VS Code SecretStorage. Each provider key is associated with the signed-in Google account on this profile. The extension does not automatically send editor text. Only send information you intend to share.
- A personal key goes to its configured provider. Code Insights checks the account session separately. Hosted chat sends your question, limited conversation history and optional function reference to the Code Insights service. If a provider is unavailable, the same context may go to another configured provider. Free defaults to Gemini and Groq. Plus can also use OpenRouter, OpenAI and Anthropic. Start a new chat to exclude earlier turns.
- Hosted usage is measured on the server. LangSmith receives model, timing, turn count and success information. Prompt and reply text are excluded from those traces.
- Account and subscription notices use your verified Google email. Razorpay handles payments. The account service stores an account identifier derived from Google, email, sessions, usage and the Razorpay subscription reference. Deleting the account leaves the current month's usage record in place through reset and cleanup.
- Saved chats are local JSON files in extension storage, organized by account. They stay on this device and expire after 30 days of inactivity when history is next read. Temporary chats are cleared when the panel closes. Delete local chats or keys separately before deleting your account. Existing v0.4 history can be imported from the History menu.

## Troubleshooting

Use VS Code desktop 1.107 or newer. Open a file in **Python** or **Java** language mode and hover over the name of a supported call. Run **Code Insights: Check Setup** to validate the packaged references. Check that editor hover is enabled. If the AI service is unavailable, the local library remains usable.

[Privacy and service policies](https://lenex.dev/policies/) · [Report an issue](https://github.com/ShailPatel27/Code-Insights/issues) · [Lenex](https://lenex.dev) · [MIT license](LICENSE)
