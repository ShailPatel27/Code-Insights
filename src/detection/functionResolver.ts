import { analyzeJava } from './javaResolver';
import { parser } from '@lezer/python';
import type { SyntaxNode } from '@lezer/common';
import type { SymbolInfo } from '../data/insightsLoader';

export type Span = { from: number; to: number };
export type Match = Span & {
  key: string;
  warning?: Span & { replacement?: string };
};

type Scope = Map<string, string | undefined>;
const builtinCache = new WeakMap<ReadonlyMap<string, SymbolInfo>, Scope>();
const axes = 'matplotlib.axes.Axes';
const figure = 'matplotlib.figure.Figure';

function children(node: SyntaxNode) {
  const parts: SyntaxNode[] = [];
  for (let child = node.firstChild; child; child = child.nextSibling) {
    if (child.name !== 'Comment') {
      parts.push(child);
    }
  }
  return parts;
}

// One scope per notebook pass. Parse cells independently so syntax errors and
// source positions stay local, while imports and assignments carry forward.
type PythonState = { names?: Scope; factories?: Map<string, string> };
export function analyzeCells(cells: string[], index: ReadonlyMap<string, SymbolInfo>) {
  const state: PythonState = {};
  return cells.map((code) => analyze(code, index, 'python', state));
}

// Async Playwright also exposes synchronous locator builders and properties.
const playwrightAwaitables = new Set([
  'APIRequest.new_context', 'APIRequestContext.delete', 'APIRequestContext.fetch',
  'APIRequestContext.get', 'APIRequestContext.head', 'APIRequestContext.patch',
  'APIRequestContext.post', 'APIRequestContext.put', 'APIRequestContext.storage_state',
  'APIResponse.json', 'Browser.bind', 'Browser.new_browser_cdp_session',
  'Browser.new_context', 'Browser.new_page', 'BrowserContext.new_cdp_session',
  'BrowserContext.new_page', 'BrowserContext.storage_state', 'BrowserContext.wait_for_event',
  'BrowserType.connect', 'BrowserType.connect_over_cdp', 'BrowserType.launch',
  'BrowserType.launch_persistent_context', 'ChromiumBrowserContext.new_cdp_session', 'ChromiumBrowserContext.new_page',
  'ChromiumBrowserContext.storage_state', 'ChromiumBrowserContext.wait_for_event', 'ElementHandle.bounding_box',
  'ElementHandle.content_frame', 'ElementHandle.eval_on_selector', 'ElementHandle.eval_on_selector_all',
  'ElementHandle.evaluate', 'ElementHandle.evaluate_handle', 'ElementHandle.get_property',
  'ElementHandle.json_value', 'ElementHandle.owner_frame', 'ElementHandle.query_selector',
  'ElementHandle.wait_for_selector', 'Frame.add_script_tag', 'Frame.add_style_tag',
  'Frame.eval_on_selector', 'Frame.eval_on_selector_all', 'Frame.evaluate',
  'Frame.evaluate_handle', 'Frame.frame_element', 'Frame.goto',
  'Frame.query_selector', 'Frame.wait_for_function', 'Frame.wait_for_selector',
  'JSHandle.evaluate', 'JSHandle.evaluate_handle', 'JSHandle.get_property',
  'JSHandle.json_value', 'Locator.aria_snapshot_json', 'Locator.bounding_box',
  'Locator.element_handle', 'Locator.evaluate', 'Locator.evaluate_all',
  'Locator.evaluate_handle', 'Locator.normalize', 'Page.add_script_tag',
  'Page.add_style_tag', 'Page.aria_snapshot_json', 'Page.eval_on_selector',
  'Page.eval_on_selector_all', 'Page.evaluate', 'Page.evaluate_handle',
  'Page.go_back', 'Page.go_forward', 'Page.goto',
  'Page.opener', 'Page.pick_locator', 'Page.query_selector',
  'Page.reload', 'Page.wait_for_event', 'Page.wait_for_function',
  'Page.wait_for_selector', 'PlaywrightContextManager.start', 'Request.response',
  'Response.json', 'Route.fetch', 'WebSocket.wait_for_event',
  'Worker.evaluate', 'Worker.evaluate_handle',
]);

