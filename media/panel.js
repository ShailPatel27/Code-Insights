import { playground } from './playground.js';
import { examples, parameterNotes } from './learn.cjs';
let activePlay;
import { marked } from 'marked';
import DOMPurify from 'dompurify';

const vscode = acquireVsCodeApi();
const app = document.querySelector('#app');
let data;
let { style = 'simple', length: answerLength = 'short', general = false } = vscode.getState() || {};
if (!['simple', 'complex', 'monkey'].includes(style)) style = 'simple';
const preferencesState = () => ({ style, length: answerLength, general });
function post(action, value) {
  vscode.postMessage({ action, value, ...preferencesState() });
}
function element(tag, cls, ...children) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  node.append(...children.filter((c) => c !== undefined && c !== false && c !== null));
  return node;
}
const box = (cls, ...children) => element('div', cls, ...children);
const label = (text) => element('span', 'label', text);
function button(text, action, value, cls = '', title = text) {
  const b = element('button', cls, text);
  b.title = title;
  b.type = 'button';
  b.disabled = data.pending && !['copy', 'stop'].includes(action);
  b.onclick = () => (typeof action === 'function' ? action() : post(action, value));
  return b;
}
function code(text) {
  return box('code', element('pre', '', element('code', '', text)), button('Copy', 'copy', text, 'small'));
}
function section(title, ...nodes) {
  return element('section', '', label(title), ...nodes);
}
function details(entry, compare = false) {
  const params = Object.entries(entry.parameters ?? {});
  const noteFor = parameterNotes(entry);
  const extra = examples[entry.key];
  const preview = (title, snippet, output) => element('details', 'example-preview',
    element('summary', '', title), code(snippet),
    output != null && element('div', 'expected', label('Expected output'), element('pre', '', String(output))));
  return box(
    'insight',
    label(
      (entry.language === 'java' ? 'java.lang' : entry.library).replace('base_python', 'Python').replace(/^torch$/, 'PyTorch').replace(/^keras$/, 'Keras').replace(/^tensorflow$/, 'TensorFlow').replace(/^seaborn$/, 'Seaborn').replace(/^sklearn$/, 'scikit-learn').replace(/^mediapipe$/, 'MediaPipe').replace(/^cv2$/, 'OpenCV').replace(/^ultralytics$/, 'Ultralytics').replace(/^langchain$/, 'LangChain').replace(/^langchain_core$/, 'LangChain Core').replace(/^langgraph$/, 'LangGraph').replace(/^langgraph_sdk$/, 'LangGraph SDK').replace(/^langsmith$/, 'LangSmith').replace(/^pydantic$/, 'Pydantic').replace(/^pydantic_core$/, 'Pydantic Core').replace(/^pydantic_settings$/, 'Pydantic Settings').replace(/^starlette$/, 'Starlette').replace(/^fastapi$/, 'FastAPI').replace(/^streamlit$/, 'Streamlit').replace(/^django$/, 'Django').replace(/^requests$/, 'Requests').replace(/^httpx$/, 'HTTPX').replace(/^dotenv$/, 'python-dotenv').replace(/^yaml$/, 'PyYAML').replace(/^flask$/, 'Flask').replace(/^sqlite3$/, 'SQLite3').replace(/^sqlalchemy$/, 'SQLAlchemy').replace(/^openai$/, 'OpenAI').replace(/^google_genai$/, 'Google Gen AI').replace(/^ollama$/, 'Ollama').replace(/^bs4$/, 'Beautiful Soup').replace(/^xlsxwriter$/, 'XlsxWriter').replace(/^PIL$/, 'Pillow').replace(/^scipy$/, 'SciPy').replace(/^polars$/, 'Polars').replace(/^plotly$/, 'Plotly').replace(/^xgboost$/, 'XGBoost').replace(/^lightgbm$/, 'LightGBM').replace(/^catboost$/, 'CatBoost').replace(/^transformers$/, 'Transformers').replace(/^datasets$/, 'Datasets').replace(/^pymongo$/, 'PyMongo').replace(/^redis$/, 'Redis').replace(/^bson$/, 'BSON').replace(/^gridfs$/, 'GridFS').replace(/^selenium$/, 'Selenium').replace(/^playwright$/, 'Playwright').replace(/^sympy$/, 'SymPy').replace(/^networkx$/, 'NetworkX').replace(/^tkinter$/, 'Tkinter').replace(/^customtkinter$/, 'CustomTkinter').replace(/^pygame$/, 'Pygame').replace(/^boto3$/, 'Boto3').replace(/^torchvision$/, 'TorchVision').replace(/^torchaudio$/, 'TorchAudio').replace(/^rich$/, 'Rich').replace(/^click$/, 'Click').replace(/^typer$/, 'Typer').replace(/^concurrent$/, 'concurrent.futures').replace(/^sentence_transformers$/, 'Sentence Transformers').replace(/^anthropic$/, 'Anthropic').replace(/^psycopg$/, 'Psycopg 3').replace(/^jinja2$/, 'Jinja2') +
        '  /  ' +
        entry.group.replaceAll('_', ' '),
    ),
    element('h1', '', entry.key),
    !compare && element('div', 'installed-version muted'),
    code(entry.signature),
    element('p', 'lead', entry.description),
    section(
      'Returns',
      element('code', 'return', entry.returns),
      entry.mutates && element('span', 'pill', 'In place'),
    ),
    box('note', label('Note'), element('p', '', entry.note)),
    !compare && preview(entry.inspection ? 'Preview inspection code' : 'Preview example', entry.example, entry.output),
    !compare && extra && preview(...extra),
    entry.attribute ? null : params.length === 0
      ? section('Parameters', element('p', 'muted', entry.signature.includes('(...)') ? 'See the installed version for argument details.' : 'Takes no arguments.'))
      : section(
          'Parameters',
          element(
            'dl',
            'parameters',
            ...params.map(([name, description]) => {
              const note = noteFor(name);
              return box('param', element('dt', '', name), element('dd', '', description,
                note && element('div', 'param-note muted', note)));
            }),
          ),
        ),
    compare
      ? section(entry.inspection ? 'Inspect API' : 'Example', code(entry.example))
      : box(
          'toolbar',
          button(entry.inspection ? 'Inspect API' : 'Try example', 'tab', 'test', 'primary'),
          button('Compare with…', 'compare'),
          data.enabled && button('Ask AI', 'tab', 'ai'),
        ),
  );
}
function markdown(text) {
  const node = box('markdown');
  node.innerHTML = DOMPurify.sanitize(marked.parse(text, { async: false }), {
    ALLOWED_TAGS: [
      'p',
      'br',
      'b',
      'strong',
      'em',
      'i',
      'del',
      'code',
      'pre',
      'ul',
      'ol',
      'li',
      'h1',
      'h2',
      'h3',
      'h4',
      'blockquote',
      'table',
      'thead',
      'tbody',
      'tr',
      'th',
      'td',
      'hr',
    ],
    ALLOWED_ATTR: [],
  });
  for (const pre of node.querySelectorAll('pre')) {
    const text = pre.textContent.trimEnd();
    const snippet = code(text);
    pre.replaceWith(box('suggestion', snippet, button('Apply to playground', 'apply', text, 'small')));
  }
  for (const table of node.querySelectorAll('table')) {
    const wrap = box('table');
    table.replaceWith(wrap);
    wrap.append(table);
  }
  return node;
}
function comparison() {
  const { comparing, entry, other } = data;
  if (!comparing && other) {
    return box('compare-view',
      box('toolbar compare-actions', button('Compare something else', 'compare', 'edit')),
      box('comparison', details(entry, true), details(other, true)),
    );
  }
  const pair = comparing || { left: entry.key };
  function field(title, side) {
    const picker = button(pair[side] || 'Select a function…', 'pickSide', side, 'function-picker');
    picker.setAttribute('aria-label', title + ', ' + picker.textContent);
    picker.append(element('span', 'muted', '▾'));
    return box('compare-field', label(title), picker);
  }
  const submit = button('Compare functions', 'showComparison', null, 'primary');
  submit.disabled ||= !pair.right || pair.left === pair.right;
  return box('compare-form',
    element('h2', '', 'Compare functions'),
    field('Comparing with', 'left'),
    field('Comparing to', 'right'),
    box('toolbar', submit, button('Cancel', 'cancelCompare')),
  );
}
function preferences() {
  function choice(title, options, current, set) {
    const select = element('select', '');
    select.title = title;
    select.setAttribute('aria-label', title);
    for (const id of options) {
      select.add(new Option(id[0].toUpperCase() + id.slice(1), id, false, id === current));
    }
    select.onchange = () => {
      set(select.value);
      vscode.setState(preferencesState());
    };
    return select;
  }
  const voice = choice('Explanation style', ['simple', 'complex', 'monkey'], style, (v) => style = v);
  const length = choice('Answer length', ['short', 'detailed'], answerLength, (v) => answerLength = v);
  const scope = button(
    general ? 'General' : data.entry.name,
    () => {
      general = !general;
      vscode.setState(preferencesState());
      scope.textContent = general ? 'General' : data.entry.name;
    },
    null,
    'small',
    'Toggle function context',
  );
  return box('toolbar', voice, length, scope);
}
let historyFilter = '';
let historyOpen = false;
function history(composer, close) {
  const list = box('history');
  const input = element('input', '');
  input.type = 'search';
  input.value = historyFilter;
  input.placeholder = 'Search chats or functions';
  input.setAttribute('aria-label', input.placeholder);
  const today = new Date();
  const midnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const since = (days) => new Date(today.getFullYear(), today.getMonth(), today.getDate() - days);
  const yesterday = since(1);
  const week = since(6);
  const populate = () => {
    list.replaceChildren();
    historyFilter = input.value;
    const query = input.value.toLowerCase().trim();
    let group;
    for (const c of data.chats) {
      if (!(c.title + ' ' + c.functionKey).toLowerCase().includes(query)) continue;
      const date = new Date(c.updatedAt);
      const period = date >= midnight ? 'Today' : date >= yesterday ? 'Yesterday' :
        date >= week ? 'Previous 7 days' : 'Older';
      if (group !== period) {
        list.append(element('h3', 'period', period));
        group = period;
      }
      const open = button('', () => {
        close();
        post('select', c.id);
      }, null, 'conversation', c.title);
      open.append(element('span', '', c.title),
        element('small', 'muted', c.functionKey + (c.id.startsWith('temp-') ? ' · Temporary' : '')));
      const remove = button('Delete', () => {
        vscode.postMessage({ action: 'delete', value: c.id, question: composer.value });
      }, null, 'small remove', 'Delete ' + c.title);
      remove.setAttribute('aria-label', 'Delete ' + c.title);
      list.append(box('conversation-row' + (c.id === data.chat?.id ? ' current' : ''), open, remove));
    }
    if (!group) list.append(element('p', 'muted', query ? 'No matching chats.' : 'No saved chats yet.'));
  };
  input.oninput = populate;
  populate();
  const pane = box('history-pane',
    box('toolbar spread', element('h2', '', 'Chat history'), button('Back to chat', close, null, 'small')),
    input, list,
    data.legacy && button('Import v0.4 chats', 'import', null, 'small'),
  );
  pane.onkeydown = (event) => {
    if (event.key === 'Escape') close();
  };
  return pane;
}
function chat() {
  const { entry, chat, email, provider, account, pending, error } = data;
  const settings = box(
    'toolbar',
    button(provider + ' ▾', 'configure', null, 'small', 'Change AI provider'),
    email && button('Account', 'account', null, 'small', email),
  );
  if (!email)
    return box(
      'insight',
      label('Ask AI'),
      element('h1', '', 'Ask about ' + entry.name),
      element(
        'p',
        'lead',
        'Sign in with Google for 10 free hosted answers per UTC month. Plus includes 1,000, with a separate allowance on upgrade. You can also use your own API key.',
      ),
      box(
        'note',
        label('Your choice'),
        element(
          'p',
          '',
          'Hosted answers use Code Insights. A personal key sends your messages directly to your provider and uses their billing. Your editor contents stay local.',
        ),
      ),
      error && box('error', error),
      button('Sign in with Google', 'login', null, 'primary'),
      settings,
    );
  const input = element('textarea', '');
  input.rows = 3;
  input.maxLength = 8000;
  input.placeholder = 'Ask a question…';
  input.setAttribute('aria-label', 'Question');
  input.disabled = pending;
  if (!pending) input.value = data.draft || '';
  if (data.draft && !pending) {
    input.rows = 7;
  }
  const send = () => {
    if (!pending && input.value.trim()) post('send', input.value);
  };
  input.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      send();
    }
  };
  const composer = box(
    'composer',
    data.draft &&
      !pending &&
      element(
        'p',
        'muted',
        'Review before sending to ' + provider + '. Remove any sensitive code or output.',
      ),
    input,
    box(
      'toolbar spread',
      preferences(),
      pending
        ? button('Stop', 'stop', null, 'primary')
        : button(error && data.draft ? 'Retry' : 'Send ↑', send, null, 'primary'),
    ),
  );
  const historyButton = button('History', () => showHistory(true));
  const controls = box(
    'toolbar',
    button('+ New', 'new', null, 'primary'),
    button('Temporary', 'new', 'temp'),
    historyButton,
  );
  const actions =
    chat &&
    element(
      'details',
      'drawer',
      element('summary', '', chat.title),
      box(
        'toolbar',
        button('Rename', 'rename'),
        button(chat.compact ? 'Disable compact mode' : 'Compact context', 'compact'),
        button('Delete', 'delete', '', 'danger'),
      ),
    );
  const credit = data.hosted
    ? account
      ? (account.paid ? 'Plus' : 'Free') +
        ' · ' +
        account.remaining +
        '/' +
        account.quota +
        ' left this month'
      : 'Account shows your monthly usage'
    : 'Personal key · provider billing';
  const body = box('messages');
  if (!chat?.messages.length && !pending) {
    body.append(label('Start a conversation'), element('h2', '', 'What would you like to learn?'));
    for (const prompt of [
      'How does ' + entry.name + ' work?',
      'What changes in place?',
      'Show a common mistake and its fix.',
    ]) {
      body.append(
        button(
          prompt,
          () => {
            input.value = prompt;
            input.focus();
          },
          null,
          'starter',
        ),
      );
    }
  }
  for (const [i, m] of (chat?.messages ?? []).entries()) {
    if (m.role === 'user') body.append(box('user', m.content));
    else
      body.append(
        box(
          'answer',
          markdown(m.content),
          box(
            'toolbar',
            button('Copy', 'copy', m.content, 'small'),
            button('Branch here', 'branch', String(i + 1), 'small', 'Start a new chat at this checkpoint'),
            i === chat.messages.length - 1 &&
              button('Regenerate', 'regenerate', null, 'small', 'Try again in a new branch'),
          ),
        ),
      );
  }
  if (pending) body.append(box('user', data.draft), element('p', 'muted', 'Waiting for ' + provider + '…'));
  if (error)
    body.append(
      box('error', error, box('toolbar', button('Billing', 'account'), button('Use my key', 'configure'))),
    );
  const shell = box(
    'chat',
    box(
      'chat-top',
      box('toolbar spread', controls, settings),
      box('toolbar spread', actions, element('span', 'muted', credit)),
      chat?.id.startsWith('temp-') && box('muted', 'Temporary · discarded when this panel closes'),
      (chat?.compact || chat?.omitted > 0) && box('muted', 'Compact context · full messages kept locally'),
    ),
    body,
    composer,
  );
  function showHistory(open) {
    historyOpen = open;
    shell.querySelector('.history-pane')?.remove();
    if (open) {
      const pane = history(input, () => showHistory(false));
      shell.append(pane);
      pane.querySelector('input').focus();
    } else {
      historyFilter = '';
      body.scrollTop = body.scrollHeight;
      historyButton.focus();
    }
  }
  requestAnimationFrame(() => {
    if (!shell.isConnected) return;
    if (historyOpen) showHistory(true);
    body.scrollTop = body.scrollHeight;
  });
  return shell;
}
window.addEventListener('message', (event) => {
  if (event.data.kind === 'version') {
    const label = app.querySelector('.installed-version');
    if (label && event.data.revision === data?.revision) {
      label.textContent = 'Local package · ' + event.data.version;
    }
    return;
  }
  if (event.data.kind === 'output') {
    if (data?.entry.key === event.data.key) activePlay?.output(event.data);
    return;
  }
  activePlay?.destroy();
  activePlay = undefined;
  if (event.data.tab !== 'ai' || event.data.email !== data?.email || event.data.entry.key !== data?.entry.key) {
    historyOpen = false;
    historyFilter = '';
  }
  data = event.data;
  const { entry, tab, other, enabled } = data;
  const tabs = [
    ['learn', 'Learn'],
    ['test', 'Test'],
    ['compare', 'Compare'],
    ...(enabled ? [['ai', 'Ask AI']] : []),
  ];
  const nav = element(
    'nav',
    '',
    box(
      'tabs',
      ...tabs.map(([id, name]) => {
        const action = id === 'compare' && !other && !data.comparing ? 'compare' : 'tab';
        const item = button(name, action, id, tab === id ? 'active' : '');
        item.setAttribute('aria-pressed', String(tab === id));
        return item;
      }),
    ),
    box(
      'tools',
      button(data.favorite ? '★' : '☆', 'favorite', null, 'icon', 'Toggle favorite'),
      button('Search', 'search', null, 'small'),
    ),
  );
  const page =
    tab === 'ai' && enabled
      ? chat()
      : tab === 'test'
        ? (activePlay = playground(data, { button, box, label, element, post, vscode, app })).node
        : tab === 'compare'
          ? comparison()
          : details(entry);
  app.replaceChildren(nav, page);
  post('rendered', String(data.revision));
  if (tab !== 'ai') window.scrollTo(0, 0);
});
post('ready');
