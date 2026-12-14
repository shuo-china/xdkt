import crypto from 'node:crypto';
import { serverConfig, nowUnix } from '../config';

export interface AuthTokenPayload {
    uid: number;
    sid: string;
    platform: string;
    iat: number;
    exp: number;
}

function base64UrlEncode(input: Buffer | string): string {
    const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
    return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function base64UrlDecode(input: string): Buffer {
    const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
    const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
    return Buffer.from(normalized + pad, 'base64');
}

export function signAuthToken(uid: number, sid: string, platform: string): string {
    const iat = nowUnix();
    const exp = iat + serverConfig.jwtExpiresSeconds;
    const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const body = base64UrlEncode(JSON.stringify({ uid, sid, platform, iat, exp } satisfies AuthTokenPayload));
    const signingInput = `${header}.${body}`;
    const signature = base64UrlEncode(
        crypto.createHmac('sha256', serverConfig.jwtSecret).update(signingInput).digest()
    );
    return `${signingInput}.${signature}`;
}

export function verifyAuthToken(token: string | undefined | null): AuthTokenPayload | null {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expected = base64UrlEncode(
        crypto.createHmac('sha256', serverConfig.jwtSecret).update(`${header}.${body}`).digest()
    );
    const sigBuf = Buffer.from(sig, 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
    try {
        const parsed = JSON.parse(base64UrlDecode(body).toString('utf8')) as AuthTokenPayload;
        if (!Number.isSafeInteger(parsed.uid) || parsed.uid <= 0) return null;
        if (typeof parsed.sid !== 'string' || !parsed.sid) return null;
        if (typeof parsed.exp !== 'number' || parsed.exp < nowUnix()) return null;
        return parsed;
    } catch {
        return null;
    }
}
