import fs from 'node:fs';
import path from 'node:path';
import { RowDataPacket } from 'mysql2/promise';
import { getPool } from '../db';

export interface AnnouncementData {
    date: string;
    title: string;
    body: string;
    qqGroup: string;
}

export const ANNOUNCEMENT_FALLBACK: AnnouncementData = {
    date: '',
    title: '暂无公告',
    body: '有新的游戏公告时，会在这里显示。',
    qqGroup: '',
};

export function sanitizeAnnouncement(value: unknown): AnnouncementData {
    const source =
        value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
    const get = (name: keyof AnnouncementData, max: number) =>
        typeof source[name] === 'string'
            ? (source[name] as string).slice(0, max)
            : ANNOUNCEMENT_FALLBACK[name];
    const qqGroup = get('qqGroup', 16).trim();
    return {
        date: get('date', 50),
        title: get('title', 160) || ANNOUNCEMENT_FALLBACK.title,
        body: get('body', 6000).replace(/\r\n?/g, '\n'),
        qqGroup: /^[1-9]\d{4,11}$/.test(qqGroup) ? qqGroup : '',
    };
}

import { GAME_DATA_ROOT } from '../utils/paths';

const DATA_ROOT = GAME_DATA_ROOT;

function loadDefaultAnnouncement(): AnnouncementData {
    try {
        const raw = fs
            .readFileSync(path.join(DATA_ROOT, 'game-announcement.json'), 'utf8')
            .replace(/^\uFEFF/, '');
        return sanitizeAnnouncement(JSON.parse(raw));
    } catch {
        return { ...ANNOUNCEMENT_FALLBACK };
    }
}

export const DEFAULT_ANNOUNCEMENT = loadDefaultAnnouncement();

const ANNOUNCEMENT_CACHE_TTL_MS = 30_000;
let cachedAnnouncement: { value: AnnouncementData; expiresAt: number } | null = null;

export function invalidateAnnouncementCache(): void {
    cachedAnnouncement = null;
}

export async function getActiveAnnouncement(): Promise<AnnouncementData> {
    const now = Date.now();
    if (cachedAnnouncement && cachedAnnouncement.expiresAt > now) {
        return cachedAnnouncement.value;
    }
    try {
        const [rows] = await getPool().query<RowDataPacket[]>(
            `SELECT \`date_label\`, \`title\`, \`body\`, \`qq_group\`
             FROM \`game_announcement\`
             WHERE \`status\` = 1
             ORDER BY \`id\` DESC
             LIMIT 1`
        );
        const value = !rows.length
            ? DEFAULT_ANNOUNCEMENT
            : sanitizeAnnouncement({
                  date: String(rows[0].date_label || ''),
                  title: String(rows[0].title || ''),
                  body: String(rows[0].body || ''),
                  qqGroup: String(rows[0].qq_group || ''),
              });
        cachedAnnouncement = { value, expiresAt: now + ANNOUNCEMENT_CACHE_TTL_MS };
        return value;
    } catch {
        return cachedAnnouncement?.value ?? DEFAULT_ANNOUNCEMENT;
    }
}
