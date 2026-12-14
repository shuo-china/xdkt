import { wsHub } from './wsHub';
import { townPresence, TOWN_MAP_ID } from './townPresence';
import { fieldPresence } from './fieldPresence';

export type ChatChannelId = 'world' | 'local';

export interface ChatMessage {
    id: number;
    channel: ChatChannelId;
    roomId?: string;
    userId: number;
    nickname: string;
    text: string;
    ts: number;
}

export const CHAT_MAX_TEXT = 30;
export const CHAT_MIN_INTERVAL_MS = 2000;
export const CHAT_WORLD_MIN_INTERVAL_MS = 5000;
export const CHAT_WORLD_KEEP = 25;
export const CHAT_ROOM_KEEP = 25;
const CHAT_WORLD_BATCH_MS = 500;
const CHAT_WORLD_BATCH_THRESHOLD = 10;

interface ChatRoom {
    roomId: string;
    memberIds: number[];
}

/** Strip control/line-break characters and surrounding whitespace. */
export function cleanChatText(value: unknown): string {
    if (typeof value !== 'string') return '';
    return value.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, '').trim();
}

class ChatService {
    private nextId = 1;
    private world: ChatMessage[] = [];
    private rooms = new Map<string, ChatMessage[]>();
    private lastSentAt = new Map<number, number>();
    private minIntervalMs: number | null = null;
    private pendingWorldBatch: ChatMessage[] = [];
    private worldBatchTimer: ReturnType<typeof setTimeout> | null = null;

    /** Tests only: shorten the send interval to fill history quickly. */
    setMinIntervalForTest(ms: number | null): void {
        this.minIntervalMs = ms;
    }

    private flushWorldBatch(): void {
        this.worldBatchTimer = null;
        if (this.pendingWorldBatch.length === 0) return;
        const batch = this.pendingWorldBatch.splice(0);
        const recipients = wsHub.onlineUserIds();
        if (batch.length === 1) {
            wsHub.broadcastToUsers(recipients, { type: 'chat.message', message: batch[0] });
            return;
        }
        const binUsers: number[] = [];
        const legacyUsers: number[] = [];
        for (const uid of recipients) {
            if (wsHub.supportsBinary(uid)) binUsers.push(uid);
            else legacyUsers.push(uid);
        }
        if (binUsers.length > 0) {
            wsHub.broadcastToUsers(binUsers, { type: 'chat.batch', messages: batch });
        }
        if (legacyUsers.length > 0) {
            for (const m of batch) {
                wsHub.broadcastToUsers(legacyUsers, { type: 'chat.message', message: m });
            }
        }
    }

    private resolveRoom(userId: number): ChatRoom | null {
        if (townPresence.has(userId)) {
            return { roomId: `town:${TOWN_MAP_ID}`, memberIds: townPresence.memberIds() };
        }
        const field = fieldPresence.roomOf(userId);
        if (field) return { roomId: field.roomId, memberIds: field.memberIds };
        return null;
    }

    private reject(userId: number, code: string, message: string, extra: Record<string, unknown> = {}): void {
        wsHub.sendToUser(userId, { type: 'chat.rejected', code, message, ...extra });
    }

