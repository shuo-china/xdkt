import { miniGameHost } from './MiniGameHost';

export { RELEASE as CLIENT_VERSION } from './core/ProtocolV2';
import { RELEASE as CLIENT_VERSION } from './core/ProtocolV2';
export const PROD_SERVER_HTTP_ORIGIN = 'https://english.kylinsit.com';
export const ONLINE_SAVE_THROTTLE_MS = 5000;
export const ONLINE_HEARTBEAT_MS = 20000;
/** Max wait for the matching transport or room acknowledgement. */
export const ONLINE_HEARTBEAT_TIMEOUT_MS = 8000;
/** Max wait for a foreground resume probe ping before forcing socket reconnect. */
export const ONLINE_RESUME_PROBE_TIMEOUT_MS = 2500;
/** If idle longer than this across background suspend, skip probing and reconnect directly. */
export const ONLINE_STALE_RECONNECT_MS = 45000;
export const ONLINE_UNSYNCED_WARN_MS = 6000;
/** Lost server link longer than this pauses play behind a reconnect dialog. */
export const ONLINE_OFFLINE_PAUSE_MS = 30000;
/** Health probe cadence while the link is down. */
export const ONLINE_OFFLINE_PROBE_MS = 5000;

export function isLoopbackHost(hostname: string): boolean {
    return hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '[::1]';
}

export function isLocalDevHost(): boolean {
    if (miniGameHost()) return false;
    if (typeof window === 'undefined') return true;
    return isLoopbackHost(window.location.hostname);
}

export function effectiveClientVersion(): string {
    if (isLocalDevHost()) {
        if (typeof window !== 'undefined') {
            const override = new URL(window.location.href).searchParams.get('clientVersion');
            if (override && /^\d+\.\d+\.\d+$/.test(override.trim())) {
                return override.trim();
            }
        }
        const injected = (globalThis as any).__clientVersion;
        if (typeof injected === 'string' && /^\d+\.\d+\.\d+$/.test(injected.trim())) {
            return injected.trim();
        }
    }
    return CLIENT_VERSION;
}

export function candidateServerHttpOrigins(): string[] {
    if (miniGameHost()) return [PROD_SERVER_HTTP_ORIGIN];
    const candidates: string[] = [];
    const localDev = isLocalDevHost();
    if (localDev) {
        const globalConfigured = (globalThis as any).__gameServerUrl;
        if (typeof globalConfigured === 'string' && globalConfigured.trim()) {
            candidates.push(globalConfigured.trim().replace(/\/+$/, ''));
        }
    }
    if (typeof window !== 'undefined') {
        if (isLoopbackHost(window.location.hostname)) {
            const override = new URL(window.location.href).searchParams.get('server');
            if (override && /^https?:\/\//i.test(override.trim())) {
                candidates.push(override.trim().replace(/\/+$/, ''));
            }
        }
        if (!localDev && PROD_SERVER_HTTP_ORIGIN) {
            candidates.push(PROD_SERVER_HTTP_ORIGIN.replace(/\/+$/, ''));
        }
        if (/^https?:$/i.test(window.location.protocol)) {
            candidates.push(window.location.origin.replace(/\/+$/, ''));
        }
        if (isLoopbackHost(window.location.hostname) || window.location.protocol === 'file:') {
            candidates.push('http://127.0.0.1:9500');
        }
    } else {
        candidates.push('http://127.0.0.1:9500');
    }
    return Array.from(new Set(candidates));
}

export function httpOriginToWsUrl(httpOrigin: string): string {
    const clean = httpOrigin.replace(/\/+$/, '');
    if (clean.startsWith('https://')) return 'wss://' + clean.slice('https://'.length) + '/ws';
    if (clean.startsWith('http://')) return 'ws://' + clean.slice('http://'.length) + '/ws';
    return clean + '/ws';
}

export * from './core/RoleNames';
