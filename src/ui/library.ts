import * as vscode from 'vscode';
import { search, type Hit } from '../data/search';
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
    const picker = vscode.window.createQuickPick<Hit>();
    picker.title = title;
    picker.placeholder = 'Search a name or task, like “remove duplicates from a list”';
    const manage = '$(cloud-download) Manage Libraries';
    const packs = this.manager.packs;
    const available = (name: string) => !!packs.find(name);
    const recent = [...this.list('favorites').slice(0, 10), ...this.list('recent')];
    let tick: NodeJS.Timeout | undefined;
    let generation = 0;
    let closed = false;
    let loading = true;
    const refresh = (delay = 0) => {
      if (closed) {
        return;
      }
      clearTimeout(tick);
      const rev = ++generation;
      picker.busy = true;
      const cancelled = () => closed || rev !== generation;
      tick = setTimeout(async () => {
        const hits = await search(this.catalog.index, picker.value, exclude, available, cancelled, recent);
        if (cancelled()) {
          return;
        }
        picker.items = [
          ...hits,
          { label: manage, description: 'Download or update documentation', alwaysShow: true },
        ];
        picker.busy = loading;
      }, delay);
    };
    const selection = new Promise<string | undefined>((resolve) => {
      picker.onDidChangeValue(() => {
        picker.items = [];
        refresh(80);
      });
      picker.onDidAccept(() => {
        if (picker.selectedItems[0]) {
          resolve(picker.selectedItems[0].label);
        }
      });
      picker.onDidHide(() => resolve(undefined));
    });
    picker.show();
    refresh();
    // Read cached packs incrementally so the input stays usable during a cold search.
    const load = async () => {
      for (const { id } of packs.list) {
        if (closed) {
          return;
        }
        if (!this.catalog.loaded(id) && packs.installed(id)) {
          packs.load(id);
          await new Promise<void>((resolve) => setImmediate(resolve));
        }
      }
      loading = false;
      refresh();
    };
    void load();
    const selected = await selection;
    closed = true;
    clearTimeout(tick);
    picker.dispose();
    if (selected === manage) {
      await this.manager.manage();
      return this.pick(exclude, title);
    }
    return selected && (await this.manager.ensure(selected)) ? selected : undefined;
  }
}
