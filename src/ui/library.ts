import * as vscode from 'vscode';
import type { Catalog } from '../data/insightsLoader';

type Node = { label: string; key?: string; children?: Node[]; icon?: string };
export class Library implements vscode.TreeDataProvider<Node> {
  private readonly changes = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changes.event;
  constructor(
    private ctx: vscode.ExtensionContext,
    readonly catalog: Catalog,
  ) {
    ctx.subscriptions.push(
      this.changes,
      vscode.window.registerTreeDataProvider('code-insights.library', this),
    );
  }
  private list(name: string) {
    return this.ctx.globalState.get<string[]>(name, []).filter((key) => this.catalog.index.has(key));
  }
  favorite(key: string) {
    return this.list('favorites').includes(key);
  }
  async toggle(key: string) {
    const keys = this.list('favorites');
    await this.ctx.globalState.update(
      'favorites',
      keys.includes(key) ? keys.filter((k) => k !== key) : [key, ...keys],
    );
    this.changes.fire();
  }
  async remember(key?: string) {
    if (key && !vscode.workspace.getConfiguration('code-insights').get('history')) {
      return;
    }
    await this.ctx.globalState.update(
      'recent',
      key ? [key, ...this.list('recent').filter((k) => k !== key)].slice(0, 15) : [],
    );
    this.changes.fire();
  }
  getTreeItem(node: Node) {
    const item = new vscode.TreeItem(
      node.label,
      node.children ? vscode.TreeItemCollapsibleState.Collapsed : vscode.TreeItemCollapsibleState.None,
    );
    if (node.children) {
      item.description = String(node.children.reduce((n, x) => n + (x.children?.length ?? 1), 0));
    }
    item.iconPath = new vscode.ThemeIcon(
      node.icon ?? (node.key && this.favorite(node.key) ? 'star-full' : 'symbol-method'),
    );
    if (node.key) {
      item.contextValue = 'insight';
      item.command = { command: 'code-insights.open', title: 'Learn More', arguments: [node.key] };
      item.tooltip = node.key;
    }
    return item;
  }
  getChildren(parent?: Node): Node[] {
    if (parent) {
      return parent.children ?? [];
    }
    const nodes: Node[] = [];
    for (const [key, label, icon] of [
      ['favorites', 'Favorites', 'star-full'],
      ['recent', 'Recently opened', 'history'],
    ]) {
      const keys = this.list(key);
      if (keys.length) {
        nodes.push({ label, icon, children: keys.map((k) => ({ key: k, label: k })) });
      }
    }
    const libraries = new Map<string, Map<string, Node[]>>();
    for (const [key, meta] of this.catalog.index) {
      const library = meta.language === 'python' ? meta.library : meta.language + '.' + meta.library;
      if (!libraries.has(library)) {
        libraries.set(library, new Map());
      }
      const groups = libraries.get(library)!;
      if (!groups.has(meta.group)) {
        groups.set(meta.group, []);
      }
      groups.get(meta.group)!.push({ label: meta.name, key });
    }
    for (const [name, groups] of libraries) {
      nodes.push({
        label:
          (
            {
              base_python: 'Python',
              'java.lang': 'Java · java.lang',
              numpy: 'NumPy',
              torch: 'PyTorch',
              tensorflow: 'TensorFlow',
              keras: 'Keras',
              matplotlib: 'Matplotlib',
              seaborn: 'Seaborn',
              sklearn: 'scikit-learn',
              mediapipe: 'MediaPipe',
              cv2: 'OpenCV',
              ultralytics: 'Ultralytics',
              langchain: 'LangChain',
              langchain_core: 'LangChain Core',
              langgraph: 'LangGraph',
              langgraph_sdk: 'LangGraph SDK',
              langsmith: 'LangSmith',
              pydantic: 'Pydantic',
              pydantic_core: 'Pydantic Core',
              pydantic_settings: 'Pydantic Settings',
              starlette: 'Starlette',
              fastapi: 'FastAPI',
              streamlit: 'Streamlit',
              django: 'Django',
            } as Record<string, string>
          )[name] ?? name,
        icon: 'library',
        children: [...groups].map(([group, children]) => ({
          label: group.replaceAll('_', ' '),
          icon: 'folder',
          children,
        })),
      });
    }
    return nodes;
  }
  async pick(exclude?: string, title = 'Search Code Insights') {
    const options = [...this.catalog.index]
      .filter(([key]) => key !== exclude)
      .map(([key, meta]) => ({
        label: key,
        description:
          meta.language +
          ' / ' +
          (meta.library === 'torch' ? 'PyTorch / ' : '') + meta.group +
          '  ' +
          key
            .replace(/^mediapipe\./, 'mp.')
            .replace(/^seaborn\.objects\./, 'so.')
            .replace(/^seaborn\./, 'sns.')
            .replace(/^tensorflow\./, 'tf.')
            .replace(/^keras\./, 'tf.keras.')
            .replace(/^numpy\./, 'np.')
            .replace(/^pandas\./, 'pd.')
            .replace(/^matplotlib\.pyplot\./, 'plt.'),
      }));
    return (
      await vscode.window.showQuickPick(options, {
        title,
        matchOnDescription: true,
        placeHolder: 'Try sorted, np.zeros, DataFrame or Math.sqrt',
      })
    )?.label;
  }
}
