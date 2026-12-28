# Code Insights

**What does this call return? Does it change my data?** Hover over a supported Python or Java call for the answer, then open a working example beside your code. The library, comparisons and playground work without signing in.

In the hover, choose **Learn More** to open the right sidebar. To compare two ways of counting items, hover over `Counter`, choose **Compare** and search for `list.count`.

![Hovering over Counter in VS Code with collections.Counter and list.count side by side in the Compare tab](https://raw.githubusercontent.com/ShailPatel27/Code-Insights/38fa7e9b58661571108026e4d4b750333540746d/images/v1-hover.png)

## Try it in a Python file

```python
scores = [8, 3, 5]
ranked = scores.sort()
print(ranked)  # None
```

1. Hover over `sort`. Code Insights explains why the original list changed and the assignment stored `None`.
2. Choose **Compare** and search for `sorted` to see the two calls side by side.
3. Choose **Test** to edit a separate example. Your source file stays untouched.
4. If you want to keep the original order, use **Quick Fix** on the warning to switch to `ranked = sorted(scores)`.

![Learn shows that list.sort changes the original list and returns None](https://raw.githubusercontent.com/ShailPatel27/Code-Insights/74b107193d19e7091546dcdda355289ce608440b/images/v1-learn.png)

## Explore 505 offline references

Open the **Code Insights** icon in the Activity Bar or run **Code Insights: Search Functions**. The Library keeps favorites and recent lookups on the left. The Insight view opens on the right.

| Explore | Try |
| --- | --- |
| Python built-ins and methods | `enumerate`, `zip`, `str.split`, `dict.get` |
| Standard library | `Counter.most_common`, `Path.with_suffix`, `re.findall` |
| NumPy, pandas and Matplotlib | `np.mean`, `DataFrame.groupby`, `plt.bar` |
| Java | `Math.abs`, `Math.max`, `Math.sqrt`, `Integer.parseInt`, `System.out.println` |

The catalog covers 500 Python references and five Java methods. The Python parser recognizes nested calls, common import aliases and many chained calls. Dynamic types can make detection uncertain. Search the Library directly when a hover is missing.

## Change an input and see the result

Open `numpy.mean` and choose **Test → Guided**. Change the axis for a two-dimensional array and run the example again. Switch to **Code** to edit the generated snippet.

The playground includes **219 guided Python examples**, standard input, plot previews and local run history. You can also edit any of the 505 examples directly.

![The guided NumPy playground shows how axis and keepdims affect the mean of an array](https://raw.githubusercontent.com/ShailPatel27/Code-Insights/74b107193d19e7091546dcdda355289ce608440b/images/v1-playground.png)

**Run only code you trust.** Execution requires a trusted workspace and your approval. Snippets run with your permissions in a temporary directory on the extension host. They can access files and the network. Review any AI suggestion before running it.

## Optional Ask AI

Ask about the current function, or review the code and output from a run before sending a debugging question. Start a temporary chat or branch from a previous answer to try another approach.

![Ask AI explains why sort returns None and shows how to keep a sorted copy](https://raw.githubusercontent.com/ShailPatel27/Code-Insights/74b107193d19e7091546dcdda355289ce608440b/images/v1-chat.png)

Google sign-in is required for AI and account features. Choose your provider with **Code Insights: Configure Ask AI**.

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
