import type { OnlineSaveSession } from '../OnlineSaveSession';
import { ONLINE_HEARTBEAT_TIMEOUT_MS } from '../OnlineConfig';
import type { ChatChannelId } from '../ChatStore';

export function sendChat(this: OnlineSaveSession, channel: ChatChannelId, text: string): Promise<boolean> {
    if (!this.chatConnected || this.pendingChatSend) return Promise.resolve(false);
    return new Promise(resolve => {
        const timer = setTimeout(() => {
            this.failChatSend('未收到发送确认，请查看聊天记录后重试');
        }, ONLINE_HEARTBEAT_TIMEOUT_MS);
        this.pendingChatSend = { channel, text, sentAt: Date.now(), resolve, timer };
        if (!this.sendCommand({ type: 'chat.send', channel, text })) {
            this.failChatSend('未连接服务器，无法发言');
        }
    });
}

export function finishChatSend(this: OnlineSaveSession, accepted: boolean): void {
    const pending = this.pendingChatSend;
    if (!pending) return;
    this.pendingChatSend = null;
    clearTimeout(pending.timer);
    if (accepted) this.chat.markSent(pending.sentAt);
    pending.resolve(accepted);
}

export function failChatSend(this: OnlineSaveSession, message: string): void {
    if (!this.pendingChatSend) return;
    this.finishChatSend(false);
    this.chat.rejected({ message });
}

export function receiveChatMessage(this: OnlineSaveSession, message: any): void {
    const added = this.chat.receive(message);
    const pending = this.pendingChatSend;
    // Only a live server echo of this player's one in-flight send confirms the draft.
    if (added && pending && message.userId === this.userId &&
        message.channel === pending.channel && message.text === pending.text) {
        this.finishChatSend(true);
    }
}
