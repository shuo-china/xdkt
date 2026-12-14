import {platformAdapter} from './platform/PlatformAdapter';
/** WeChat and Douyin expose host APIs without a browser page or Fetch API. */
export function miniGameHost() {
    const host=platformAdapter();
    if(!host.mini || !host.api) return null;
    return {platform:host.id as 'douyin_mini'|'wechat_mini',api:host.api};
}

// Mini-game hosts can cancel their own requests even when the DOM AbortController is absent.
class HostAbortSignal {
    aborted = false;
    private listeners = new Set<() => void>();
    addEventListener(_type: 'abort', listener: () => void, _options?: { once?: boolean }) {
        if (!this.aborted) this.listeners.add(listener);
    }
    removeEventListener(_type: 'abort', listener: () => void) {
        this.listeners.delete(listener);
    }
    abort() {
        if (this.aborted) return;
        this.aborted = true;
        for (const listener of this.listeners) listener();
        this.listeners.clear();
    }
}

export type GameAbortSignal = AbortSignal | HostAbortSignal;

export function createGameAbortController() {
    if (typeof AbortController !== 'undefined') return new AbortController();
    const signal = new HostAbortSignal();
    return { signal, abort: () => signal.abort() };
}

type ApiRequest = {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    signal?: GameAbortSignal;
    cache?: RequestCache;
    keepalive?: boolean;
};
type ApiResponse = Pick<Response, 'ok' | 'status' | 'json' | 'text'>;

export function gameRequest(url: string, options: ApiRequest = {}): Promise<ApiResponse> {
    const host = miniGameHost();
    if (!host) {
        const signal = options.signal;
        if (signal?.aborted) return Promise.reject(new Error('请求已取消'));
        return fetch(url, { ...options, signal: signal instanceof HostAbortSignal ? undefined : signal });
    }
    return new Promise((resolve, reject) => {
        const signal = options.signal;
        if (signal?.aborted) {
            reject(new Error('请求已取消'));
            return;
        }
        let task: { abort(): void };
        const abort = () => task.abort();
        task = host.api.request({
            url,
            method: options.method || 'GET',
            header: options.headers,
            data: options.body,
            timeout: 15000,
            dataType: 'text',
            success: (res: { statusCode: number; data: unknown }) => {
                const body = typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
                resolve({
                    status: res.statusCode,
                    ok: res.statusCode >= 200 && res.statusCode < 300,
                    text: async () => body,
                    json: async () => JSON.parse(body),
                });
            },
            fail: (err: { errMsg?: string }) => reject(new Error(err?.errMsg || '小游戏网络请求失败')),
            complete: () => signal?.removeEventListener('abort', abort),
        });
        signal?.addEventListener('abort', abort, { once: true });
    });
}
