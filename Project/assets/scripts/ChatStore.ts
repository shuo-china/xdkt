/** Client-side chat state. Pure logic (no engine imports) so it can be unit-tested in node. */

export type ChatChannelId = 'world' | 'local';
export type ChatTabName = '综合' | '世界' | '当前';

export interface ChatEntry {
    id: number;
    channel: ChatChannelId;
    roomId?: string;
    userId: number;
    nickname: string;
    text: string;
    ts: number;
}

export interface ChatRejection {
    code: string;
    message: string;
    retryAfterMs?: number;
}

export const CHAT_MAX_TEXT = 30;
export const CHAT_MIN_INTERVAL_MS = 2000;
export const CHAT_WORLD_MIN_INTERVAL_MS = 5000;
export const CHAT_WORLD_KEEP = 100;
export const CHAT_ROOM_KEEP = 50;

export function cleanChatText(value: unknown): string {
    if (typeof value !== 'string') return '';
    return value.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, '').trim();
}

export function chatTextLength(text: string): number {
    // Array.from (not spread): the Creator build transpiles spread in loose mode.
    return Array.from(text).length;
}

export function tabChannel(tab: ChatTabName): ChatChannelId {
    return tab === '当前' ? 'local' : 'world';
}

function parseEntry(raw: any): ChatEntry | null {
    if (!raw || typeof raw !== 'object') return null;
    const id = Number(raw.id);
    const channel = raw.channel === 'world' || raw.channel === 'local' ? raw.channel : null;
    const text = typeof raw.text === 'string' ? raw.text : '';
    if (!Number.isFinite(id) || !channel || !text) return null;
    const entry: ChatEntry = {
        id,
        channel,
        userId: Number(raw.userId) || 0,
        nickname: String(raw.nickname || ''),
        text,
        ts: Number(raw.ts) || 0,
    };
    if (typeof raw.roomId === 'string') entry.roomId = raw.roomId;
    return entry;
}

function capped(list: ChatEntry[], keep: number): ChatEntry[] {
    return list.length > keep ? list.slice(list.length - keep) : list;
}

export function chatEntryKey(entry: Pick<ChatEntry, 'channel'> & Partial<Pick<ChatEntry, 'id' | 'ts'>>): string {
    // Message IDs restart with the server process. The original timestamp also survives history replay.
    return `${entry.channel}:${entry.ts ?? 0}:${entry.id}`;
}

function compareEntries(a: ChatEntry, b: ChatEntry): number {
    return a.ts - b.ts || a.id - b.id;
}

export class ChatStore {
    private world: ChatEntry[] = [];
    private local: ChatEntry[] = [];
    private roomId: string | null = null;
    private lastSendAt = -Infinity;
    private readonly listeners = new Set<() => void>();
    private readonly liveListeners = new Set<(entry: ChatEntry) => void>();
    private readonly rejectListeners = new Set<(r: ChatRejection) => void>();

    constructor(private readonly now: () => number = () => Date.now()) {}

    get currentRoomId(): string | null {
        return this.roomId;
    }

    subscribe(fn: () => void): () => void {
        this.listeners.add(fn);
        return () => this.listeners.delete(fn);
    }

    subscribeLive(fn: (entry: ChatEntry) => void): () => void {
        this.liveListeners.add(fn);
        return () => this.liveListeners.delete(fn);
    }

    subscribeRejections(fn: (r: ChatRejection) => void): () => void {
        this.rejectListeners.add(fn);
        return () => this.rejectListeners.delete(fn);
    }

    private notify(): void {
        for (const fn of this.listeners) {
            try { fn(); } catch { /* keep dispatch resilient */ }
        }
    }

    /** Server `chat.message`. Replays of the same message are ignored. */
    receive(raw: any): boolean {
        const entry = parseEntry(raw);
        if (!entry) return false;
        const key = chatEntryKey(entry);
        if (entry.channel === 'world') {
            if (this.world.some(m => chatEntryKey(m) === key)) return false;
            this.world = capped(this.world.concat(entry).sort(compareEntries), CHAT_WORLD_KEEP);
        } else {
            if (this.roomId && entry.roomId && entry.roomId !== this.roomId) return false;
            if (this.local.some(m => chatEntryKey(m) === key)) return false;
            if (entry.roomId) this.roomId = entry.roomId;
            this.local = capped(this.local.concat(entry).sort(compareEntries), CHAT_ROOM_KEEP);
        }
        this.notify();
        for (const fn of this.liveListeners) {
            try { fn(entry); } catch { /* bubble rendering must not interrupt chat */ }
        }
        return true;
    }

    /** Server `chat.history`. World merges (reconnect); local replaces (new room). */
    applyHistory(channel: unknown, messages: unknown, roomId?: unknown): void {
        const parsed = (Array.isArray(messages) ? messages : []).map(parseEntry).filter((m): m is ChatEntry => !!m);
        if (channel === 'world') {
            const byKey = new Map<string, ChatEntry>();
            for (const m of this.world.concat(parsed.filter(m => m.channel === 'world'))) byKey.set(chatEntryKey(m), m);
            this.world = capped(Array.from(byKey.values()).sort(compareEntries), CHAT_WORLD_KEEP);
        } else if (channel === 'local') {
            this.roomId = typeof roomId === 'string' && roomId ? roomId : null;
            this.local = capped(parsed.filter(m => m.channel === 'local').sort(compareEntries), CHAT_ROOM_KEEP);
        } else {
            return;
        }
        this.notify();
    }

    /** Clear the current-map channel, e.g. on entering a single-player map. */
    resetLocal(): void {
        if (!this.local.length && this.roomId === null) return;
        this.local = [];
        this.roomId = null;
        this.notify();
    }

    rejected(raw: any): void {
        const rejection: ChatRejection = {
            code: String(raw?.code || 'REJECTED'),
            message: String(raw?.message || '发送失败'),
        };
        if (Number.isFinite(Number(raw?.retryAfterMs))) rejection.retryAfterMs = Number(raw.retryAfterMs);
        for (const fn of this.rejectListeners) {
            try { fn(rejection); } catch { /* keep dispatch resilient */ }
        }
    }

    /** Latest `limit` messages for a tab, oldest first. */
    view(tab: ChatTabName, limit: number): ChatEntry[] {
        let list: ChatEntry[];
        if (tab === '世界') list = this.world;
        else if (tab === '当前') list = this.local;
        else list = this.world.concat(this.local).sort(compareEntries);
        return limit > 0 ? list.slice(Math.max(0, list.length - limit)) : [];
    }

    /** Local pre-check mirroring the server rules. Returns cleaned text or an error message. */
    validateDraft(raw: string, channel: ChatChannelId = 'local'): { ok: true; text: string } | { ok: false; message: string } {
        const text = cleanChatText(raw);
        if (!text) return { ok: false, message: '请输入聊天内容' };
        if (chatTextLength(text) > CHAT_MAX_TEXT) return { ok: false, message: `每条最多 ${CHAT_MAX_TEXT} 字` };
        const interval = channel === 'world' ? CHAT_WORLD_MIN_INTERVAL_MS : CHAT_MIN_INTERVAL_MS;
        const wait = interval - (this.now() - this.lastSendAt);
        if (wait > 0) return { ok: false, message: `发言太快，请 ${Math.ceil(wait / 1000)} 秒后再试` };
        return { ok: true, text };
    }

    markSent(sentAt = this.now()): void {
        this.lastSendAt = sentAt;
    }
}
