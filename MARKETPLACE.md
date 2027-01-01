# Code Insights

**What does this call return? Does it change my data?** Hover over a supported Python or Java call for the answer, then open a working example beside your code. The library, comparisons and playground work without signing in.

In the hover, choose **Learn More** to open the right sidebar. To compare two ways of counting items, hover over `Counter`, choose **Compare**, select `list.count` under **Comparing to** and click **Compare functions**.

![Hovering over Counter in VS Code with collections.Counter and list.count side by side in the Compare tab](https://raw.githubusercontent.com/ShailPatel27/Code-Insights/38fa7e9b58661571108026e4d4b750333540746d/images/v1-hover.png)

## Find a function by task

Open **Code Insights: Search Functions** and type `remove duplicates from a list` or `combine dataframes on a common column`. Search uses local names, aliases and a curated set of task phrases. Results are limited to 100 at a time. Keep typing to narrow them down. Selecting a suggestion for a missing pack asks before downloading it.

In **Learn**, expand an example to see the code and any expected output. Parameter notes show defaults, guided choices and help for common arguments where available. In trusted workspaces, Code Insights looks for local package metadata near the selected playground interpreter or its default candidate. This does not run Python. Some environments, including remote notebook kernels, may differ from the detected environment.

Open **Code Insights: Getting Started** for a walkthrough, or **Code Insights: What's New** for release highlights. In a Python or Java editor, press **Ctrl+K** and then **Alt+S** for search. On macOS use **Cmd+K** and then **Option+S**. Replace S with **I** for Insight, **T** for Test, **C** for Compare or **A** for Ask AI.

## Try it in a Python file

```python
scores = [8, 3, 5]
ranked = scores.sort()
print(ranked)  # None
```

1. Hover over `sort`. Code Insights explains why the original list changed and the assignment stored `None`.
2. Choose **Compare**, select `sorted` under **Comparing to** and click **Compare functions**. Use **Compare something else** to edit either selection.
3. Choose **Test** to edit a separate example. Your source file stays untouched.
4. If you want to keep the original order, use **Quick Fix** on the warning to switch to `ranked = sorted(scores)`.

![Learn shows that list.sort changes the original list and returns None](https://raw.githubusercontent.com/ShailPatel27/Code-Insights/74b107193d19e7091546dcdda355289ce608440b/images/v1-learn.png)

## Explore 456,638 references

Search 118 Python libraries and modules plus eight Java methods. Each reference includes an example. **Inspect API** examples let you examine a signature, type or method without performing the operation.

**7,205 references work offline immediately.** These cover Python built-ins, supported standard-library modules and eight Java methods. **72 optional packs** add another 449,433 references.

In trusted workspaces, opening Python files or notebook cells with recognized imports downloads the matching documentation packs from `catalog.lenex.dev`. Requests identify libraries and their pack versions. Source code stays on the extension host. The first download needs a connection. Cached documentation works offline without signing in.

Try `import pandas as pd` in one Python notebook cell, then hover over `DataFrame` in `pd.DataFrame()` in a later cell. Code Insights follows imports and assignments in document order, even before you run the cells.

Open **Code Insights: Manage Libraries** from the Command Palette or the Library view to download individual packs, download all, check for updates, update, reinstall or remove them. The status bar shows downloads in progress. You can stop a bulk download after the current pack. Removal pauses automatic downloads for that library until you reinstall it manually. Documentation packs do not install Python packages or run examples.

Disable `code-insights.autoDownloadLibraries` to choose every download yourself. Optional startup checks (`code-insights.checkLibraryUpdates`) are off by default. Use **Check for updates** in Manage Libraries to discover new packs between extension releases.

Open the **Code Insights** icon in the Activity Bar or run **Code Insights: Search Functions**. The Library keeps favorites and recent lookups on the left. The Insight view opens on the right.

| Explore | Try |
| --- | --- |
| Python built-ins and methods | `enumerate`, `zip`, `str.split`, `dict.get` |
| Standard library | `random.sample`, `Counter.most_common`, `Path.with_suffix`, `re.findall` |
| Paths and files | `os.path.join`, `os.stat`, `DirEntry.is_file` |
| Async Python | `asyncio.gather`, `TaskGroup.create_task`, `Queue.get` |
| Web and databases | Requests, HTTPX, Flask, SQLAlchemy, PyMongo, Redis |
| Data and scientific computing | SciPy, Polars, SymPy, Plotly, statsmodels |
| AI and cloud | Boto3, Transformers, OpenAI, Anthropic, Google Gen AI, Ollama |
| Desktop and automation | PyQt6, Tkinter, Pygame, Playwright, Selenium |
| Django | `models.CharField`, `QuerySet.filter`, `forms.Form.is_valid`, `path` |
| psycopg2 | `connect`, `cursor.execute`, `sql.Identifier`, `extras.execute_values` |
| Streamlit | `st.button`, `st.sidebar.selectbox`, `st.session_state`, `AppTest.run` |
| FastAPI | `FastAPI.get`, `APIRouter.post`, `Depends`, `Query` |
| typing | `TypedDict`, `TypeVar`, `get_type_hints` |
| Starlette | `Route`, `Request.json`, `TestClient.websocket_connect` |
| Pydantic, Core and Settings | `BaseModel.model_validate`, `field_validator`, `TypeAdapter.dump_json` |
| LangSmith | `traceable`, `RunTree.add_metadata`, `Client.list_runs` |
| LangGraph and LangGraph SDK | `StateGraph.compile`, `interrupt`, `InMemorySaver.get` |
| LangChain and LangChain Core | `create_agent`, `ChatPromptTemplate.from_messages`, `RunnableLambda.invoke` |
| Ultralytics | `YOLO.predict`, `Results.plot`, `Boxes.xyxy` |
| OpenCV | `cv2.resize`, `cv2.Canny`, `cv2.ORB_create` |
| MediaPipe | `mp.Image`, `HandLandmarker.detect`, `AudioData.create_from_array` |
| scikit-learn | `train_test_split`, `StandardScaler.fit_transform`, `LinearRegression.predict` |
| Seaborn | `sns.scatterplot`, `FacetGrid.map`, `so.Plot.add` |
| Keras | `layers.Dense`, `Model.fit`, `ops.ones` |
| TensorFlow | `tf.constant`, `tf.GradientTape`, `Dataset.batch` |
| PyTorch | `torch.tensor`, `nn.Linear`, `Tensor.backward` |
| NumPy, pandas and Matplotlib | `np.mean`, `DataFrame.groupby`, `plt.bar` |
| Java | `Math.abs`, `Math.max`, `Math.min`, `Math.round`, `Math.sqrt`, `Integer.parseInt`, `Double.parseDouble`, `System.out.println` |

Matplotlib and PyTorch include inherited methods under each documented class.

The catalog covers 456,630 Python references and eight Java methods. The Python parser recognizes nested calls, common import aliases and many chained calls. Dynamic types can make detection uncertain. Search the Library directly when a hover is missing.

## Change an input and see the result

Open `numpy.mean` and choose **Test → Guided**. Change the axis for a two-dimensional array and run the example again. Switch to **Code** to edit the generated snippet.

The playground includes **17,289 guided Python examples**, standard input, plot previews and local run history. You can also edit any of the 456,638 examples directly.

![The guided NumPy playground shows how axis and keepdims affect the mean of an array](https://raw.githubusercontent.com/ShailPatel27/Code-Insights/74b107193d19e7091546dcdda355289ce608440b/images/v1-playground.png)

**Run only code you trust.** Execution requires a trusted workspace and your approval. Snippets run with your permissions in a temporary directory on the extension host. They can access files and the network. Review any AI suggestion before running it.

## Optional Ask AI

Ask about the current function, or review the code and output from a run before sending a debugging question. Start a temporary chat or branch from a previous answer to try another approach.

![Ask AI explains why sort returns None and shows how to keep a sorted copy](https://raw.githubusercontent.com/ShailPatel27/Code-Insights/74b107193d19e7091546dcdda355289ce608440b/images/v1-chat.png)

Google sign-in is required for AI and account features. Choose **Continue in VS Code** in your browser to finish automatically, or use **Copy code** and paste it into the original VS Code window. Choose your provider with **Code Insights: Configure Ask AI**.

| Option | Usage |
| --- | --- |
| Free | 10 hosted answers per UTC calendar month |
| Plus | 1,000 hosted answers per UTC calendar month. Your first upgrade that month starts with all 1,000. |
| Personal API key | OpenAI, Gemini, Anthropic or an OpenAI-compatible endpoint. Your provider bills you directly. Hosted credits stay untouched. |

In India, Plus costs ₹465 monthly or ₹4,185 yearly and renews automatically unless cancelled. Check [pricing and availability](https://lenex.dev/billing/) for your region. [Review cancellation and refund terms](https://lenex.dev/policies/#refunds).

### Your data

- Reference lookups work locally. Disable `code-insights.aiEnabled` to hide AI features.
- VS Code SecretStorage holds your session and personal API keys. Saved chats stay on this device, separated by account, and expire after 30 days of inactivity.
- Hosted requests send your question and selected context to the Code Insights service and a configured model provider. A fallback provider may receive the same context. With a personal key, requests go directly to your chosen provider.
- Review the [privacy and service policies](https://lenex.dev/policies/) before sending sensitive information.

## Requirements and support

Use VS Code desktop 1.107 or later. Reading references requires no Python or Java installation. To run Python examples, select Python 3.8 or later and install the libraries used by the snippet. For Java, choose the `java` executable from JDK 11 or later.

Upgrading from 0.4? Sign in to Ask AI and select **Import v0.4 chats** in History to copy eligible conversations to your account on this device.

Run **Code Insights: Check Setup** to validate the installed catalog. [Report a problem](https://github.com/ShailPatel27/Code-Insights/issues) with a small example and your VS Code version. Remove personal information and API keys before sharing.
