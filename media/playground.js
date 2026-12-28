import { java } from '@codemirror/lang-java';
import { EditorState } from '@codemirror/state';
import { EditorView, keymap, lineNumbers, highlightActiveLine } from '@codemirror/view';
import { history, historyKeymap, defaultKeymap, indentWithTab } from '@codemirror/commands';
import { python } from '@codemirror/lang-python';
import { bracketMatching, syntaxHighlighting, indentUnit, indentOnInput } from '@codemirror/language';
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { classHighlighter } from '@lezer/highlight';
import { generate, literal } from './guided.cjs';

export function playground(data, { button, box, label, element, post, vscode, app }) {
  const { entry, play, enabled } = data;
  const isJava = entry.language === 'java';
  const lang = isJava ? 'Java' : 'Python';
  const schema = entry.playground;
  const draft = play.draft;
  const fields = (draft.fields ??= {});
  const send = (action, value) =>
    vscode.postMessage({ action: 'play.' + action, key: entry.key, draft, value });
  const toggle = (name, content) => element('details', 'drawer', element('summary', '', name), content);
  const interpreter = button('Choose ' + lang, () => send('choose'), null, 'small interpreter');
  const editor = box('editor');
  const form = box('form');
  const validation = element('p', 'invalid');
  validation.setAttribute('role', 'alert');
  const stdin = element('textarea', 'stdin');
  stdin.value = draft.stdin;
  stdin.rows = 3;
  stdin.maxLength = 65536;
  stdin.placeholder = 'One line per input() call';
  stdin.setAttribute('aria-label', 'Standard input');
  stdin.oninput = () => {
    draft.stdin = stdin.value;
    send('draft');
  };
  const input = toggle('Standard input', stdin);
  input.open = !!draft.stdin;
  const consoleBox = box('console');
  const historyBox = box('runs');
  const runs = toggle('Execution history', historyBox);
  const run = button('▶ Run', () => send('run'), null, 'primary', 'Run snippet (Ctrl+Enter or Cmd+Enter)');
  const stop = button('■ Stop', () => send('stop'), null, 'danger');
  const copy = button('Copy', () => post('copy', draft.code), null, 'small');
  const insert = button(
    'Insert',
    () => send('insert'),
    null,
    'small',
    'Insert at the ' + lang + ' cursor or open an untitled file',
  );
  const reset = button(
    'Reset',
    () => {
      for (const key of Object.keys(fields)) delete fields[key];
      stdin.value = draft.stdin = entry.key === 'input' ? '21\n' : '';
      input.open = !!draft.stdin;
      switchMode(false, entry.example);
      send('reset');
    },
    null,
    'small',
    'Restore the original example',
  );
  const guided = button('Guided', () => switchMode(true), null, 'small');
  const free = button('Code', () => switchMode(false), null, 'small');
  const modes = box('toolbar', schema ? box('modes', free, guided) : label(isJava ? 'Java · JDK 11+' : lang));
  const old = element('span', 'muted', 'Code changed since this run');
  let cm;
  let generated = '';
  let result;
  let invalid = false;
  const isGuided = () => draft.mode === 'guided';
  const busy = () => ['running', 'installing'].includes(result?.status);
  function sync() {
    const running = busy();
    run.hidden = running;
    stop.hidden = !running;
    run.disabled = !play.trusted || invalid || !draft.code.trim() || draft.code.length > 65536;
    reset.disabled = running;
    interpreter.disabled = running || !play.trusted;
    insert.disabled = copy.disabled = invalid;
    old.hidden = !result?.code || result.code === draft.code;
  }
  function changed() {
    sync();
    send('draft');
  }
  function edit(text) {
    cm?.destroy();
    cm = new EditorView({
      parent: editor,
      state: EditorState.create({
        doc: text,
        extensions: [
          EditorView.cspNonce.of(app.dataset.nonce || ''),
          lineNumbers(),
          highlightActiveLine(),
          history(),
          isJava ? java() : python(),
          indentUnit.of('    '),
          indentOnInput(),
          bracketMatching(),
          closeBrackets(),
          syntaxHighlighting(classHighlighter),
          EditorView.contentAttributes.of({ 'aria-label': lang + ' code', spellcheck: 'false' }),
          EditorState.transactionFilter.of((tr) => (tr.docChanged && tr.newDoc.length > 65536 ? [] : tr)),
          keymap.of([
            {
              key: 'Mod-Enter',
              run: () => {
                if (!busy()) run.click();
                return true;
              },
            },
            ...closeBracketsKeymap,
            ...defaultKeymap,
            ...historyKeymap,
            indentWithTab,
          ]),
          EditorView.updateListener.of((update) => {
            if (update.docChanged && !isGuided()) {
              draft.code = update.state.doc.toString();
              changed();
            }
          }),
        ],
      }),
    });
  }
  function buildForm() {
    const controls = box('controls');
    const preview = element('pre', 'generated');
    form.replaceChildren(controls, label('Generated Python'), preview);
    const values = Object.create(null);
    function update() {
      try {
        const parsed = Object.create(null);
        for (const { type, name, label, options } of schema.inputs) {
          const control = values[name];
          let value = control.value;
          if (type === 'boolean') value = control.checked;
          else if (type === 'select') value = options[control.selectedIndex];
          else if (type === 'array') {
            try {
              value = JSON.parse(value);
            } catch {
              throw Error(label + ' needs a JSON array, e.g. [1, 2, 3].');
            }
          } else if (type === 'number' || type === 'integer') value = control.valueAsNumber;
          parsed[name] = value;
        }
        const code = generate(schema, parsed);
        if (code.length > 65536) throw Error('Shorten the inputs to generate a smaller snippet.');
        preview.textContent = draft.code = generated = code;
        invalid = false;
        validation.textContent = '';
      } catch (err) {
        invalid = true;
        preview.textContent = '';
        validation.textContent = err.message;
      }
      changed();
    }
    for (const { name, label: caption, type, options, default: initial } of schema.inputs) {
      const control = (values[name] = element(type === 'select' ? 'select' : 'input', ''));
      if (type === 'select') {
        for (const value of options) control.add(new Option(literal(value), JSON.stringify(value)));
        control.value = fields[name] ?? JSON.stringify(initial);
      } else if (type === 'boolean') {
        control.type = 'checkbox';
        control.checked = fields[name] ?? initial;
      } else {
        if (['integer', 'number'].includes(type)) {
          control.type = 'number';
          control.step = type === 'integer' ? '1' : 'any';
        }
        control.value = fields[name] ?? (type === 'array' ? JSON.stringify(initial) : String(initial));
        control.maxLength = 8192;
      }
      control.oninput = () => {
        fields[name] = type === 'boolean' ? control.checked : control.value;
        update();
      };
      controls.append(element('label', type, element('span', '', caption), control));
    }
    update();
  }
  function switchMode(useForm, text) {
    draft.mode = useForm ? 'guided' : 'code';
    editor.hidden = useForm;
    form.hidden = !useForm;
    for (const [b, active] of [
      [free, !useForm],
      [guided, useForm],
    ]) {
      b.setAttribute('aria-pressed', String(active));
      b.disabled = active;
    }
    if (useForm) {
      buildForm();
      return;
    }
    invalid = false;
    validation.textContent = '';
    const next = text ?? (generated || draft.code);
    if (!cm) {
      edit(next);
    } else if (cm.state.doc.toString() !== next) {
      cm.dispatch({ changes: { from: 0, to: cm.state.doc.length, insert: next } });
    }
    draft.code = next;
    cm.requestMeasure();
    changed();
  }
  function showHistory(rows) {
    runs.querySelector('summary').textContent = 'Execution history (' + rows.length + ')';
    historyBox.replaceChildren(
      element(
        'p',
        'muted',
        play.historyEnabled
          ? 'Code and timing only · stored in this workspace'
          : 'History is off in Settings.',
      ),
    );
    for (const row of rows) {
      const restore = button(
        new Date(row.time).toLocaleString() + ' · ' + row.status,
        () => {
          stdin.value = draft.stdin = '';
          switchMode(false, row.code);
          editor.scrollIntoView({ block: 'nearest' });
        },
        null,
        'small restore',
        'Restore code without running',
      );
      restore.append(element('small', 'muted', row.code.split('\n').at(-1).slice(0, 65)));
      historyBox.append(
        box(
          'toolbar',
          restore,
          button('Delete', () => send('delete', row.id), null, 'small danger'),
        ),
      );
    }
  }
  function output(state) {
    result = state.result;
    const path = state.runtime;
    const parts = path?.split(/[\\/]/);
    const version = result?.versions?.python;
    interpreter.title = path ?? 'Detect on first run or choose an interpreter';
    interpreter.textContent =
      (version ? lang + ' ' + version : lang) + ' · ' + (parts ? parts.slice(-2).join('/') : 'Auto') + ' ▾';
    sync();
    if (!busy()) showHistory(state.history);
    if (!result) {
      consoleBox.replaceChildren(
        label('Output'),
        element('p', 'muted', 'Run the snippet to see its output here.'),
      );
      return;
    }
    const { status, stdout, stderr, image, missing, ms } = result;
    const title = {
      success: 'Completed',
      running: 'Running…',
      stopped: 'Stopped',
      failed: 'Failed',
      timeout: 'Timed out',
      limit: 'Output limit reached (256 KB)',
      installing: 'Installing…',
    }[status];
    const summary = element('span', 'status ' + status, title + (ms !== undefined ? ' · ' + ms + ' ms' : ''));
    summary.setAttribute('role', 'status');
    const content = box('streams');
    if (stdout) content.append(element('pre', 'stdout', stdout));
    if (stderr) content.append(element('pre', 'stderr', stderr));
    if (!stdout && !stderr && !image && !busy())
      content.append(element('p', 'muted', 'No output. Try print() to display a value.'));
    consoleBox.replaceChildren(box('toolbar spread', label('Output'), summary), old, content);
    if (busy()) content.scrollTop = content.scrollHeight;
    if (image) {
      const plot = element('img', 'plot');
      plot.alt = 'Matplotlib figure from this run';
      plot.src = 'data:image/png;base64,' + image;
      consoleBox.append(plot);
    }
    if (missing) {
      consoleBox.append(
        box(
          'toolbar',
          button('Install ' + missing, () => send('install'), null, 'small'),
          button('Change environment', () => send('choose'), null, 'small'),
          button('Copy pip command', () => send('pipCopy'), null, 'small'),
        ),
      );
    }
    if (enabled && result.code && !busy()) {
      consoleBox.append(
        box(
          'toolbar',
          button(status === 'success' ? 'Explain result' : 'Explain error', 'explain', null, 'small'),
          status !== 'success' && button('Suggest fix', 'fix', null, 'small'),
        ),
      );
    }
  }

  const node = box(
    'insight playground',
    label(
      (isJava ? 'java.lang' : entry.library).replace('base_python', 'Python') +
        ' / ' +
        entry.group.replaceAll('_', ' '),
    ),
    element('h1', '', entry.key),
    !play.trusted && box('note', 'Restricted Mode · Trust this workspace to run ' + lang + '.'),
    box('toolbar spread', modes, interpreter),
    form,
    editor,
    validation,
    box('toolbar actions', run, stop, box('grow'), reset, copy, insert),
    input,
    consoleBox,
    runs,
    toggle(
      'Original example',
      box(
        '',
        element('pre', '', entry.example),
        label('Expected behavior'),
        element('pre', '', entry.output || entry.description),
        element('p', 'muted', entry.note),
      ),
    ),
  );
  output(play);
  switchMode(!!schema && isGuided());
  return { node, output, destroy: () => cm?.destroy() };
}
