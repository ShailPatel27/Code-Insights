# Code Insights 1.0.0

## From a hover to a working example

Hover over a call and choose **Learn More**, **Test**, **Compare** or **Ask AI**. Your code stays visible while the insight opens on the right. The Library on the left keeps your favorites and recent lookups together.

Try it with a common Python mistake.

```python
items = [3, 1, 2]
result = items.sort()
```

Hover over **sort** to see why the assignment stores `None`. Compare it with `sorted`, then use **Quick Fix** if you want a sorted copy.

## Learn and experiment offline

- Search **505 references** covering Python, seven standard library modules, NumPy, pandas, Matplotlib and five Java methods. Each entry includes an example, return information and notes on behavior.
- Inspect nested calls and common Python import aliases. Assigning the result of a known in-place operation now triggers a warning.
- Edit an example in **Test** or try one of **219 guided Python examples**. Change an input, inspect the generated code and run it when ready. You can view output, preview Matplotlib plots and restore earlier experiments.
- Try `Math.abs`, `Math.max`, `Math.sqrt`, `Integer.parseInt` or `System.out.println` in a Java file.

Reading and comparing references requires no account or interpreter. Running a snippet requires a trusted workspace, your approval and a local Python interpreter or JDK 11+. Snippets run with your permissions. Review the code before running it.

## Ask AI on your terms

Google sign-in is required only for Ask AI and account features. Review code and output before sending a question. You can branch from an answer, compact the conversation or start a temporary chat. Saved chats stay on the device, separated by account, and expire after 30 days of inactivity.

- **Free** includes 10 hosted answers per UTC calendar month.
- **Plus** includes 1,000 hosted answers per UTC calendar month. Your first upgrade of the month starts with the full allowance, even after all 10 Free answers. Rejoining in the same month keeps the remaining Plus balance.
- **Personal keys** use your OpenAI, Gemini, Anthropic or compatible provider account and billing. These requests leave the hosted allowance untouched.

See [billing and availability](https://lenex.dev/billing/) and [privacy, cancellations and refunds](https://lenex.dev/policies/).

## Upgrading from 0.4

Sign in to use Ask AI. Choose **Import v0.4 chats** in History to copy eligible conversations to your local account history. Use **Code Insights: Configure Ask AI** to add a personal key. Workspace environment files are no longer needed.

Run **Code Insights: Check Setup** to confirm that the installed catalog loads. If a reference is missing or a call is detected incorrectly, [report an issue](https://github.com/ShailPatel27/Code-Insights/issues) with a minimal example and your VS Code version. Remove keys and private code before sharing.
