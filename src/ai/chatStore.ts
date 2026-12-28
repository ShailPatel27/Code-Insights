import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import { join } from 'node:path';
import { canonical } from '../data/insightsLoader';

export type ChatMessage = { role: 'user' | 'assistant'; content: string; createdAt: string };
export type SavedChat = {
  id: string;
  title: string;
  functionKey: string;
  updatedAt: string;
  messages: ChatMessage[];
  compact?: boolean;
  omitted?: number;
  parent?: string;
};
const ttl = 30 * 86400000;
export const temporary = (chat: SavedChat) => chat.id.startsWith('temp-');
function title(question: string) {
  return question.replace(/\s+/g, ' ').trim().slice(0, 55) || 'New chat';
}
function valid(chat: SavedChat) {
  return (
    chat &&
    typeof chat.id === 'string' &&
    typeof chat.functionKey === 'string' &&
    typeof chat.title === 'string' &&
    typeof chat.updatedAt === 'string' &&
    Array.isArray(chat.messages) &&
    chat.messages.every((m) => m && ['assistant', 'user'].includes(m.role) && typeof m.content === 'string')
  );
}
export class ChatStore {
  private readonly path: string;
  private readonly temp = new Map<string, SavedChat>();
  constructor(
    private root: string,
    readonly owner: string,
  ) {
    if (!/^[a-f0-9]{64}$/.test(owner)) {
      throw new Error('Sign in again to access chat history.');
    }
    this.path = join(root, 'chats-' + owner + '.json');
  }
  private read(): SavedChat[] {
    if (!fs.existsSync(this.path)) {
      return [];
    }
    try {
      const data: SavedChat[] = JSON.parse(fs.readFileSync(this.path, 'utf8')).chats;
      if (!data.every(valid)) {
        throw new Error();
      }
      const kept = data.filter((c) => Date.parse(c.updatedAt) > Date.now() - ttl);
      if (kept.length !== data.length) {
        this.write(kept);
      }
      return kept;
    } catch {
      throw new Error('Chat history could not be read. The original file was preserved.');
    }
  }
  private write(chats: SavedChat[]) {
    fs.mkdirSync(this.root, { recursive: true });
    const staging = this.path + '.' + randomUUID() + '.tmp';
    fs.writeFileSync(staging, JSON.stringify({ chats }), { mode: 0o600 });
    fs.renameSync(staging, this.path);
  }
  list() {
    return [...this.read(), ...this.temp.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  get(id?: string) {
    return id ? (this.temp.get(id) ?? this.read().find((c) => c.id === id)) : undefined;
  }
  create(functionKey: string, ephemeral: boolean): SavedChat {
    return {
      id: (ephemeral ? 'temp-' : 'chat-') + randomUUID(),
      title: 'New chat',
      functionKey,
      updatedAt: new Date().toISOString(),
      messages: [],
    };
  }
  save(chat: SavedChat) {
    const next = { ...chat, updatedAt: new Date().toISOString() };
    if (temporary(next)) {
      this.temp.set(next.id, next);
    } else {
      this.write([next, ...this.read().filter((c) => c.id !== next.id)]);
    }
    return next;
  }
  // Only complete exchanges are committed. A branch copies the selected prefix and keeps its parent intact.
  branch(chat: SavedChat, count: number) {
    if (
      !Number.isInteger(count) ||
      count < 0 ||
      count > chat.messages.length ||
      (count && chat.messages[count - 1].role !== 'assistant')
    ) {
      throw new Error('Choose a completed checkpoint.');
    }
    return {
      ...this.create(chat.functionKey, temporary(chat)),
      parent: chat.id,
      compact: chat.compact,
      title: 'Branch · ' + chat.title.slice(0, 45),
      messages: chat.messages.slice(0, count),
    };
  }
  commit(chat: SavedChat, question: string, answer: string, omitted: number) {
    const createdAt = new Date().toISOString();
    return this.save({
      ...chat,
      omitted,
      title: chat.title === 'New chat' ? title(question) : chat.title,
      messages: [
        ...chat.messages,
        { role: 'user', content: question, createdAt },
        { role: 'assistant', content: answer, createdAt },
      ],
    });
  }
  delete(id: string) {
    if (!this.temp.delete(id)) {
      this.write(this.read().filter((c) => c.id !== id));
    }
  }
  get legacy() {
    return fs.existsSync(join(this.root, 'chats.json'));
  }
  importLegacy() {
    const original: SavedChat[] = JSON.parse(fs.readFileSync(join(this.root, 'chats.json'), 'utf8')).chats;
    const current = this.read();
    for (const chat of original.filter(valid)) {
      if (
        !temporary(chat) &&
        !current.some((c) => c.id === chat.id) &&
        Date.parse(chat.updatedAt) > Date.now() - ttl
      ) {
        current.push({ ...chat, functionKey: canonical(chat.functionKey) });
      }
    }
    this.write(current);
  }
}
