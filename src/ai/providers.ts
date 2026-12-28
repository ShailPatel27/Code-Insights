import type { ChatMessage } from './chatStore';
export const providers = {
  openai: { label: 'OpenAI', model: 'gpt-4.1-mini', url: 'https://api.openai.com/v1/responses' },
  gemini: {
    label: 'Google Gemini',
    model: 'gemini-3.5-flash-lite',
    url: 'https://generativelanguage.googleapis.com/v1beta/models/',
  },
  claude: {
    label: 'Anthropic Claude',
    model: 'claude-haiku-4-5',
    url: 'https://api.anthropic.com/v1/messages',
  },
  custom: { label: 'OpenAI-compatible API', model: '', url: '' },
};
export type Provider = keyof typeof providers;
export type Profile = { provider: Provider; key: string; model: string; url: string };
export type Turn = Pick<ChatMessage, 'role' | 'content'>;

export function endpoint(input: string) {
  const url = new URL(input);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new Error('Use an HTTPS base URL without credentials, query or fragment.');
  }
  return url.href.replace(/\/+$/, '').replace(/\/chat\/completions$/, '') + '/chat/completions';
}

type Result = {
  output_text?: string;
  output?: { content?: { text?: string }[] }[];
  content?: { type: string; text?: string }[];
  candidates?: { content?: { parts?: { thought?: boolean; text?: string }[] } }[];
  choices?: { message?: { content?: string } }[];
};
export async function direct(profile: Profile, system: string, messages: Turn[], signal: AbortSignal) {
  const { provider, key, model } = profile;
  let url = providers[provider].url;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  let body: object;
  switch (provider) {
    case 'gemini':
      url += encodeURIComponent(model) + ':generateContent';
      headers['x-goog-api-key'] = key;
      body = {
        systemInstruction: { parts: [{ text: system }] },
        contents: messages.map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }],
        })),
      };
      break;
    case 'claude':
      headers['x-api-key'] = key;
      headers['anthropic-version'] = '2023-06-01';
      body = { model, system, messages, max_tokens: 3072 };
      break;
    case 'custom':
      url = endpoint(profile.url);
      headers.Authorization = 'Bearer ' + key;
      body = { model, messages: [{ role: 'system', content: system }, ...messages] };
      break;
    case 'openai':
      headers.Authorization = 'Bearer ' + key;
      body = { model, instructions: system, input: messages, store: false };
      break;
  }
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    redirect: 'error',
    signal,
  });
  if (!res.ok) {
    const reason =
      res.status === 429
        ? 'Check your provider quota or try again later.'
        : [401, 403].includes(res.status)
          ? 'Check the API key and model access.'
          : 'Check your model and endpoint or try again.';
    throw new Error(providers[provider].label + ' (' + res.status + '). ' + reason);
  }
  const data = (await res.json()) as Result;
  const answer =
    provider === 'openai'
      ? (data.output_text ??
        data.output
          ?.flatMap((o) => o.content ?? [])
          .map((c) => c.text)
          .join(''))
      : provider === 'claude'
        ? data.content
            ?.filter((c) => c.type === 'text')
            .map((c) => c.text)
            .join('')
        : provider === 'gemini'
          ? data.candidates?.[0]?.content?.parts
              ?.filter((p) => !p.thought)
              .map((p) => p.text)
              .join('')
          : data.choices?.[0]?.message?.content;
  if (typeof answer !== 'string' || !answer.trim()) {
    throw new Error('The provider returned no text. Check the model or retry.');
  }
  return answer;
}

// Keep whole recent exchanges and deterministic excerpts of older turns. No second billed request.
export function compact(history: Turn[], question: string, force = false) {
  if (!question.trim() || question.length > 8000) {
    throw new Error('Enter a question of up to 8,000 characters.');
  }
  let budget = (force ? 10000 : 17000) - question.length;
  let first = history.length;
  while (first >= 2 && history.length - first < (force ? 4 : 20)) {
    const cost = history[first - 1].content.length + history[first - 2].content.length;
    if (cost > budget) {
      break;
    }
    budget -= cost;
    first -= 2;
  }
  const messages = history.slice(first).map(({ role, content }) => ({ role, content }));
  messages.push({ role: 'user', content: question });
  const summary = history
    .slice(Math.max(0, first - 10), first)
    .map((m) => m.role + ': ' + m.content.replace(/\s+/g, ' ').slice(0, 155))
    .join('\n');
  return { messages, summary, omitted: first };
}