export function analyze(
  code: string, index: ReadonlyMap<string, SymbolInfo>, language = 'python', state: PythonState = {},
): Match[] {
  if (language === 'java') {
    return analyzeJava(code, index);
  }
  if (language !== 'python') {
    return [];
  }
  const matches: Match[] = [];
  const text = (node: SyntaxNode) => code.slice(node.from, node.to);
  let globals = builtinCache.get(index);
  if (!globals) {
    globals = new Map();
    for (const [key, meta] of index) {
      if (meta.library === 'base_python' && !key.includes('.')) {
        globals.set(key, key);
      }
    }
    builtinCache.set(index, globals);
  }
  const names = (state.names ??= new Map(globals));
  // These labels describe values returned by calls, not additional global functions.
  const factories = (state.factories ??= new Map<string, string>());
  const builtins = globals;
  function hasYield(node: SyntaxNode): boolean {
    if (['FunctionDefinition', 'ClassDefinition', 'LambdaExpression'].includes(node.name)) {
      return false;
    }
    return node.name === 'yield' || children(node).some(hasYield);
  }
  function libraryAlias(key: string) {
    if (key === 'pygame.mixer.music' || key.startsWith('pygame.mixer.music.')) {
      return key.replace(/^pygame\.mixer\.music/, 'pygame.mixer_music');
    }
    if (key === 'customtkinter.filedialog' || key.startsWith('customtkinter.filedialog.')) {
      return key.replace(/^customtkinter\./, 'tkinter.');
    }
    if (key.startsWith('statsmodels.api.')) {
      key = key.replace(/^statsmodels\.api\.(families|cov_struct)\b/, 'statsmodels.genmod.$1')
        .replace(/^statsmodels\.api\.(datasets|distributions|iolib|regression|robust|tools)\b/, 'statsmodels.$1')
        .replace(/^statsmodels\.api\.(duration|emplike|formula|gam|genmod|graphics|multivariate|nonparametric|stats|tsa)\b/, 'statsmodels.$1.api');
    }
    if (key.startsWith('statsmodels.tsa.api.')) {
      return key.replace(/^statsmodels\.tsa\.api\.(arima|filters|innovations|statespace)\b/, 'statsmodels.tsa.$1.api')
        .replace(/^statsmodels\.tsa\.api\.(stattools|tsatools)\b/, 'statsmodels.tsa.$1')
        .replace(/^statsmodels\.tsa\.api\.graphics\b/, 'statsmodels.graphics.tsaplots');
    }
    if (key.startsWith('sentence_transformers.') && !index.has(key)) {
      const current = key.replace(/^sentence_transformers\.models(?=\.|$)/, 'sentence_transformers.sentence_transformer.modules')
        .replace(/^sentence_transformers\.(losses|evaluation|readers)(?=\.|$)/, 'sentence_transformers.sentence_transformer.$1');
      if (current !== key) {return current;}
      const direct = key.replace(/^sentence_transformers\.(?:[a-z_]+\.)+([A-Z]\w*)$/, 'sentence_transformers.$1');
      if (index.has(direct)) {return direct;}
    }
    if (key.startsWith('datasets.') && !index.has(key)) {
      const direct = key.replace(/^datasets\.(?:arrow_dataset|dataset_dict|iterable_dataset|load|combine|features\.features)\./, 'datasets.');
      if (index.has(direct)) {return direct;}
    }
    if (key.startsWith('transformers.') && !index.has(key)) {
      const direct = key.replace(/^transformers\.(?:[a-z][\w]*\.)+([A-Z]\w*|pipeline)$/, 'transformers.$1');
      if (index.has(direct)) {return direct;}
    }
    if (/^plotly\.graph_objs(?:\.|$)/.test(key)) {return key.replace(/^plotly\.graph_objs/, 'plotly.graph_objects');}
    if (/^google\.genai(?:\.|$)/.test(key)) {return key.replace(/^google\.genai/, 'google_genai');}
    if (key.startsWith('mediapipe.tasks.python')) {
      return key.replace(/^mediapipe\.tasks\.python(?=\.|$)/, 'mediapipe.tasks')
        .replace(/^mediapipe\.tasks\.core\.base_options(?=\.|$)/, 'mediapipe.tasks')
        .replace(/^mediapipe\.tasks\.vision\.core\.image\./, 'mediapipe.');
    }
    if (key.startsWith('asyncio.') && !index.has(key)) {
      const direct = key.replace(/^asyncio\.(base_events|events|exceptions|futures|graph|locks|protocols|queues|runners|streams|subprocess|taskgroups|tasks|threads|timeouts|transports|unix_events|windows_events)\./, 'asyncio.');
      if (index.has(direct)) {return direct;}
    }
    if (key.startsWith('seaborn.') && !index.has(key)) {
      const direct = key.replace(/^seaborn\.(axisgrid|categorical|distributions|matrix|miscplot|palettes|rcmod|regression|relational|widgets)\./, 'seaborn.');
      if (index.has(direct)) {return direct;}
    }
    if (!key.startsWith('tensorflow.') || index.has(key)) {return key;}
    const modern = key.replace(/^tensorflow\.compat\.v[12]\./, 'tensorflow.');
    const shared = modern.replace(/^tensorflow\.keras\./, 'keras.');
    return index.has(shared) ? shared : modern;
  }
  function mongoChild(base: string): string | undefined {
    const match = /^pymongo\.(?:\w+\.)*(Async)?(MongoClient|Database|Collection)$/.exec(base);
    if (!match) {return;}
    const kind = match[2] === 'MongoClient' ? 'Database' : 'Collection';
    const path = match[1] ? 'pymongo.asynchronous.' : 'pymongo.';
    const key = path + kind.toLowerCase() + '.' + (match[1] ?? '') + kind;
    return index.has(key) ? key : undefined;
  }

  function member(base: string, name: string) {
    if (base === 'multiprocessing.context.BaseContext' && index.has('multiprocessing.' + name)) {
      return 'multiprocessing.' + name;
    }
    if (base === 'plotly' && name === 'graph_objs') {return 'plotly.graph_objects';}
    if (base === 'google' && name === 'genai') {return 'google_genai';}
    if (base === 'openai' && !index.has('openai.' + name) && index.get('openai.OpenAI.' + name)?.attribute)
      {return 'openai.OpenAI.' + name;}
    if (/^(openai|anthropic)\./.test(base)) {
      if (!index.has(base + '.' + name) && /^(with_raw_response|with_streaming_response)$/.test(name)) {
        const [sdk, client, ...rest] = base.split('.');
        const wrapped = [sdk, client, name, ...rest].join('.');
        if (index.has(wrapped)) {return wrapped;}
      }
      if (/^(openai|anthropic)\.types\./.test(base) && !index.has(base + '.' + name)) {
        const method = base.split('.')[0] + '.BaseModel.' + name;
        if (index.has(method)) {return method;}
      }
    }
    if (base.startsWith('pymongo.') && !name.startsWith('_') && !index.has(base + '.' + name)) {
      const child = mongoChild(base);
      if (child) {return child;}
    }
    if (base === '#session-maker') {base = 'sqlalchemy.orm.sessionmaker';}
    if (base === '#async-session-maker') {base = 'sqlalchemy.ext.asyncio.async_sessionmaker';}
    if (/^sqlalchemy\.(sql\.(expression\.|functions\.)?)?func$/.test(base) &&
        index.has('sqlalchemy.sql.functions.' + name)) {return 'sqlalchemy.sql.functions.' + name;}
    if (base === '#unittest-logs' && (name === 'records' || name === 'output')) {return 'unittest.TestCase.' + name;}
    if (base === 'unittest.defaultTestLoader') {base = 'unittest.TestLoader';}
    if ((base === 'tempfile.NamedTemporaryFile' || base === 'tempfile.TemporaryFile') &&
        !index.has(base + '.' + name) && index.has('file.' + name)) {return 'file.' + name;}
    if (/^(yaml|flask|jinja2|sqlalchemy|google_genai|ollama)\./.test(base) && !index.has(base + '.' + name)) {
      const alias = index.get(base)?.resultType;
      if (alias && /^(yaml|flask|jinja2|sqlalchemy|google_genai|ollama)\./.test(alias) && index.has(alias + '.' + name)) {return alias + '.' + name;}
    }
    if (base.startsWith('#wrapper:')) {return base.slice(9) + '.' + name;}
    if (base === '#enum-class' || base === '#flag-class') {
      if (name === '__members__') {return 'enum.EnumType.__members__';}
      if (name.startsWith('_') && index.has('enum.Enum.' + name)) {return 'enum.Enum.' + name;}
      return base === '#flag-class' ? '#flag-member' : '#enum-member';
    }
    if (base === '#flag-member') {return (index.has('enum.Flag.' + name) ? 'enum.Flag.' : 'enum.Enum.') + name;}
    if (base === '#enum-member') {return 'enum.Enum.' + name;}
    if (base === '#model:django.db.models.Model' && name === 'objects') {return 'django.db.models.Manager';}
    if (base === 'pygame.mixer' && name === 'music') {return 'pygame.mixer_music';}
    if (base === 'customtkinter' && name === 'filedialog') {return 'tkinter.filedialog';}
    if (base.startsWith('statsmodels.')) {
      const key = base + '.' + name;
      const alias = libraryAlias(key);
      if (alias !== key) {return alias;}
    }
    if (base.startsWith('#model:')) {base = base.slice(7);}
    if (base.startsWith('#ultra:')) {base = base.slice(7);}
    if (base.startsWith('#layer:')) {base = base.slice(7);}
    if (base.startsWith('#keras:')) {base = base.slice(7);}
    if (base.startsWith('datasets.') || base.startsWith('sentence_transformers.') || base.startsWith('transformers.') || base.startsWith('tensorflow.') || base.startsWith('seaborn.') || base.startsWith('asyncio.')) {
      const original = base + '.' + name;
      const alias = libraryAlias(original);
      if (alias !== original && index.has(alias)) {return alias;}
    }
    const info = index.get(base);
    if ((info?.library === 'cv2' || info?.library === 'ultralytics' || info?.library === 'langchain' || info?.library === 'langchain_core' || info?.library === 'langgraph' || info?.library === 'langgraph_sdk' || info?.library === 'langsmith' || info?.library === 'fastapi' || info?.library === 'streamlit' || info?.library === 'psycopg2' || info?.library === 'django' || info?.library === 'requests' || info?.library === 'httpx' || info?.library === 'dotenv' || info?.library.startsWith('pydantic')) && info.resultType?.startsWith(info.library + '.') &&
        !index.has(base + '.' + name) && index.has(info.resultType + '.' + name)) {
      return info.resultType + '.' + name;
    }
    if (info?.attribute && info.resultType && !index.has(base + '.' + name)) {base = info.resultType;}
    if (base === 're.error') {base = 're.PatternError';}
    if (base === 're.RegexFlag' && index.get('re.' + name)?.attribute) {return 're.' + name;}
    if (base.startsWith('pandas.')) {
      if (base === 'pandas.offsets') {return 'pandas.tseries.offsets.' + name;}
      if (base === 'pandas.Index.str') {return 'pandas.Series.str.' + name;}
    }
    if (base === 'numpy.ndarray' && ['T', 'mT', 'real', 'imag'].includes(name)) {return base;}
    if (base === 'numpy.ndarray' && name === 'dtype') {return 'numpy.dtype';}
    if (base === 'numpy.ndarray' && name === 'flat') {return 'numpy.flatiter';}
    if (base.startsWith('numpy.') && index.get(base)?.ufunc && index.has('numpy.ufunc.' + name)) {
      return 'numpy.ufunc.' + name;
    }
    if (base === axes && name === 'figure') {return figure;}
    if (base === axes && ['xaxis', 'yaxis'].includes(name)) {return 'matplotlib.axis.Axis';}
    if (base === 'matplotlib.pyplot' && name === 'style') {return 'matplotlib.style';}
    if (base === '#hf-generation') {
      if (index.has('transformers.GenerationMixin.' + name)) {return 'transformers.GenerationMixin.' + name;}
      base = 'transformers.PreTrainedModel';
    }
    if (index.get(base)?.bases && !index.has(base + '.' + name)) {
      for (const parent of index.get(base)?.bases ?? []) {
        if (index.has(parent + '.' + name)) {return parent + '.' + name;}
      }
    }
    if (base.startsWith('math.') && index.get(base)?.group === 'constants') {
      return 'float.' + name;
    }
    if (base === '#namedtuple-class' || base === '#namedtuple-instance') {
      return 'collections.namedtuple.' + name;
    }
    if (base === 'builtins') {
      return builtins.get(name);
    }
    const meta = index.get(base);
    if (meta?.library === 'sqlite3' && meta.group === 'exceptions' &&
        (name === 'sqlite_errorcode' || name === 'sqlite_errorname')) {return 'sqlite3.Error.' + name;}
    if (
      meta?.library === 'base_python' &&
      ['exceptions', 'warnings'].includes(meta.group) &&
      ['add_note', 'with_traceback'].includes(name)
    ) {
      return 'BaseException.' + name;
    }
    return base + '.' + name;
  }
  function isModel(key: string) {
    return /^pydantic(?:_settings)?\.(?:(?:v1|main|root_model|v1\.main)\.)?(?:BaseModel|RootModel|BaseSettings)$/.test(key);
  }
  function symbol(node: SyntaxNode | null, scope: Scope): string | undefined {
    if (!node) {
      return;
    }
    switch (node.name) {
      case 'VariableName':
        return scope.get(text(node));
      case 'Boolean':
        return 'bool';
      case 'ComprehensionExpression':
        return node.getChild('async') ? 'agen' : 'generator';
      case 'ArrayExpression':
      case 'ArrayComprehensionExpression':
        return 'list';
      case 'DictionaryExpression':
      case 'DictionaryComprehensionExpression':
        return 'dict';
      case 'SetExpression':
      case 'SetComprehensionExpression':
        return 'set';
      case 'TupleExpression':
        return 'tuple';
      case 'Number': {
        const literal = text(node);
        if (/j$/i.test(literal)) {
          return 'complex';
        }
        return /^0[xob]/i.test(literal) || !/[.e]/i.test(literal) ? 'int' : 'float';
      }
      case 'UnaryExpression':
        if (node.firstChild && /^[~-]$/.test(text(node.firstChild))) {
          const operand = symbol(node.lastChild, scope);
          if (operand === 'polars.Expr' || operand === 'polars.Series') {return operand;}
        }
        if (node.lastChild?.name === 'Number' && /^[+-]$/.test(text(node.firstChild!))) {
          return symbol(node.lastChild, scope);
        }
        return;
      case 'BinaryExpression': {
        const left = symbol(node.firstChild, scope);
        if ((left === 'polars.Expr' || left === 'polars.Series') && node.firstChild?.nextSibling &&
            /^(\+|-|\*|\/|\*\*|%|\/\/|&|\||\^|==|!=|<=?|>=?)$/.test(text(node.firstChild.nextSibling))) {
          return left;
        }
        if (left === '#flag-member' && node.firstChild?.nextSibling &&
            ['|', '&', '^'].includes(text(node.firstChild.nextSibling))) {return left;}
        if (left && /^(?:langchain(?:_core)?|langgraph)\./.test(left) && index.has(left + '.invoke') &&
            node.firstChild?.nextSibling && text(node.firstChild.nextSibling) === '|') {
          return 'langchain_core.runnables.RunnableSequence';
        }
        if (index.has('sympy.Expr') && node.firstChild?.nextSibling &&
            /^(\+|-|\*|\/|@|\*\*|%|\/\/)$/.test(text(node.firstChild.nextSibling))) {
          const sympyType = (type?: string) => {
            if (!type?.startsWith('sympy.')) {return;}
            const parents = index.get(type)?.bases;
            if (type === 'sympy.Matrix' || parents?.includes('sympy.MatrixBase')) {return 'sympy.Matrix';}
            if (type === 'sympy.Expr' || parents?.includes('sympy.Expr')) {return 'sympy.Expr';}
          };
          const leftType = sympyType(left);
          const rightType = sympyType(symbol(node.lastChild, scope));
          if (leftType || rightType) {return rightType === 'sympy.Matrix' ? rightType : leftType ?? rightType;}
        }
        if (left === 'torch.Tensor' && node.firstChild?.nextSibling &&
            /^(\+|-|\*|\/|@|\*\*|%|\/\/)$/.test(text(node.firstChild.nextSibling))) {
          return 'torch.Tensor';
        }
        if (left && /^pathlib\.(Pure)?(Windows|Posix)?Path$/.test(left) &&
            node.firstChild?.nextSibling && text(node.firstChild.nextSibling) === '/') {
          return left;
        }
        if (
          node.firstChild?.name === 'Number' &&
          node.lastChild?.name === 'Number' &&
          node.firstChild.nextSibling &&
          /^[+-]$/.test(text(node.firstChild.nextSibling)) &&
          [node.firstChild, node.lastChild].some((part) => /j$/i.test(text(part)))
        ) {
          return 'complex';
        }
        return;
      }
      case 'String':
        return /^(?:br?|rb)['"]/i.test(text(node)) ? 'bytes' : 'str';
      case 'FormatString':
        return 'str';
      case 'ParenthesizedExpression':
        return symbol(node.firstChild?.nextSibling ?? null, scope);
      case 'AwaitExpression': {
        const pending = symbol(node.lastChild, scope);
        return pending?.startsWith('#await:') ? pending.slice(7) : undefined;
      }
      case 'CallExpression': {
        const key = symbol(node.firstChild, scope);
        if (key === 'type' || key === 'base_python.type' ||
            (!scope.has('type') && node.firstChild && text(node.firstChild) === 'type')) {
          const instance = symbol(node.lastChild?.firstChild?.nextSibling ?? null, scope);
          if (instance?.startsWith('boto3.')) {return instance;}
        }
        if (!key) {
          return;
        }
        const args = text(node.lastChild ?? node);
        const awsFactory = /^boto3\.(?:(?:session\.)?Session\.)?(client|resource)$/.exec(key);
        if (awsFactory && node.lastChild) {
          const parts = children(node.lastChild);
          const keyword = parts.findIndex((part, i) =>
            part.name === 'VariableName' && text(part) === 'service_name' && parts[i + 1]?.name === 'AssignOp');
          const pos = keyword < 0 ? 1 : keyword + 2;
          const service = parts[pos]?.name === 'String' && [',', ')'].includes(parts[pos + 1]?.name)
            && /^(['"])([\w-]+)\1$/.exec(text(parts[pos]));
          if (service) {return 'boto3.' + awsFactory[1] + '.' + service[2].replace(/-/g, '_');}
        }
        if (key === 'concurrent.futures.as_completed') {return '#futures';}
        if (key === 'copy.copy' || key === 'copy.deepcopy' || key === 'copy.replace') {
          return symbol(node.lastChild?.firstChild?.nextSibling ?? null, scope);
        }
        if (key === 'decimal.localcontext') {return '#decimal-local';}
        if (key === 'playwright.sync_api.expect' || key === 'playwright.async_api.expect') {
          const actual = symbol(node.lastChild?.firstChild?.nextSibling ?? null, scope);
          if (actual && /^(Page|Locator|APIResponse)$/.test(actual.split('.').pop()!) &&
              actual.startsWith(key.slice(0, -6))) {return actual + 'Assertions';}
        }
        if (key.startsWith('aiohttp.')) {
          if (/^aiohttp\.(client\.)?ClientSession\.ws_connect$/.test(key)) {return '#await:aiohttp.ClientWebSocketResponse';}
          if (/^aiohttp\.(client\.)?ClientSession\.(request|get|put|delete|head|patch|post|options)$/.test(key)) {
            return '#await:aiohttp.ClientResponse';
          }
          if (key === 'aiohttp.request' || key === 'aiohttp.client.request') {return '#http-response-context';}
        }
        if (key.startsWith('websockets.')) {
          const factory = /^websockets\.(?:(asyncio|sync|legacy|trio)\.(client|server|router)\.)?(?:unix_)?(connect|serve|route)$/.exec(key);
          if (factory && index.has(key)) {
            const [, mode, , action] = factory;
            const client = action === 'connect';
            if (mode === 'trio') {return client ? '#trio-connect' : undefined;}
            const path = mode ? 'websockets.' + mode + (client ? '.client.' : '.server.') : 'websockets.';
            const type = mode === 'legacy' ? (client ? 'WebSocketClientProtocol' : 'WebSocketServer') :
              (client ? 'ClientConnection' : 'Server');
            return (mode === 'sync' ? '' : '#await:') + path + type;
          }
        }
        if (/^sympy\.(?:core\.(?:symbol\.)?)?symbols$/.test(key)) {
          if (/^\(\s*['"][A-Za-z_]\w*['"]\s*(?:,|\))/.test(args) && !/\b(seq|cls)\s*=/.test(args)) {return 'sympy.Symbol';}
          return;
        }
        if (key.startsWith('networkx.') && /\.(copy|subgraph|edge_subgraph|reverse)$/.test(key) &&
            node.firstChild?.name === 'MemberExpression') {
          const graph = symbol(node.firstChild.firstChild, scope);
          if (graph && /^networkx\.(Multi)?(Di)?Graph$/.test(graph)) {return graph;}
        }
        if (key === 'pygame.event.get' || key === 'pygame.fastevent.get') {return '#pygame-events';}
        if (key === 'threading.enumerate') {return '#threads';}
        if (key === 'datasets.load_dataset') {
          const parts = children(node.lastChild!);
          const option = (name: string) => {
            const i = parts.findIndex((p, j) => text(p) === name && parts[j + 1]?.name === 'AssignOp');
            return i >= 0 && parts[i + 2] ? text(parts[i + 2]) : undefined;
          };
          const streaming = option('streaming') === 'True';
          const split = option('split');
          if (split?.startsWith('[')) {return;}
          return 'datasets.' + (streaming ? 'IterableDataset' : 'Dataset') + (split && split !== 'None' ? '' : 'Dict');
        }
        if (key === 'asyncio.open_connection' || key === 'asyncio.open_unix_connection') {
          return '#await:#streams';
        }
        if (/^(google_genai|ollama)\..+\.model_(construct|validate|validate_json)$/.test(key)) {
          const model = key.slice(0, key.lastIndexOf('.'));
          if (index.get(model)?.resultType === model) {return model;}
        }
        if (key === '#session-maker') {return 'sqlalchemy.orm.Session';}
        if (key === '#async-session-maker') {return 'sqlalchemy.ext.asyncio.AsyncSession';}
        if (key === 'sqlalchemy.orm.sessionmaker') {return '#session-maker';}
        if (key === 'sqlalchemy.ext.asyncio.async_sessionmaker') {return '#async-session-maker';}
        if (key === 'pytest.raises' && index.has(key)) {return '#pytest-raises';}
        if (key.startsWith('#test:')) {return key.slice(6);}
        if (key === 'pytest.MonkeyPatch.context') {return 'pytest.MonkeyPatch';}
        if (key === 'unittest.TestCase.assertLogs') {return '#unittest-logs';}
        if (key === 'dataclasses.fields') {return '#dataclass-fields';}
        if (key === '#flag-class') {return '#flag-member';}
        if (key === '#enum-class') {return '#enum-member';}
        if (key.startsWith('#model:')) {return key.slice(7);}
        if (key.startsWith('#ultra:')) {return '#ultralytics-results';}
        const result = index.get(key)?.resultType;
        if (result && key.startsWith('playwright.async_api.') &&
            playwrightAwaitables.has(key.slice('playwright.async_api.'.length))) {return '#await:' + result;}
        if (/^transformers\.AutoModelFor(CausalLM|Seq2SeqLM|SpeechSeq2Seq|ImageTextToText|Vision2Seq)\.from_(config|pretrained)$/.test(key)) {
          return '#hf-generation';
        }
        if (key.startsWith('transformers.') && node.firstChild?.name === 'MemberExpression' &&
            /\.(from_pretrained|from_dict|from_json_file|eval|train|to|half|float|cuda|cpu)$/.test(key)) {
          const owner = symbol(node.firstChild.firstChild, scope);
          if (owner === '#hf-generation') {return owner;}
          if (owner?.startsWith('transformers.') && index.has(owner) && !owner.startsWith('transformers.Auto')) {return owner;}
        }
        if (/^(openai|anthropic)\.BaseModel\.model_(construct|validate|validate_json)$/.test(key)) {
          const model = symbol(node.firstChild?.firstChild ?? null, scope);
          if (model?.includes('.types.')) {return model;}
        }
        if (result && /^(ollama\.AsyncClient|google_genai\.\w+\.Async\w+)\./.test(key) &&
            key !== 'google_genai.chats.AsyncChats.create' && !index.get(key)?.attribute) {return '#await:' + result;}
        if (result && /^(openai\.AsyncOpenAI|anthropic\.AsyncAnthropic)\./.test(key) &&
            result.includes('.types.')) {return '#await:' + result;}
        if (result && /^sqlalchemy\.ext\.asyncio\.Async(Connection|Session)\.(execute|scalars|stream|stream_scalars)$/.test(key)) {return '#await:' + result;}
        if (result && (key === 'psycopg.AsyncConnection.connect' || key === 'psycopg.AsyncConnection.execute' ||
            /^psycopg\.Async\w*Cursor\.execute$/.test(key))) {return '#await:' + result;}
        if (result === 'httpx.Response' && key.startsWith('httpx.AsyncClient.')) {return '#await:' + result;}
        if (/^httpx\.(?:(?:Async)?Client\.)?stream$/.test(key) && index.has(key)) {return '#httpx-stream';}
        if (result?.startsWith('ultralytics.') &&
            index.get(result + '.__call__')?.resultType === '#ultralytics-results') {
          return '#ultra:' + result;
        }
        if (key.startsWith('#keras:')) {return 'tensorflow.Tensor';}
        if (key.startsWith('keras.') && index.get(key)?.resultType === key &&
            (key === 'keras.Layer' || index.get(key)?.bases?.includes('keras.Layer'))) {
          return '#keras:' + key;
        }
        if (key.startsWith('#layer:')) {
          const layer = key.slice(7);
          return index.get(layer + '.forward')?.resultType;
        }
        if (index.get(key)?.returnsSelf && node.firstChild?.name === 'MemberExpression') {
          return symbol(node.firstChild?.firstChild ?? null, scope);
        }
        if (result && (key.startsWith('torchvision.') || key.startsWith('torchaudio.')) &&
            index.get(result)?.bases?.includes('torch.nn.Module')) {
          return '#layer:' + result;
        }
        if (key.startsWith('torch.nn.') && index.get(key)?.bases?.includes('torch.nn.Module')) {
          return '#layer:' + key;
        }
        if (key === 'next' && symbol(node.lastChild?.firstChild?.nextSibling ?? null, scope) === '#matches') {
          return 're.Match';
        }
        if (/^pandas\.(DataFrame|Series)\.rolling$/.test(key) && /\bwin_type\s*=\s*['"]/.test(args)) {
          return 'pandas.api.typing.Window';
        }
        if (/^pandas\.read_(csv|table|fwf)$/.test(key) && /\b(chunksize\s*=\s*[1-9]|iterator\s*=\s*True)/.test(args)) {
          return 'pandas.io.parsers.TextFileReader';
        }
        if (
          key.startsWith('pandas.') &&
          /\b(?:inplace\s*=\s*True|chunksize\s*=|iterator\s*=\s*True|sheet_name\s*=\s*None)/.test(args)
        ) {
          return;
        }
        if (key === 'collections.namedtuple') {
          return '#namedtuple-class';
        }
        if (
          key === '#namedtuple-class' ||
          key === 'collections.namedtuple._make' ||
          key === 'collections.namedtuple._replace'
        ) {
          return '#namedtuple-instance';
        }
        return factories.get(key) ?? index.get(key)?.resultType;
      }
      case 'MemberExpression': {
        const base = symbol(node.firstChild, scope);
        if (!base) {
          return;
        }
        if (node.lastChild?.name === 'PropertyName') {
          return member(base, text(node.lastChild));
        }
        if (node.lastChild?.name === 'Subscript') {
          if ((base === 'polars.DataFrame' || base === 'polars.Series') && node.lastChild.getChild('Slice')) {return base;}
          if (!node.lastChild.getChild('Slice')) {
            if (base.startsWith('pymongo.') && !node.lastChild.getChild('Number')) {
              const child = mongoChild(base);
              if (child) {return child;}
            }
            if (base === 'datasets.DatasetDict') {return 'datasets.Dataset';}
            if (base === 'datasets.IterableDatasetDict') {return 'datasets.IterableDataset';}
            if (base === 'datasets.Dataset' && node.lastChild.getChild('String')) {return 'datasets.Column';}
            if (base === 'datasets.IterableDataset' && node.lastChild.getChild('String')) {return 'datasets.IterableColumn';}
            if (/^openpyxl\.(?:workbook\.(?:workbook\.)?)?Workbook$/.test(base)) {return 'openpyxl.worksheet.worksheet.Worksheet';}
            if ((base === 'openpyxl.worksheet.worksheet.Worksheet' || index.get(base)?.resultType === 'openpyxl.worksheet.worksheet.Worksheet') &&
                /^\[\s*['"]\$?[a-zA-Z]{1,3}\$?[1-9]\d*['"]\s*\]$/.test(text(node.lastChild)))
              {return 'openpyxl.cell.cell.Cell';}
            if (base === 'polars.DataFrame') {
              if (node.lastChild.getChild('String') && !node.lastChild.getChild(',')) {return 'polars.Series';}
              if (node.lastChild.getChild('ArrayExpression')) {return base;}
            }
            if (base === 'bs4.element.ResultSet' || base === 'bs4.ResultSet') {return 'bs4.element.Tag';}
            if (base === 'lxml.etree._Element' || base === 'lxml.html.HtmlElement') {return base;}
            if (base === 'google_genai.types.GenerateContentResponse.candidates') {return 'google_genai.types.Candidate';}
            if (base === 'google_genai.types.Content.parts') {return 'google_genai.types.Part';}
          }
          if (base === 'configparser.ConfigParser' || base === 'configparser.RawConfigParser') {return 'configparser.SectionProxy';}
          if (base === '#flag-class') {return '#flag-member';}
          if (base === '#enum-class') {return '#enum-member';}
          if (base === '#dataclass-fields' && !node.lastChild.getChild('Slice')) {return 'dataclasses.Field';}
          if (isModel(base) || base === 'pydantic.TypeAdapter') {return base;}
          if (base === 'tensorflow.Tensor') {return base;}
          if (base === '#ultralytics-results') {
            return node.lastChild.getChild('Slice') ? base : 'ultralytics.engine.results.Results';
          }
          if (base === 'torch.Tensor') {return base;}
          if (base === 'pathlib.Path.parents') {return 'pathlib.Path';}
          if (base === 'pathlib.PurePath.parents') {return 'pathlib.PurePath';}
          if (base === 'pandas.DataFrame' && node.lastChild.getChild('ArrayExpression')) {return base;}
          if (base === 'pandas.api.typing.DataFrameGroupBy' && node.lastChild.getChild('String')) {
            return 'pandas.api.typing.SeriesGroupBy';
          }
          if (base === '#axes') {return axes;}
          if (base === '#lines') {return 'matplotlib.lines.Line2D';}
          if (base === '#subplots') {
            const pos = text(node.lastChild);
            return pos === '[0]' ? figure : pos === '[1]' ? axes : undefined;
          }
        }
        if (
          node.lastChild?.getChild('Slice') &&
          [
            'bytes',
            'bytearray',
            'memoryview',
            'str',
            'list',
            'tuple',
            'range',
            'numpy.ndarray',
            'numpy.ma.MaskedArray',
            'collections.UserList',
            'collections.UserString',
          ].includes(base)
        ) {
          return base;
        }
        if (base === 'pandas.DataFrame' && node.lastChild?.getChild('String')) {
          return 'pandas.Series';
        }
        return;
      }
    }
  }
  const importedSymbols = new Map<string, string | undefined>();
  function imports(node: SyntaxNode, scope: Scope) {
    const parts = children(node);
    const i = parts.findIndex((n) => n.name === 'import');
    if (i < 0) {
      return;
    }
    const prefix = i ? parts.slice(1, i).map(text).join('') + '.' : '';
    const items = parts
      .slice(i + 1)
      .filter((n) => !['(', ')'].includes(n.name))
      .map(text)
      .join(' ');
    for (const item of items.split(',')) {
      const [raw, alias] = item.trim().split(/\s+as\s+/);
      const name = raw.replace(/\s/g, '');
      if (!name || name === '*') {
        continue;
      }
      const local = alias ?? name.split('.')[0];
      scope.set(
        local,
        prefix === 'builtins.' ? builtins.get(name) : libraryAlias(prefix ? prefix + name : alias ? name : local),
      );
      if (prefix === 'openai.' && !index.has(prefix + name) && index.get('openai.OpenAI.' + name)?.attribute)
        {scope.set(local, 'openai.OpenAI.' + name);}
      importedSymbols.set(local, scope.get(local));
    }
  }
  function isJsonClass(key: string) {
    return ['json.JSONEncoder', 'json.JSONDecoder', 'json.JSONDecodeError'].includes(key);
  }
  function annotatedType(node: SyntaxNode | null, scope: Scope) {
    if (node?.name !== 'TypeDef') {
      return;
    }
    const type = node.lastChild;
    const key = symbol(type?.lastChild?.name === 'Subscript' ? type.firstChild : type, scope);
    if (key?.startsWith('#model:')) {return key.slice(7);}
    if (key && /^typing\.(IO|TextIO|BinaryIO)$/.test(key)) {return key;}
    if (key && /^(django|requests|httpx|dotenv|sqlite3|psycopg|sqlalchemy|openai|anthropic|google_genai|ollama|bs4|lxml|openpyxl|xlsxwriter|PIL|scipy|polars|plotly|xgboost|lightgbm|catboost|rich|click|typer|tqdm|boto3|torchvision|torchaudio|PyQt6|pygame|tkinter|customtkinter|networkx|statsmodels|sympy|aiohttp|websockets|selenium|playwright|redis|pymongo|bson|gridfs|transformers|datasets|sentence_transformers)\./.test(key) && index.get(key)?.resultType?.startsWith(key.split('.')[0] + '.')) {return index.get(key)?.resultType;}
    if (key?.startsWith('psycopg2.') && index.get(key)?.resultType?.startsWith('psycopg2.')) {return index.get(key)?.resultType;}
    if (key?.startsWith('streamlit.') && index.get(key)?.resultType?.startsWith('streamlit.')) {return index.get(key)?.resultType;}
    if (key?.startsWith('fastapi.') && index.get(key)?.resultType?.startsWith('fastapi.')) {return index.get(key)?.resultType;}
    if (key === 'numpy.typing.NDArray') {return 'numpy.ndarray';}
    if (
      key &&
      (isJsonClass(key) ||
        (/^(asyncio|threading|queue|concurrent|multiprocessing|subprocess|decimal|fractions|copy|pprint|textwrap|matplotlib|numpy|os|pandas|pathlib|random|re|statistics|unittest|pytest|flask|jinja2|sqlite3|psycopg|sqlalchemy|openai|anthropic|google_genai|ollama|bs4|lxml|openpyxl|xlsxwriter|PIL|scipy|polars|plotly|xgboost|lightgbm|catboost|rich|click|typer|tqdm|boto3|torchvision|torchaudio|PyQt6|pygame|tkinter|customtkinter|networkx|statsmodels|sympy|aiohttp|websockets|selenium|playwright|redis|pymongo|bson|gridfs|transformers|datasets|sentence_transformers|shutil|tempfile|glob|fnmatch|csv|configparser|tomllib|yaml|sys|logging|argparse|warnings|functools|operator|contextlib|enum|dataclasses|time|datetime|timeit|zoneinfo|calendar|torch|keras|tensorflow|seaborn|sklearn|mediapipe|cv2|ultralytics|langchain|langchain_core|langgraph|langgraph_sdk|langsmith|pydantic|pydantic_core|pydantic_settings|starlette|fastapi|streamlit|psycopg2|django|requests|httpx|dotenv|sqlite3|psycopg|sqlalchemy|openai|anthropic|google_genai|ollama|bs4|lxml|openpyxl|xlsxwriter|PIL|scipy|polars|plotly|xgboost|lightgbm|catboost|rich|click|typer|tqdm|boto3|torchvision|torchaudio|PyQt6|pygame|tkinter|customtkinter|networkx|statsmodels|sympy|aiohttp|websockets|selenium|playwright|redis|pymongo|bson|gridfs|transformers|datasets|sentence_transformers)\./.test(key) &&
          index.get(key)?.resultType === key) ||
        (index.get(key)?.library === 'collections' && /^collections\.(abc\.)?\w+$/.test(key)))
    ) {
      return key;
    }
  }
  function visit(node: SyntaxNode, scope: Scope): void {
    if (node.name === 'ImportStatement') {
      imports(node, scope);
      return;
    }
    if (
      node.name === 'VariableName' ||
      (node.name === 'MemberExpression' && node.lastChild?.name === 'PropertyName')
    ) {
      const key = node.name === 'VariableName' ? scope.get(text(node)) : symbol(node, scope);
      if (
        key &&
        (!key.startsWith('typing.') || node.name !== 'VariableName' || importedSymbols.get(text(node)) === key) &&
        (index.get(key)?.group === 'constants' ||
          (/^(transformers|datasets|sentence_transformers)\./.test(key) && node.parent?.name === 'MemberExpression' &&
            index.get(key)?.resultType === key && (node.name === 'MemberExpression' || importedSymbols.get(text(node)) === key)) ||
          (index.get(key)?.attribute &&
            (index.get(key)?.resultType !== key || node.name === 'MemberExpression'))) &&
        (!['AssignOp', 'UpdateOp'].includes(node.nextSibling?.name ?? '') ||
          (node.name === 'MemberExpression' && /^(sqlite3|psycopg|sqlalchemy|openai|anthropic|google_genai|ollama|bs4|lxml|openpyxl|xlsxwriter|PIL|scipy|polars|plotly|xgboost|lightgbm|catboost|rich|click|typer|tqdm|boto3|torchvision|torchaudio|PyQt6|pygame|tkinter|customtkinter|networkx|statsmodels|sympy|aiohttp|websockets|selenium|playwright|redis|pymongo|bson|gridfs|transformers|datasets|sentence_transformers)\./.test(key))) &&
        !['ParamList', 'DeleteStatement', 'FunctionDefinition', 'ClassDefinition'].includes(
          node.parent?.name ?? '',
        )
      ) {
        const id = node.lastChild ?? node;
        matches.push({ key, from: id.from, to: id.to });
      }
    }
    // Callbacks, dtypes and inspected APIs can occur as values without a call.
    if (
      (node.name === 'VariableName' ||
        (node.name === 'MemberExpression' && node.lastChild?.name === 'PropertyName')) &&
      ['ArgList', 'TypeDef'].includes(node.parent?.name ?? '')
    ) {
      const key = symbol(node, scope);
      const meta = key && index.get(key);
      if (key && meta && ['matplotlib', 'numpy', 'pandas', 'torch', 'keras', 'tensorflow', 'seaborn', 'sklearn', 'mediapipe', 'cv2', 'ultralytics', 'langchain', 'langchain_core', 'langgraph', 'langgraph_sdk', 'langsmith', 'pydantic', 'pydantic_core', 'pydantic_settings', 'starlette', 'fastapi', 'streamlit', 'psycopg2', 'django', 'requests', 'httpx', 'dotenv', 'unittest', 'pytest', 'flask', 'jinja2', 'sqlite3', 'psycopg', 'sqlalchemy', 'openai', 'anthropic', 'google_genai', 'ollama', 'bs4', 'lxml', 'openpyxl', 'xlsxwriter', 'PIL', 'scipy', 'polars', 'plotly', 'xgboost', 'lightgbm', 'catboost', 'rich', 'click', 'typer', 'tqdm', 'boto3', 'torchvision', 'torchaudio', 'PyQt6', 'pygame', 'tkinter', 'customtkinter', 'networkx', 'statsmodels', 'sympy', 'aiohttp', 'websockets', 'selenium', 'playwright', 'redis', 'pymongo', 'bson', 'gridfs', 'transformers', 'datasets', 'sentence_transformers', 'shutil', 'tempfile', 'glob', 'fnmatch', 'csv', 'configparser', 'tomllib', 'yaml', 'sys', 'logging', 'argparse', 'warnings', 'functools', 'operator', 'contextlib', 'enum', 'dataclasses', 'datetime', 'calendar', 'zoneinfo', 'timeit', 'random', 'time', 'asyncio', 'threading', 'queue', 'concurrent', 'multiprocessing', 'subprocess', 'decimal', 'fractions', 'copy', 'pprint', 'textwrap', 'os'].includes(meta.library) &&
          meta.group !== 'constants' && !meta.attribute &&
          (node.name !== 'VariableName' || !['keras', 'tensorflow', 'unittest', 'pytest', 'flask', 'jinja2', 'sqlite3', 'psycopg', 'sqlalchemy', 'openai', 'anthropic', 'google_genai', 'ollama', 'bs4', 'lxml', 'openpyxl', 'xlsxwriter', 'PIL', 'scipy', 'polars', 'plotly', 'xgboost', 'lightgbm', 'catboost', 'rich', 'click', 'typer', 'tqdm', 'boto3', 'torchvision', 'torchaudio', 'PyQt6', 'pygame', 'tkinter', 'customtkinter', 'networkx', 'statsmodels', 'sympy', 'aiohttp', 'websockets', 'selenium', 'playwright', 'redis', 'pymongo', 'bson', 'gridfs', 'transformers', 'datasets', 'sentence_transformers', 'shutil', 'tempfile', 'glob', 'fnmatch', 'csv', 'configparser', 'tomllib', 'sys', 'logging', 'argparse', 'warnings', 'functools', 'operator', 'contextlib', 'enum', 'dataclasses', 'datetime', 'calendar', 'zoneinfo', 'timeit', 'random', 'time', 'asyncio', 'threading', 'queue', 'concurrent', 'multiprocessing', 'subprocess', 'decimal', 'fractions', 'copy', 'pprint', 'textwrap', 'os'].includes(meta.library) ||
            importedSymbols.get(text(node)) === key)) {
        const id = node.lastChild ?? node;
        matches.push({ key, from: id.from, to: id.to });
      }
    }
    // Classes can appear in annotations, base lists, exception handlers and isinstance checks.
    if (
      (node.name === 'VariableName' ||
        (node.name === 'MemberExpression' && node.lastChild?.name === 'PropertyName')) &&
      (['ArgList', 'TypeDef', 'TupleExpression'].includes(node.parent?.name ?? '') ||
        node.nextSibling?.name === 'Subscript' ||
        node.prevSibling?.name === 'except')
    ) {
      const key = symbol(node, scope);
      if (
        key &&
        (isJsonClass(key) ||
          (/^sqlalchemy\.orm\.(Mapped|DynamicMapped|WriteOnlyMapped)$/.test(key) && node.nextSibling?.name === 'Subscript') ||
          (key === 'dataclasses.InitVar' && node.nextSibling?.name === 'Subscript') ||
          (index.get(key)?.library === 'typing' && !index.get(key)?.attribute &&
            (node.name !== 'VariableName' || importedSymbols.get(text(node)) === key)) ||
          (key.startsWith('psycopg2.') && index.get(key)?.group === 'exceptions' &&
            (node.prevSibling?.name === 'except' || node.parent?.name === 'TupleExpression')) ||
          (/^(pathlib|re|statistics|zoneinfo|calendar|dataclasses|argparse|unittest|pytest|flask|jinja2|sqlite3|psycopg|sqlalchemy|openai|anthropic|google_genai|ollama|bs4|lxml|openpyxl|xlsxwriter|PIL|scipy|polars|plotly|xgboost|lightgbm|catboost|rich|click|typer|tqdm|boto3|torchvision|torchaudio|PyQt6|pygame|tkinter|customtkinter|networkx|statsmodels|sympy|aiohttp|websockets|selenium|playwright|redis|pymongo|bson|gridfs|transformers|datasets|sentence_transformers|shutil|csv|configparser|tomllib|yaml)\./.test(key) && index.get(key)?.group === 'exceptions') ||
          (index.get(key)?.library === 'collections' && index.get(key)?.group === 'interfaces'))
      ) {
        const id = node.lastChild ?? node;
        matches.push({ key, from: id.from, to: id.to });
      }
    }
    if (node.name === 'Decorator') {
      const ids = node.getChildren('VariableName');
      const id = ids.at(-1);
      let key = ids.length ? scope.get(text(ids[0])) : undefined;
      for (const part of ids.slice(1)) {
        key = key && member(key, text(part));
      }
      if (
        id &&
        key &&
        ((/^(unittest|pytest|click|typer|rich|tqdm|boto3|torchvision|torchaudio|PyQt6|pygame|tkinter|customtkinter|networkx|statsmodels|sympy|aiohttp|flask|jinja2|sqlalchemy|openai|anthropic|functools|dataclasses|contextlib|enum)\./.test(key) && index.has(key)) ||
          (/^fastapi\.(FastAPI|APIRouter)\./.test(key) && index.has(key)) || [
          'django.contrib.auth.decorators.login_required',
          'django.views.decorators.csrf.csrf_exempt',
          'django.views.decorators.http.require_GET',
          'django.views.decorators.http.require_POST',
          'django.db.transaction.atomic',
          'django.dispatch.receiver',
          'django.contrib.admin.register',
          'streamlit.cache_data',
          'streamlit.cache_resource',
          'streamlit.fragment',
          'streamlit.dialog',
          'staticmethod',
          'classmethod',
          'property',
          'pydantic.functional_validators.field_validator',
          'pydantic.functional_validators.model_validator',
          'pydantic.functional_serializers.field_serializer',
          'pydantic.functional_serializers.model_serializer',
          'pydantic.fields.computed_field',
          'pydantic.validate_call_decorator.validate_call',
          'pydantic.field_validator',
          'pydantic.model_validator',
          'pydantic.field_serializer',
          'pydantic.model_serializer',
          'pydantic.computed_field',
          'pydantic.validate_call',
          'pydantic.dataclasses.dataclass',
          'pydantic.validator',
          'pydantic.root_validator',
          'pydantic.v1.validator',
          'pydantic.v1.root_validator',
          'warnings.deprecated',
          'typing.dataclass_transform',
          'typing.disjoint_base',
          'typing.final',
          'typing.no_type_check',
          'typing.overload',
          'typing.override',
          'typing.runtime_checkable',
          'typing.type_check_only',
          'starlette.authentication.requires',
          'langsmith.traceable',
          'langsmith.run_helpers.traceable',
          'langsmith.test',
          'langsmith.unit',
          'langsmith.evaluation.run_evaluator',
          'langgraph.func.entrypoint',
          'langgraph.func.task',
          'property.getter',
          'property.setter',
          'property.deleter',
        ].includes(key))
      ) {
        matches.push({ key, from: id.from, to: id.to });
      }
    }
    if (['FunctionDefinition', 'ClassDefinition', 'LambdaExpression'].includes(node.name)) {
      const name = node.getChild('VariableName');
      if (name && node.name !== 'LambdaExpression') {
        if (node.name === 'FunctionDefinition') {
          const owner = node.parent?.name === 'DecoratedStatement' ? node.parent.parent : node.parent;
          const id = text(name);
          let hook: string | undefined;
          if (owner?.name === 'Script' && ['setUpModule', 'tearDownModule'].includes(id) &&
              [...importedSymbols.values()].some(value => value === 'unittest' || value?.startsWith('unittest.'))) {
            hook = 'unittest.' + id;
          }
          if (owner?.parent?.name === 'ClassDefinition' && scope.get('#testClass') &&
              ['setUp', 'tearDown', 'setUpClass', 'tearDownClass', 'asyncSetUp', 'asyncTearDown'].includes(id)) {
            hook = scope.get('#testClass') + '.' + id;
          }
          if (hook && index.has(hook)) {matches.push({ key: hook, from: name.from, to: name.to });}
        }
        const body = node.getChild('Body');
        const generator = node.name === 'FunctionDefinition' && body && hasYield(body);
        const asyncFn = node.getChild('async');
        const decorator =
          node.parent?.name === 'DecoratedStatement' ? node.parent.getChild('Decorator') : null;
        const target = decorator?.getChild('VariableName');
        let binding: string | undefined;
        if (node.name === 'ClassDefinition') {
          const args = node.getChild('ArgList');
          for (const arg of args ? children(args) : []) {
            if (arg.prevSibling?.name === 'AssignOp') {continue;}
            const base = symbol(arg, scope);
            if (base && /^enum\.(Enum|IntEnum|StrEnum|Flag|IntFlag|ReprEnum)$/.test(base)) {binding = base.endsWith('Flag') ? '#flag-class' : '#enum-class';}
            else if (base === 'unittest.TestCase' || base === 'unittest.IsolatedAsyncioTestCase') {binding = '#test:' + base;}
            else if (base?.startsWith('#test:')) {binding = base;}
            else if (base === 'typing.TypedDict') {binding = base;}
            else if (base?.startsWith('#model:')) {binding = base;}
            else if (base && /^django\.(db\.models\.(base\.)?Model|forms\.(forms\.|models\.)?(Model)?Form|views\.(generic\.)?\w+View|views\.View)$/.test(base)) {
              binding = '#model:' + (index.get(base)?.resultType ?? base);
            }
            else if (base && isModel(base)) {binding = '#model:' + (index.get(base)?.resultType ?? base);}
            if (binding) {break;}
          }
        } else if (target && scope.get(text(target)) === 'property') {
          binding = 'property';
        } else if (decorator && target) {
          let wrapper = scope.get(text(target));
          for (const part of decorator.getChildren('VariableName').slice(1)) {
            wrapper = wrapper && member(wrapper, text(part));
          }
          if (wrapper === 'click.group' || wrapper === 'click.Group.group') {binding = 'click.Group';}
          if (wrapper === 'click.command' || wrapper === 'click.Group.command') {binding = 'click.Command';}
          if (wrapper && /^functools\.(cache|lru_cache|singledispatch|singledispatchmethod)$/.test(wrapper)) {
            binding = '#wrapper:' + wrapper;
          }
        } else if (!decorator && (generator || asyncFn)) {
          binding = '#factory' + node.from;
          factories.set(binding, generator ? (asyncFn ? 'agen' : 'generator') : 'coroutine');
        }
        scope.set(text(name), binding);
      }
      const inner = new Map(scope);
      if (name && node.name === 'ClassDefinition') {
        const base = scope.get(text(name));
        if (base?.startsWith('#test:')) {inner.set('#testClass', base.slice(6));}
        else {inner.delete('#testClass');}
        if (base === '#enum-class' || base === '#flag-class') {
          const body = node.getChild('Body');
          for (const statement of body?.getChildren('AssignStatement') ?? []) {
            const field = statement.firstChild;
            if (field && ['_ignore_', '_order_'].includes(text(field))) {
              const key = 'enum.Enum.' + text(field);
              if (index.has(key)) {matches.push({ key, from: field.from, to: field.to });}
            }
          }
        }
        const decorators = node.parent?.name === 'DecoratedStatement' ? node.parent.getChildren('Decorator') : [];
        for (const decorator of decorators) {
          const ids = decorator.getChildren('VariableName');
          let key = ids.length ? scope.get(text(ids[0])) : undefined;
          for (const id of ids.slice(1)) {key = key && member(key, text(id));}
          if (key !== 'dataclasses.dataclass' || !index.has('dataclasses.__post_init__')) {continue;}
          for (const method of node.getChild('Body')?.getChildren('FunctionDefinition') ?? []) {
            const hook = method.getChild('VariableName');
            if (hook && text(hook) === '__post_init__') {
              matches.push({ key: 'dataclasses.__post_init__', from: hook.from, to: hook.to });
            }
          }
        }
      }
      for (const part of children(node)) {
        if (part.name === 'ParamList') {
          for (const param of part.getChildren('VariableName')) {
            if (param.prevSibling?.name !== 'AssignOp') {
              const id = text(param);
              let inferred = annotatedType(param.nextSibling, scope);
              if (!inferred && name && node.name === 'FunctionDefinition') {
                const owner = node.parent?.name === 'DecoratedStatement' ? node.parent.parent : node.parent;
                if (owner?.parent?.name === 'ClassDefinition' && (id === 'self' || id === 'cls')) {
                  inferred = scope.get('#testClass');
                }
                if (text(name).startsWith('test_') && !scope.has('#testClass') &&
                    !['AssignOp', 'TypeDef'].includes(param.nextSibling?.name ?? '') &&
                    [...importedSymbols.values()].some(value => value === 'pytest' || value?.startsWith('pytest.'))) {
                  const fixtureTypes: Record<string, string> = {
                    monkeypatch: 'MonkeyPatch', request: 'FixtureRequest', caplog: 'LogCaptureFixture',
                    capsys: 'CaptureFixture', capfd: 'CaptureFixture', capsysbinary: 'CaptureFixture',
                    capfdbinary: 'CaptureFixture', tmp_path_factory: 'TempPathFactory', pytestconfig: 'Config',
                    recwarn: 'WarningsRecorder', pytester: 'Pytester', cache: 'Cache', subtests: 'Subtests',
                  };
                  if (Object.hasOwn(fixtureTypes, id)) {inferred = 'pytest.' + fixtureTypes[id];}
                }
              }
              inner.set(id, inferred);
            }
          }
        }
        visit(part, inner);
      }
      return;
    }
    if (node.name === 'WithStatement' || node.name === 'TryStatement') {
      for (const part of children(node)) {
        if (part.name === 'VariableName' && part.prevSibling?.name === 'as') {
          const context = node.name === 'WithStatement';
          const expression = part.prevSibling.prevSibling;
          const wrapsResource = context && expression?.name === 'CallExpression' &&
            symbol(expression.firstChild, scope) === 'contextlib.closing';
          const source = symbol(wrapsResource ? expression.lastChild?.firstChild?.nextSibling ?? null : expression, scope);
          const origin = context && source === 'google_genai.Client.aio' ? 'google_genai.client.AsyncClient' :
            context && source?.endsWith('.PlaywrightContextManager') && source.startsWith('playwright.') ?
              source.slice(0, -'ContextManager'.length) :
            context && source === '#http-response-context' ? 'aiohttp.ClientResponse' :
            context && source === '#trio-connect' ? 'websockets.trio.client.ClientConnection' :
            context && source && /^#await:(aiohttp|websockets)\./.test(source) ? source.slice(7) :
            context && source === '#httpx-stream' ? 'httpx.Response' :
            context && source === '#decimal-local' ? 'decimal.Context' :
            context && source === '#pytest-raises' ? 'pytest.ExceptionInfo' : source;
          const known = context
            ? origin === 'google_genai.Client' || origin === 'google_genai.client.AsyncClient' ||
              origin === 'polars.SQLContext' || origin === 'polars.Config' ||
              origin === 'PIL.Image.Image' || origin === 'PIL.ImageFile.ImageFile' ||
              origin === 'xlsxwriter.Workbook' || origin === 'xlsxwriter.workbook.Workbook' ||
              origin === 'ollama.Client' || origin === 'ollama.AsyncClient' ||
              (origin && /^(openai|anthropic)\./.test(origin) && index.has(origin + '.close')) ||
              (origin?.startsWith('sqlalchemy.') && index.has(origin + '.close')) ||
              (origin && /^(pymongo|redis|gridfs)\./.test(origin) &&
                (index.has(origin + '.close') || index.has(origin + '.aclose'))) ||
              (origin && /^(selenium\.webdriver\.|playwright\.(sync|async)_api\.)/.test(origin) &&
                (origin.endsWith('.Playwright') || index.has(origin + '.close') || index.has(origin + '.quit'))) ||
              (origin && /^(aiohttp|websockets)\./.test(origin) &&
                (index.has(origin + '.close') || index.has(origin + '.aclose'))) ||
              origin === 'flask.testing.FlaskClient' || origin === 'flask.ctx.AppContext' ||
              origin === 'pytest.ExceptionInfo' || origin === 'pytest.MonkeyPatch' ||
              origin === 'pytest.WarningsRecorder' || origin === '#unittest-logs' ||
              origin === 'contextlib.ExitStack' || origin === 'contextlib.AsyncExitStack' ||
              ['tempfile.NamedTemporaryFile', 'tempfile.TemporaryFile', 'tempfile.SpooledTemporaryFile'].includes(origin ?? '') ||
              origin === 'file' || origin === 'memoryview' || origin === 'tensorflow.GradientTape' ||
              (origin && /^(sqlite3|psycopg2?)\./.test(origin) && index.has(origin + '.close')) ||
              ['requests.Session', 'requests.sessions.Session', 'requests.Response', 'httpx.Client', 'httpx.AsyncClient', 'httpx.Response'].includes(origin ?? '') ||
              origin === 'fastapi.testclient.TestClient' ||
              origin === 'starlette.testclient.TestClient' || origin === 'starlette.testclient.WebSocketTestSession' ||
              (origin?.startsWith('mediapipe.tasks.') && index.has(origin + '.close')) ||
              ['rich.console.Console', 'rich.progress.Progress', 'rich.live.Live', 'rich.status.Status',
                'rich.console.Capture', 'rich.console.PagerContext', 'click.Context', 'typer.Context',
                'tqdm.tqdm', 'tqdm.std.tqdm', 'tqdm.auto.tqdm', 'tqdm.notebook.tqdm', 'tqdm.asyncio.tqdm',
                'decimal.Context', 'subprocess.Popen', 'multiprocessing.pool.Pool', 'multiprocessing.pool.ThreadPool',
                'multiprocessing.managers.BaseManager', 'multiprocessing.managers.SyncManager',
                'multiprocessing.managers.SharedMemoryManager', 'multiprocessing.connection.Listener',
                'multiprocessing.connection.Connection', 'concurrent.futures.Executor', 'concurrent.futures.ThreadPoolExecutor', 'concurrent.futures.ProcessPoolExecutor',
                'concurrent.futures.InterpreterPoolExecutor', 'os.scandir', 'asyncio.Runner', 'asyncio.TaskGroup', 'asyncio.Timeout', 'asyncio.Server'].includes(origin ?? '')
            : origin && (origin === 'fastapi.HTTPException' || origin === 'fastapi.WebSocketDisconnect' || origin === 'starlette.exceptions.HTTPException' || origin === 'starlette.websockets.WebSocketDisconnect' || origin === 'pydantic.ValidationError' || origin === 'pydantic_core.ValidationError' || origin === 'pydantic.v1.ValidationError' || ['exceptions', 'warnings'].includes(index.get(origin)?.group ?? ''));
          scope.set(text(part), known ? origin : undefined);
        }
        visit(part, scope);
      }
      return;
    }
    if (node.name === 'ForStatement') {
      const iterable = node.getChild('in')?.nextSibling;
      const source = iterable && symbol(iterable, scope);
      const element = source === '#pygame-events' ? 'pygame.event.Event' :
        source === '#futures' ? 'concurrent.futures.Future' :
        source === '#threads' ? 'threading.Thread' :
        source === '#dataclass-fields' ? 'dataclasses.Field' : source === '#flag-class' ? '#flag-member' : source === '#enum-class' ? '#enum-member' : source === '#ultralytics-results' ? 'ultralytics.engine.results.Results' : source === 'os.scandir' ? 'os.DirEntry' : source === '#matches' ? 're.Match' : source === '#paths' ? 'pathlib.Path' : undefined;
      for (const part of children(node)) {
        if (part.name === 'in') {
          break;
        }
        if (part.name === 'VariableName') {
          scope.set(text(part), part.nextSibling?.name === 'in' ? element : undefined);
        }
      }
    }
    if (node.name === 'CallExpression') {
      const callee = node.firstChild;
      const target = symbol(callee, scope);
      // Some metric settings (for example QuerySoftMax.lambda) are Python keywords.
      if (callee?.name === 'VariableName' && text(callee) === 'getattr' && node.lastChild) {
        const args = children(node.lastChild).filter(part => !['(', ',', ')'].includes(part.name));
        if (args[1]?.name === 'String') {
          const base = symbol(args[0], scope);
          const field = /^['"](\w+)['"]$/.exec(text(args[1]))?.[1];
          if (base?.startsWith('catboost.metrics.') && field) {
            const attr = base + '.' + field;
            if (index.get(attr)?.attribute) {matches.push({ key: attr, from: args[1].from + 1, to: args[1].to - 1 });}
          }
        }
      }
      const key = target?.startsWith('#ultra:') ? target.slice(7) + '.__call__' : target;
      const meta = key && index.get(key);
      const id = callee?.name === 'MemberExpression' ? callee.lastChild : callee;
      if (
        key &&
        meta &&
        meta.language === 'python' &&
        !meta.attribute &&
        meta.group !== 'constants' &&
        id &&
        ['VariableName', 'PropertyName'].includes(id.name)
      ) {
        const hit: Match = { key, from: id.from, to: id.to };
        const parent = node.parent;
        if (
          meta.mutates &&
          parent?.name === 'AssignStatement' &&
          parent.lastChild?.from === node.from &&
          parent.firstChild?.name === 'VariableName' &&
          parent.getChildren('AssignOp').length === 1 &&
          text(parent.firstChild) !== '_' &&
          node.lastChild?.lastChild?.name === ')'
        ) {
          const receiver = callee?.firstChild;
          let replacement: string | undefined;
          if (
            key === 'list.sort' &&
            scope.get('sorted') === 'sorted' &&
            receiver?.name === 'VariableName' &&
            text(receiver) !== 'list'
          ) {
            const args = text(node.lastChild).slice(1, -1);
            replacement = 'sorted(' + text(receiver) + (args.trim() ? ', ' + args : '') + ')';
          }
          hit.warning = { from: node.from, to: node.to, replacement };
        }
        matches.push(hit);
      }
    }
    for (let child = node.firstChild; child; child = child.nextSibling) {
      visit(child, scope);
    }
    if (
      node.name === 'AssignStatement' ||
      node.name === 'UpdateStatement' ||
      node.name === 'DeleteStatement'
    ) {
      const parts = children(node);
      const end = parts.findLastIndex((p) => p.name === 'AssignOp' || p.name === 'UpdateOp');
      const rhs = parts.at(-1);
      if (node.name === 'AssignStatement' && end > 0 && rhs && symbol(rhs, scope) === '#streams') {
        const lhs = parts[0].name === 'TupleExpression' ? children(parts[0]) : parts.slice(0, end);
        const pair = lhs.filter((part) => part.name === 'VariableName');
        if (pair.length === 2 && lhs.some((part) => part.name === ',')) {
          scope.set(text(pair[0]), 'asyncio.StreamReader');
          scope.set(text(pair[1]), 'asyncio.StreamWriter');
          return;
        }
      }
      if (node.name === 'AssignStatement' && rhs?.name === 'CallExpression' && end > 0) {
        const callee = symbol(rhs.firstChild, scope);
        const lhs = parts[0].name === 'TupleExpression' ? children(parts[0]) : parts.slice(0, end);
        const targets = lhs.filter((p) =>
          ['VariableName', 'TupleExpression', 'ArrayExpression'].includes(p.name),
        );
        if (callee && /^sympy\.(?:core\.(?:symbol\.)?)?symbols$/.test(callee) &&
            targets.length > 1 && targets.every(t => t.name === 'VariableName') && !/\bcls\s*=/.test(text(rhs))) {
          for (const target of targets) {scope.set(text(target), 'sympy.Symbol');}
          return;
        }
        if ((callee === 'multiprocessing.Pipe' || callee === 'multiprocessing.connection.Pipe') &&
            targets.length === 2 && targets.every(t => t.name === 'VariableName')) {
          for (const target of targets) {scope.set(text(target), 'multiprocessing.connection.Connection');}
          return;
        }
        if (callee === 'concurrent.futures.wait' && targets.length === 2 &&
            targets.every(t => t.name === 'VariableName')) {
          for (const target of targets) {scope.set(text(target), '#futures');}
          return;
        }
        if (callee === 'matplotlib.pyplot.subplots' || callee === 'matplotlib.pyplot.subplot_mosaic') {
          if (targets.length === 2 && targets[0].name === 'VariableName') {
            scope.set(text(targets[0]), figure);
            const target = targets[1];
            const grid =
              callee.endsWith('mosaic') ||
              /(?:^|[,=(])\s*[2-9]\d*\b|squeeze\s*=\s*False/.test(text(rhs.lastChild!));
            if (target.name === 'VariableName') {scope.set(text(target), grid ? '#axes' : axes);}
            else {for (const p of target.getChildren('VariableName')) {scope.set(text(p), axes);}}
            return;
          }
        }
        if (callee && index.get(callee)?.resultType === '#lines' && lhs.some((p) => p.name === ',')) {
          for (const p of targets) {scope.set(text(p), 'matplotlib.lines.Line2D');}
          return;
        }
      }
      const targets = (end < 0 ? parts : parts.slice(0, end)).filter((p) => p.name === 'VariableName');
      const type =
        node.name === 'AssignStatement' &&
        end === parts.length - 2 &&
        rhs &&
        targets.length === node.getChildren('AssignOp').length
          ? symbol(rhs, scope)
          : undefined;
      for (const target of targets) {
        const valueType = type && index.get(type)?.group === 'constants' && !type.startsWith('torch.')
          ? 'float' : type;
        scope.set(text(target), annotatedType(target.nextSibling, scope) ?? valueType);
      }
    }
  }
  visit(parser.parse(code).topNode, names);
  return matches.sort((a, b) => a.from - b.from);
}

export function at(matches: Match[], offset: number) {
  return matches.find((m) => offset >= m.from && offset < m.to);
}
