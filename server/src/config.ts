import dotenv from 'dotenv';
import { existsSync, readFileSync } from 'node:fs';
import { resolveServerPath } from './utils/paths';

dotenv.config({ path: resolveServerPath('.env') });

// Some 1.0.7 installations keep WeChat credentials separate from the main environment.
// Read only that platform's keys. Never let this file change MySQL or other settings.
const wechatPath = resolveServerPath('.env.wechat');
const wechatPrivate = existsSync(wechatPath) ? dotenv.parse(readFileSync(wechatPath)) : {};
const wechatAppId = process.env.WECHAT_MINI_APPID?.trim() || 'wx3dd63318911f5012';
const wechatSecret = process.env.WECHAT_MINI_SECRET?.trim()
    || (wechatAppId && wechatPrivate.WECHAT_MINI_APPID?.trim() === wechatAppId
        ? wechatPrivate.WECHAT_MINI_SECRET?.trim() || '' : '');

const env = process.env.NODE_ENV || 'development';
const isProd = env === 'production';
const DEFAULT_DEV_JWT_SECRET = 'xdkt-online-dev-secret-change-in-production';
const rawJwtSecret = (process.env.JWT_SECRET || '').trim();

if (isProd && (!rawJwtSecret || rawJwtSecret === DEFAULT_DEV_JWT_SECRET || rawJwtSecret.length < 24)) {
    throw new Error('FATAL: Production environment requires a strong JWT_SECRET (>= 24 chars) in .env');
}

export function isLoopbackIp(ip: string | undefined | null): boolean {
    if (!ip) return false;
    const clean = ip.trim();
    return clean === '127.0.0.1' || clean === '::1' || clean === '::ffff:127.0.0.1';
}

function normalizeForwardedIp(raw: string): string {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    // IIS ARR may append ":port" to IPv4 addresses (e.g. "203.0.113.10:54321").
    const ipv4WithPort = /^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/.exec(trimmed);
    if (ipv4WithPort) return ipv4WithPort[1];
    // Bracketed IPv6 with port (e.g. "[2001:db8::1]:54321").
    const ipv6WithPort = /^\[([0-9a-fA-F:]+)\]:\d+$/.exec(trimmed);
    if (ipv6WithPort) return ipv6WithPort[1];
    return trimmed;
}

/**
 * Extract the real client IP safely behind a local reverse proxy (IIS ARR / Nginx).
 * Never trusts proxy headers unless the direct peer is loopback.
 * By default uses the rightmost X-Forwarded-For entry appended by IIS ARR / Nginx;
 * X-Real-IP is only trusted when TRUST_X_REAL_IP=true (since IIS ARR does not strip client X-Real-IP).
 */
export function extractClientIp(
    directIp: string | undefined | null,
    headers: Record<string, string | string[] | undefined>
): string {
    const peer = (directIp || '127.0.0.1').trim();
    if (isLoopbackIp(peer)) {
        if (process.env.TRUST_X_REAL_IP === 'true') {
            const realIpRaw = headers['x-real-ip'];
            const realIpStr = Array.isArray(realIpRaw) ? realIpRaw[realIpRaw.length - 1] : realIpRaw;
            if (typeof realIpStr === 'string' && realIpStr.trim()) {
                return normalizeForwardedIp(realIpStr).slice(0, 45);
            }
        }
        const xffRaw = headers['x-forwarded-for'];
        const xffStr = Array.isArray(xffRaw) ? xffRaw.join(',') : xffRaw;
        if (typeof xffStr === 'string' && xffStr.trim()) {
            const parts = xffStr
                .split(',')
                .map(s => normalizeForwardedIp(s))
                .filter(Boolean);
            if (parts.length > 0) {
                return parts[parts.length - 1].slice(0, 45);
            }
        }
    }
    return normalizeForwardedIp(peer).slice(0, 45);
}

export const serverConfig = {
    env,
    isProd,
    host: process.env.HOST || '127.0.0.1',
    port: Number(process.env.PORT || 9500),
    db: {
        host: process.env.DB_HOST || '127.0.0.1',
        port: Number(process.env.DB_PORT || 3306),
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD ?? '',
        database: process.env.DB_NAME || 'xdkt',
    },
    jwtSecret: rawJwtSecret || DEFAULT_DEV_JWT_SECRET,
    jwtExpiresSeconds: Number(process.env.JWT_EXPIRES_SECONDS || 30 * 86400),
    tap: {
        miniAppId: (process.env.TAP_MINIAPP_ID || process.env.TAP_CLIENT_ID || '').trim(),
        miniAppSecret: (process.env.TAP_MINIAPP_SECRET || process.env.TAP_CLIENT_SECRET || '').trim(),
        clientId: (process.env.TAP_CLIENT_ID || '').trim(),
        serverSecret: (process.env.TAP_SERVER_SECRET || '').trim(),
        allowMock: !isProd && process.env.ALLOW_MOCK_TAP_AUTH === 'true',
    },
    allowDevLogin: !isProd && process.env.ALLOW_DEV_LOGIN !== 'false',
    allowRemoteDevLogin: !isProd && process.env.ALLOW_REMOTE_DEV_LOGIN === 'true',
    wechatMini: {
        appId: wechatAppId,
        secret: wechatSecret,
    },
    douyinMini: {
        appId: (process.env.DOUYIN_MINI_APPID || '').trim(),
        secret: (process.env.DOUYIN_MINI_SECRET || '').trim(),
    },
    versionPollIntervalMs: Math.max(1000, Number(process.env.VERSION_POLL_INTERVAL_MS || 5000)),
};

/** 10-digit Unix timestamp in seconds, matching existing xdkt table conventions. */
export function nowUnix(): number {
    return Math.floor(Date.now() / 1000);
}
