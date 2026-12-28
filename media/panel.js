import { playground } from './playground.js';
let activePlay;
import { marked } from 'marked';
import DOMPurify from 'dompurify';

const vscode = acquireVsCodeApi();
const app = document.querySelector('#app');
let data;
let { style = 'simple', general = false } = vscode.getState() || {};
function post(action, value) {
  vscode.postMessage({ action, value, style, general });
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
  return box(
    'insight',
    label(
      (entry.language === 'java' ? 'java.lang' : entry.library).replace('base_python', 'Python') +
        '  /  ' +
        entry.group.replaceAll('_', ' '),
    ),
    element('h1', '', entry.key),
    code(entry.signature),
    element('p', 'lead', entry.description),
    section(
      'Returns',
      element('code', 'return', entry.returns),
      entry.mutates && element('span', 'pill', 'In place'),
    ),
    box('note', label('Note'), element('p', '', entry.note)),
    params.length === 0
      ? section('Parameters', element('p', 'muted', 'Takes no arguments.'))
      : section(
          'Parameters',
          element(
            'dl',
            'parameters',
            ...params.map(([name, description]) =>
              box('param', element('dt', '', name), element('dd', '', description)),
            ),
          ),
        ),
    compare
      ? section('Example', code(entry.example))
      : box(
          'toolbar',
          button('Try example', 'tab', 'test', 'primary'),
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
function preferences() {
  const select = element('select', '');
  select.title = 'Answer style';
  select.setAttribute('aria-label', select.title);
  for (const id of ['simple', 'short', 'detailed', 'beginner']) {
    select.add(new Option(id[0].toUpperCase() + id.slice(1), id, false, id === style));
  }
  select.onchange = () => {
    style = select.value;
    vscode.setState({ style, general });
  };
  const scope = button(
    general ? 'General' : data.entry.name,
    () => {
      general = !general;
      vscode.setState({ style, general });
      scope.textContent = general ? 'General' : data.entry.name;
    },
    null,
    'small',
    'Toggle function context',
  );
  return box('toolbar', select, scope);
}
function history() {
  const list = box('history');
  const input = element('input', '');
  input.type = 'search';
  input.placeholder = 'Filter chats';
  input.setAttribute('aria-label', input.placeholder);
  const populate = () => {
    list.replaceChildren(
      ...data.chats
        .filter((c) => (c.title + c.functionKey).toLowerCase().includes(input.value.toLowerCase()))
        .map((c) => {
          const row = button(c.title, 'select', c.id, c.id === data.chat?.id ? 'selected' : '');
          row.append(
            element('small', 'muted', c.functionKey + (c.id.startsWith('temp-') ? ' · temporary' : '')),
          );
          return row;
        }),
    );
  };
  input.oninput = populate;
  populate();
  return element(
    'details',
    'drawer',
    element('summary', '', 'History (' + data.chats.length + ')'),
    input,
    list,
    data.legacy && button('Import v0.4 chats', 'import', null, 'small'),
  );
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
  const controls = box(
    'toolbar',
    button('+ New', 'new', null, 'primary'),
    button('Temporary', 'new', 'temp'),
    history(),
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
  requestAnimationFrame(() => {
    body.scrollTop = body.scrollHeight;
  });
  return shell;
}
window.addEventListener('message', (event) => {
  if (event.data.kind === 'output') {
    if (data?.entry.key === event.data.key) activePlay?.output(event.data);
    return;
  }
  activePlay?.destroy();
  activePlay = undefined;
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
        const action = id === 'compare' && !other ? 'compare' : 'tab';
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
        : tab === 'compare' && other
          ? box('comparison', details(entry, true), details(other, true))
          : details(entry);
  app.replaceChildren(nav, page);
  post('rendered', String(data.revision));
  if (tab !== 'ai') window.scrollTo(0, 0);
});
post('ready');
