import * as vscode from 'vscode';
import { createHash, randomBytes } from 'node:crypto';
import { compact, direct, endpoint, providers, type Profile, type Provider, type Turn } from './providers';
import { answerPreferences } from './answers';
import { signInCode } from './signInCode';
import type { Insight } from '../data/insightsLoader';

const host = 'https://code-insights-ai-api.shailpatel2709.workers.dev';
const sessionKey = 'v1.session';
const profileKey = (owner: string, id: string) => 'v1.profile.' + owner + '.' + id;
type Session = { token: string; email: string; account: string };
type Account = {
  email: string;
  paid: boolean;
  remaining: number;
  quota: number;
  status: string;
  end?: number;
  test: boolean;
};
export type Mode = 'hosted' | Provider;
export const enabled = () =>
  vscode.workspace.getConfiguration('code-insights').get<boolean>('aiEnabled', true);
const unavailable = 'Account service unavailable. Check your connection and the Code Insights service setup.';

export class AiClient {
  account?: Account;
  private pending?: (uri: vscode.Uri) => void;
  private signingIn?: Promise<Session | undefined>;
  private billingUntil = 0;
  constructor(private readonly context: vscode.ExtensionContext) {}
  get mode(): Mode {
    return this.context.globalState.get<Mode>('aiMode', 'hosted');
  }
  get label() {
    return this.mode === 'hosted' ? 'Code Insights' : providers[this.mode].label;
  }
  async cached(): Promise<Session | undefined> {
    const value = await this.context.secrets.get(sessionKey);
    return value ? JSON.parse(value) : undefined;
  }
  private async call<T>(route: string, payload: unknown, token?: string, signal?: AbortSignal): Promise<T> {
    if (!enabled()) {
      throw new Error('Ask AI is disabled in settings.');
    }
    const response = await fetch(host + '/code-insights/v1/' + route, {
      method: 'POST',
      redirect: 'error',
      signal: signal ?? AbortSignal.timeout(15000),
      headers: {
        'Content-Type': 'application/json',
        'X-Code-Insights-Version': this.context.extension.packageJSON.version,
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      body: JSON.stringify(payload),
    });
    if (response.status === 401 && token) {
      if ((await this.cached())?.token === token) {
        await this.context.secrets.delete(sessionKey);
        this.account = undefined;
      }
      throw new Error('Session expired. Sign in to Ask AI again.');
    }
    if (response.status === 404 || !response.headers.get('content-type')?.includes('application/json')) {
      throw new Error(unavailable);
    }
    const result = (await response.json()) as T & { error?: string };
    if (!response.ok) {
      throw new Error(result.error || unavailable);
    }
    return result;
  }
  handleUri(uri: vscode.Uri) {
    this.pending?.(uri);
  }
  signIn() {
    return (this.signingIn ??= this.connect().finally(() => {
      this.signingIn = undefined;
    }));
  }
  private async connect() {
    if (!enabled()) {
      throw new Error('Ask AI is disabled in settings.');
    }
    const previous = await this.cached();
    if (previous) {
      return previous;
    }
    const go = await vscode.window.showInformationMessage(
      'Sign in with Google for Ask AI?',
      {
        modal: true,
        detail:
          'Code Insights uses your verified email for account and billing notices. Hosted chat sends your messages and selected reference to Code Insights. Personal keys send them directly to your chosen provider.',
      },
      'Continue',
    );
    if (!go) {
      return;
    }
    const proof = randomBytes(32).toString('hex');
    const challenge = createHash('sha256').update(proof).digest('hex');
    let health: Response;
    try {
      health = await fetch(host + '/health', { redirect: 'error', signal: AbortSignal.timeout(8000) });
    } catch {
      throw new Error('Could not reach Code Insights. Check your connection and try signing in again.');
    }
    if (!health.ok) {
      throw new Error(
        'Code Insights sign-in is temporarily unavailable (HTTP ' + health.status + '). Try again later.',
      );
    }
    const service = (await health.json().catch(() => null)) as { version?: number } | null;
    if (service?.version !== 1) {
      throw new Error(
        'The connected Code Insights service does not support v1 sign-in. Please contact Lenex support.',
      );
    }
    const code = await this.requestCode(challenge);
    if (!code) {
      return;
    }
    const session = await this.call<Session>('exchange', { proof, code: code.trim() });
    if (!session.token || !/^[a-f0-9]{64}$/.test(session.account) || !session.email) {
      throw new Error(unavailable);
    }
    await this.context.secrets.store(sessionKey, JSON.stringify(session));
    return session;
  }
  private async requestCode(challenge: string) {
    const url = new URL('/auth', host);
    url.searchParams.set('challenge', challenge);
    const scheme = vscode.env.uriScheme;
    url.searchParams.set('editor', scheme);
    const cancel = new vscode.CancellationTokenSource();
    let deliver!: (code: string) => void;
    const automatic = new Promise<string>((resolve) => {
      deliver = resolve;
    });
    this.pending = (uri) => {
      const code = signInCode(uri, scheme, challenge);
      if (code) {
        deliver(code);
      }
    };
    const timer = setTimeout(() => cancel.cancel(), 13 * 60_000);
    try {
      if (!(await vscode.env.openExternal(vscode.Uri.parse(url.href)))) {
        throw new Error('Could not open the sign-in page.');
      }
      const manual = vscode.window.showInputBox(
        {
          title: 'Sign in to Code Insights',
          prompt: 'Continue in VS Code from your browser, or paste your one-time code here and press Enter.',
          password: true,
          ignoreFocusOut: true,
          validateInput: (value) =>
            value && !/^[a-f0-9]{64}$/.test(value.trim()) ? 'Paste the complete one-time code.' : undefined,
        },
        cancel.token,
      );
      return await Promise.race([automatic, manual]);
    } finally {
      this.pending = undefined;
      clearTimeout(timer);
      cancel.cancel();
      cancel.dispose();
    }
  }
  async signOut(all = false) {
    const session = await this.cached();
    if (!session) {
      return;
    }
    try {
      await this.call(all ? 'logout-all' : 'logout', {}, session.token);
    } finally {
      this.account = undefined;
      await this.context.secrets.delete(sessionKey);
    }
  }
  async usage() {
    const session = await this.cached();
    if (!session) {
      return;
    }
    const info = await this.call<Account>('account', {}, session.token);
    if ((await this.cached())?.token === session.token) {
      this.account = info;
    }
  }
  async returnedFromBilling() {
    if (Date.now() > this.billingUntil || !enabled()) {
      return false;
    }
    const previous = this.account?.paid;
    await this.usage();
    if (previous !== this.account?.paid) {
      this.billingUntil = 0;
      if (this.account?.paid) {
        void vscode.window.showInformationMessage('Code Insights Plus is active.');
      }
    }
    return true;
  }
  async billing() {
    const session = await this.signIn();
    if (!session) {
      return;
    }
    const info = (this.account = await this.call<Account>('account', {}, session.token));
    const manage = 'Manage plan and billing on lenex.dev';
    const choices = [
      manage,
      'Refresh usage',
      'Configure provider',
      'Sign out',
      'Sign out everywhere',
      'Delete Code Insights account',
    ];
    const choice = await vscode.window.showQuickPick(choices, {
      title: info.email + (info.test ? ' · Razorpay test mode' : ''),
      placeHolder:
        (info.paid ? 'Plus' : 'Free') +
        ' · ' +
        info.remaining +
        ' of ' +
        info.quota +
        ' left this month (UTC)' +
        (info.paid && info.end
          ? ' · Paid through ' + new Date(info.end * 1000).toLocaleDateString()
          : info.status !== 'free'
            ? ' · ' + info.status
            : ''),
    });
    if (choice === manage) {
      const { code } = await this.call<{ code: string }>('billing-link', {}, session.token);
      if (!/^[a-f0-9]{64}$/.test(code)) {
        throw new Error('Invalid billing link.');
      }
      this.billingUntil = Date.now() + 15 * 60000;
      if (!(await vscode.env.openExternal(vscode.Uri.parse('https://lenex.dev/billing/#' + code)))) {
        this.billingUntil = 0;
        throw new Error('Could not open billing. Visit https://lenex.dev/billing/ and sign in with Google.');
      }
    } else if (choice === 'Delete Code Insights account') {
      const confirmed = await vscode.window.showWarningMessage(
        'Delete your Code Insights account?',
        {
          modal: true,
          detail:
            'Removes your account email and revokes all sessions. Monthly usage remains until the next reset. Local chat files and provider keys are separate and stay on this machine.',
        },
        'Delete account',
      );
      if (confirmed) {
        await this.call('delete-account', {}, session.token);
        await this.context.secrets.delete(sessionKey);
        this.account = undefined;
      }
    } else if (choice === 'Refresh usage') {
      await this.billing();
    } else if (choice === 'Configure provider') {
      await this.configure();
    } else if (choice?.startsWith('Sign out')) {
      await this.signOut(choice === 'Sign out everywhere');
    }
  }
  async configure(remove = false) {
    const items = (Object.keys(providers) as Provider[]).map((id) => ({
      label: providers[id].label,
      id: id as Mode,
      description: 'Your API key · provider billing',
    }));
    if (!remove) {
      items.unshift({
        label: 'Code Insights',
        id: 'hosted',
        description: '10 free answers per month · Manage Plus on lenex.dev',
      });
    }
    const pick = await vscode.window.showQuickPick(items, {
      title: remove ? 'Remove API key' : 'Choose how to pay for Ask AI',
    });
    if (!pick) {
      return;
    }
    const id = pick.id;
    if (id !== 'hosted') {
      const owner = await this.signIn();
      if (!owner) {
        return;
      }
      const secret = profileKey(owner.account, id);
      if (remove) {
        await this.context.secrets.delete(secret);
        if (this.mode === id) {
          await this.context.globalState.update('aiMode', 'hosted');
        }
        return;
      }
      const stored = await this.context.secrets.get(secret);
      const previous: Profile | undefined = stored ? JSON.parse(stored) : undefined;
      const selected = providers[id];
      let url = selected.url;
      if (id === 'custom') {
        const input = await vscode.window.showInputBox({
          title: 'Trusted OpenAI-compatible HTTPS API base URL',
          value: previous?.url,
          placeHolder: 'https://provider.example/v1',
          validateInput: (value) => {
            try {
              endpoint(value);
              return;
            } catch {
              return 'Provide a valid HTTPS base URL.';
            }
          },
        });
        if (!input) {
          return;
        }
        url = endpoint(input);
      }
      const model = (
        await vscode.window.showInputBox({
          title: 'Model ID for ' + pick.label,
          value: previous?.model ?? selected.model,
          ignoreFocusOut: true,
        })
      )?.trim();
      if (!model) {
        return;
      }
      const reuse = previous?.url === url;
      const input = await vscode.window.showInputBox({
        title: 'API key for ' + new URL(url).host,
        password: true,
        ignoreFocusOut: true,
        prompt:
          'Sent directly to this provider. Stored in VS Code SecretStorage.' +
          (reuse ? ' Leave blank to keep the saved key.' : ''),
      });
      if (input === undefined) {
        return;
      }
      const key = input.trim() || (reuse && previous?.key);
      if (!key) {
        return;
      }
      await this.context.secrets.store(secret, JSON.stringify({ provider: id, key, model, url }));
    }
    await this.context.globalState.update('aiMode', id);
    void vscode.window.showInformationMessage('Ask AI now uses ' + pick.label + '.');
  }
  async ask(
    session: Session,
    entry: Insight,
    history: Turn[],
    question: string,
    preferences: ReturnType<typeof answerPreferences>,
    general: boolean,
    force: boolean,
    cancel: AbortSignal,
  ) {
    if (!enabled()) {
      throw new Error('Ask AI is disabled in settings.');
    }
    const signal = AbortSignal.any([cancel, AbortSignal.timeout(60000)]);
    const { messages, summary, omitted } = compact(history, question, force);
    // The published Worker accepts a single legacy style. Include the full
    // preferences on this request only, keeping saved questions unchanged.
    messages[messages.length - 1].content += '\n\nAnswer preferences: ' + preferences.instruction;
    const reference = general
      ? ''
      : [entry.language, entry.key, entry.signature, entry.description, entry.returns, entry.note]
          .join('\n')
          .slice(0, 1000);
    const context = reference + (summary ? '\nEarlier chat excerpts:\n' + summary : '');
    const mode = this.mode;
    if (mode === 'hosted') {
      const data = await this.call<{ answer: string; paid: boolean; remaining: number; quota: number }>(
        'chat',
        { context, messages, style: preferences.detail },
        session.token,
        signal,
      );
      if (!data.answer) {
        throw new Error('No answer was returned.');
      }
      this.account = {
        email: session.email,
        paid: data.paid,
        remaining: data.remaining,
        quota: data.quota,
        status: data.paid ? 'active' : 'free',
        test: this.account?.test ?? false,
      };
      return { text: data.answer, omitted };
    }
    const profile = await this.context.secrets.get(profileKey(session.account, mode));
    if (!profile) {
      throw new Error('Configure your provider key before sending.');
    }
    await this.call('session', {}, session.token, signal);
    const system =
      'Teach programming in the language of the reference or question. Answer accurately in a ' +
      preferences.detail +
      ' style. Do not claim to run code. Use Markdown.\n' +
      context;
    return { text: await direct(JSON.parse(profile), system, messages, signal), omitted };
  }
}