    send(userId: number, fallbackNickname: string, input: { channel?: unknown; text?: unknown }): void {
        const channel: ChatChannelId | null =
            input?.channel === 'world' ? 'world' : input?.channel === 'local' ? 'local' : null;
        if (!channel) {
            this.reject(userId, 'BAD_CHANNEL', '频道无效');
            return;
        }
        const text = cleanChatText(input?.text);
        if (!text) {
            this.reject(userId, 'EMPTY', '请输入聊天内容');
            return;
        }
        if ([...text].length > CHAT_MAX_TEXT) {
            this.reject(userId, 'TOO_LONG', `每条最多 ${CHAT_MAX_TEXT} 字`);
            return;
        }
        const now = Date.now();
        const effectiveMinInterval =
            this.minIntervalMs !== null
                ? this.minIntervalMs
                : channel === 'world'
                ? CHAT_WORLD_MIN_INTERVAL_MS
                : CHAT_MIN_INTERVAL_MS;
        const last = this.lastSentAt.get(userId);
        if (last !== undefined && now - last < effectiveMinInterval) {
            const retryAfterMs = effectiveMinInterval - (now - last);
            this.reject(userId, 'RATE_LIMIT', `发言太快，请 ${Math.ceil(retryAfterMs / 1000)} 秒后再试`, { retryAfterMs });
            return;
        }

        let room: ChatRoom | null = null;
        if (channel === 'local') {
            room = this.resolveRoom(userId) ?? { roomId: `self:${userId}`, memberIds: [userId] };
        }

        this.lastSentAt.set(userId, now);
        const nickname = (wsHub.nicknameOf(userId) || fallbackNickname || '').trim().slice(0, 32) || `少侠_${userId}`;
        const message: ChatMessage = {
            id: this.nextId++,
            channel,
            userId,
            nickname,
            text,
            ts: now,
        };
        if (room) message.roomId = room.roomId;

        const payload = { type: 'chat.message', message };
        if (channel === 'world') {
            this.world.push(message);
            if (this.world.length > CHAT_WORLD_KEEP) this.world.splice(0, this.world.length - CHAT_WORLD_KEEP);
            if (wsHub.onlineCount > CHAT_WORLD_BATCH_THRESHOLD) {
                this.pendingWorldBatch.push(message);
                if (!this.worldBatchTimer) {
                    this.worldBatchTimer = setTimeout(() => this.flushWorldBatch(), CHAT_WORLD_BATCH_MS);
                    this.worldBatchTimer.unref?.();
                }
            } else {
                wsHub.broadcastToUsers(wsHub.onlineUserIds(), payload);
            }
        } else if (room) {
            const list = this.rooms.get(room.roomId) ?? [];
            list.push(message);
            if (list.length > CHAT_ROOM_KEEP) list.splice(0, list.length - CHAT_ROOM_KEEP);
            this.rooms.set(room.roomId, list);
            wsHub.broadcastToUsers(room.memberIds, payload);
        }
    }

    sendWorldHistory(userId: number): void {
        wsHub.sendToUser(userId, { type: 'chat.history', channel: 'world', messages: this.world.slice() });
    }

    sendRoomHistory(userId: number): void {
        const room = this.resolveRoom(userId);
        wsHub.sendToUser(userId, {
            type: 'chat.history',
            channel: 'local',
            roomId: room?.roomId ?? null,
            messages: room ? (this.rooms.get(room.roomId) ?? []).slice() : [],
        });
    }

    forget(userId: number): void {
        const now = Date.now();
        const cooldownMs = this.minIntervalMs ?? CHAT_WORLD_MIN_INTERVAL_MS;
        // Keep a fresh timestamp so reconnecting cannot bypass the send interval,
        // and opportunistically sweep expired rate-limit entries to prevent unbounded growth.
        const last = this.lastSentAt.get(userId);
        if (last !== undefined && now - last >= cooldownMs) {
            this.lastSentAt.delete(userId);
        }
        if (this.lastSentAt.size > 128) {
            for (const [uid, ts] of this.lastSentAt.entries()) {
                if (now - ts >= cooldownMs) {
                    this.lastSentAt.delete(uid);
                }
            }
        }
        // Release per-user solo/self room histories so disconnected solo players never leak memory.
        this.rooms.delete(`self:${userId}`);
        const soloPrefix = `solo:${userId}:`;
        for (const roomId of this.rooms.keys()) {
            if (roomId.startsWith(soloPrefix)) {
                this.rooms.delete(roomId);
            }
        }
    }

    clear(): void {
        this.world = [];
        this.rooms.clear();
        this.lastSentAt.clear();
        this.pendingWorldBatch = [];
        if (this.worldBatchTimer) {
            clearTimeout(this.worldBatchTimer);
            this.worldBatchTimer = null;
        }
    }
}

export const chatService = new ChatService();
