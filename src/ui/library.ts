import * as vscode from 'vscode';
import type { PackManager } from './packManager';
import type { Catalog } from '../data/insightsLoader';

type Node = {
  pack?: string;
  count?: number;
  manage?: boolean;
  label: string;
  key?: string;
  children?: Node[];
  icon?: string;
};
export class Library implements vscode.TreeDataProvider<Node> {
  private readonly changes = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changes.event;
  constructor(
    private ctx: vscode.ExtensionContext,
    readonly catalog: Catalog,
    readonly manager: PackManager,
    changed: vscode.Event<void>,
  ) {
    ctx.subscriptions.push(
      this.changes,
      changed(() => this.changes.fire()),
      vscode.window.registerTreeDataProvider('code-insights.library', this),
    );
  }
  private list(name: string) {
    return this.ctx.globalState.get<string[]>(name, []);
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
      node.children || node.pack
        ? vscode.TreeItemCollapsibleState.Collapsed
        : vscode.TreeItemCollapsibleState.None,
    );
    if (node.manage) {
      item.command = { command: 'code-insights.manageLibraries', title: 'Manage Libraries' };
    }
    if (node.pack) {
      item.description = String(node.count);
    }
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
    if (parent?.pack) {
      const { packs } = this.manager;
      if (packs.find(parent.pack) && !packs.load(parent.pack)) {
        return [{ label: 'Repair in Manage Libraries', manage: true }];
      }
      const groups = new Map<string, Node[]>();
      for (const [key, meta] of this.catalog.index) {
        const id = meta.language === 'python' ? meta.library : meta.language + '.' + meta.library;
        if (id !== parent.pack) {
          continue;
        }
        if (!groups.has(meta.group)) {
          groups.set(meta.group, []);
        }
        groups.get(meta.group)!.push({ label: meta.name, key });
      }
      return [...groups].map(([group, children]) => ({
        label: group.replaceAll('_', ' '),
        icon: 'folder',
        children,
      }));
    }
    if (parent) {
      return parent.children ?? [];
    }
    const nodes: Node[] = [{ label: 'Manage Libraries', icon: 'cloud-download', manage: true }];
    for (const [key, label, icon] of [
      ['favorites', 'Favorites', 'star-full'],
      ['recent', 'Recently opened', 'history'],
    ]) {
      const keys = this.list(key);
      if (keys.length) {
        nodes.push({ label, icon, children: keys.map((k) => ({ key: k, label: k })) });
      }
    }
    const libraries = new Map<string, number>();
    for (const meta of this.catalog.index.values()) {
      const id = meta.language === 'python' ? meta.library : meta.language + '.' + meta.library;
      libraries.set(id, (libraries.get(id) || 0) + 1);
    }
    for (const { id, count } of this.manager.packs.list) {
      if (!libraries.has(id) && this.manager.packs.installed(id)) {
        libraries.set(id, count);
      }
    }
    for (const [name, count] of libraries) {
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
              requests: 'Requests',
              httpx: 'HTTPX',
              dotenv: 'python-dotenv',
              yaml: 'PyYAML',
              google_genai: 'Google Gen AI',
              ollama: 'Ollama',
              bs4: 'Beautiful Soup',
              xlsxwriter: 'XlsxWriter',
              PIL: 'Pillow',
              scipy: 'SciPy',
              polars: 'Polars',
              plotly: 'Plotly',
              xgboost: 'XGBoost',
              lightgbm: 'LightGBM',
              catboost: 'CatBoost',
              transformers: 'Transformers',
              datasets: 'Datasets',
              pymongo: 'PyMongo',
              redis: 'Redis',
              bson: 'BSON',
              gridfs: 'GridFS',
              selenium: 'Selenium',
              playwright: 'Playwright',
              sympy: 'SymPy',
              networkx: 'NetworkX',
              tkinter: 'Tkinter',
              customtkinter: 'CustomTkinter',
              pygame: 'Pygame',
              boto3: 'Boto3',
              torchvision: 'TorchVision',
              torchaudio: 'TorchAudio',
              rich: 'Rich',
              click: 'Click',
              typer: 'Typer',
              concurrent: 'concurrent.futures',
              sentence_transformers: 'Sentence Transformers',
              openai: 'OpenAI',
              anthropic: 'Anthropic',
              sqlalchemy: 'SQLAlchemy',
              sqlite3: 'SQLite3',
              psycopg: 'Psycopg 3',
              flask: 'Flask',
              jinja2: 'Jinja2',
            } as Record<string, string>
          )[name] ?? name,
        icon: 'library',
        pack: name,
        count,
      });
    }
    return nodes;
  }
  async pick(exclude?: string, title = 'Search Code Insights'): Promise<string | undefined> {
    for (const { id } of this.manager.packs.list) {
      this.manager.packs.load(id);
    }
    const options = [...this.catalog.index]
      .filter(([key]) => key !== exclude)
      .map(([key, meta]) => ({
        label: key,
        description:
          meta.language +
          ' / ' +
          (meta.library === 'torch' ? 'PyTorch / ' : '') +
          meta.group +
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
    const manage = '$(cloud-download) Manage Libraries';
    options.unshift({ label: manage, description: 'Download more documentation packs' });
    const selected = (
      await vscode.window.showQuickPick(options, {
        title,
        matchOnDescription: true,
        placeHolder: 'Try sorted, np.zeros, DataFrame or Math.sqrt',
      })
    )?.label;
    if (selected === manage) {
      await this.manager.manage();
      return this.pick(exclude, title);
    }
    return selected;
  }
}
