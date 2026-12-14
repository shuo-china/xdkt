import {platformAdapter} from './platform/PlatformAdapter';
import { SaveStorage } from './core/PlayerSaveStorage';
import { isLocalDevHost } from './OnlineConfig';
import { miniGameHost } from './MiniGameHost';

function saveId(): string {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

export type OnlinePlatformId = import('./platform/PlatformAdapter').PlatformId;

export interface PlatformLoginCredential {
    platform: OnlinePlatformId;
    code: string;
    cacheKey?: string;
    nickname?: string;
    avatar?: string;
}

const DEV_DEVICE_KEY = 'xdkt.online.dev_device_id';

function tapRuntime(): any {
    const adapter=platformAdapter();
    return adapter.id==='taptap_mini'?adapter.api:undefined;
}

export function isTapMiniContainer(): boolean {
    try {
        return typeof tapRuntime()?.login === 'function';
    } catch {
        return false;
    }
}

export function detectOnlinePlatform(): OnlinePlatformId {
    return platformAdapter().id;
}

function invokePlatformMethod(runtime: any, method: string, options: Record<string, unknown> = {}, timeoutMs = 15000): Promise<any> {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`${method} 请求超时`)), timeoutMs);
        const success = (res: any) => {
            clearTimeout(timer);
            resolve(res);
        };
        const fail = (err: any) => {
            clearTimeout(timer);
            reject(new Error(err?.errMsg || err?.message || `${method} 调用失败`));
        };
        try {
            const ret = runtime[method]({ ...options, success, fail });
            if (ret && typeof ret.then === 'function') {
                ret.then(success, fail);
            }
        } catch (err) {
            fail(err);
        }
    });
}

let containerUpdateReady = false;
let activeUpdateManager: any = null;

/** Attach mini-game host UpdateManager if running inside TapTap / WeChat / Douyin container. */
export function watchContainerUpdate(): void {
    const g = globalThis as any;
    const host = platformAdapter().api;
    if (!host || typeof host.getUpdateManager !== 'function' || activeUpdateManager) return;
    try {
        const mgr = host.getUpdateManager();
        if (!mgr) return;
        activeUpdateManager = mgr;
        mgr.onUpdateReady?.(() => {
            containerUpdateReady = true;
        });
    } catch {
        // Ignore if host simulator does not implement UpdateManager.
    }
}

/** Apply host package update or force a cache-busted entry reload in H5/WebView. */
export function applyUpdateOrReload(): void {
    if (containerUpdateReady && typeof activeUpdateManager?.applyUpdate === 'function') {
        try {
            activeUpdateManager.applyUpdate();
            return;
        } catch {
            // Fall through to URL reload.
        }
    }
    const host = miniGameHost();
    if (host) {
        if (typeof host.api.restartMiniProgram === 'function') host.api.restartMiniProgram({});
        else host.api.showModal?.({ title: '请重新进入游戏', content: '请关闭小游戏后重新打开。', showCancel: false });
        return;
    }
    if (typeof window === 'undefined') return;
    try {
        const url = new URL(window.location.href);
        // The standard H5 entry router selects the latest build at the site root.
        if (!document.documentElement.hasAttribute('data-taptap-player')) {
            url.pathname = url.pathname.replace(/^\/v\/[0-9a-f]{16}\//, '/');
        }
        url.searchParams.set('_u', String(Date.now()));
        window.location.replace(url.toString());
    } catch {
        window.location.reload();
    }
}

/** Silently obtain login code from TapTap container (or dev account identifier in local debug). */
export async function acquirePlatformCredential(browserStorage?: SaveStorage): Promise<PlatformLoginCredential> {
    const platform = detectOnlinePlatform();
    if (platform === 'taptap_mini') {
        const res = await invokePlatformMethod(tapRuntime(), 'login');
        const code = typeof res?.code === 'string' ? res.code.trim() : '';
        if (!code) {
            throw new Error('TapTap 静默登录未返回有效凭证，请确认已登录 TapTap 客户端');
        }
        return {
            platform: 'taptap_mini',
            code,
        };
    }

    const host = miniGameHost();
    if (host) {
        const res = await invokePlatformMethod(host.api, 'login');
        const code = typeof res?.code === 'string' ? res.code.trim() : '';
        if (!code) throw new Error((host.platform === 'wechat_mini' ? '微信' : '抖音') + '登录未返回有效凭证');
        // A device-wide token cannot identify the account currently active in the host.
        return { platform: host.platform, code };
    }

    // Local development browser debug channel (strictly restricted to local dev host)
    if (!isLocalDevHost()) {
        throw new Error('当前运行环境未检测到受支持的游戏平台登录容器');
    }
    let devAccount = '';
    if (typeof window !== 'undefined' && isLocalDevHost()) {
        const param = new URL(window.location.href).searchParams.get('devAccount');
        if (param && /^[a-zA-Z0-9_-]{2,64}$/.test(param.trim())) {
            devAccount = param.trim();
        }
    }
    if (!devAccount && browserStorage) {
        const existing = browserStorage.getItem(DEV_DEVICE_KEY);
        if (existing && /^[a-zA-Z0-9_-]{2,64}$/.test(existing)) {
            devAccount = existing;
        } else {
            devAccount = 'local_' + saveId();
            try {
                browserStorage.setItem(DEV_DEVICE_KEY, devAccount);
            } catch {
                // Ephemeral session is still usable if storage is disabled.
            }
        }
    }
    if (!devAccount) {
        devAccount = 'local_' + saveId();
    }
    return {
        platform: 'dev',
        code: devAccount,
        cacheKey: `dev:${devAccount}`,
    };
}

/** Optional interactive TapTap profile sync via tap.getUserInfo / tap.createUserInfoButton. */
export async function requestTapUserProfile(): Promise<{ nickname: string; avatar: string } | null> {
    const tap = tapRuntime();
    if (!tap) return null;
    if (typeof tap.getUserInfo === 'function') {
        try {
            const infoRes = await invokePlatformMethod(tap, 'getUserInfo', {}, 8000);
            const info = infoRes?.userInfo || infoRes;
            if (info?.nickName) {
                return {
                    nickname: String(info.nickName).trim(),
                    avatar: String(info.avatarUrl || '').trim(),
                };
            }
        } catch {
            // Requires explicit user tap via createUserInfoButton below.
        }
    }
    if (typeof tap.createUserInfoButton !== 'function') {
        throw new Error('当前容器环境暂不支持读取 TapTap 公开资料');
    }
    return new Promise((resolve, reject) => {
        const w = typeof window !== 'undefined' ? window.innerWidth : 390;
        const h = typeof window !== 'undefined' ? window.innerHeight : 844;
        const btnWidth = 220;
        const btnHeight = 48;
        let btn: any;
        const timer = setTimeout(() => {
            try { btn?.destroy?.(); } catch { /* ignore */ }
            reject(new Error('授权等待超时，请重试'));
        }, 20000);
        try {
            btn = tap.createUserInfoButton({
                type: 'text',
                text: '点击确认授权 TapTap 资料',
                style: {
                    left: Math.round((w - btnWidth) / 2),
                    top: Math.round((h - btnHeight) / 2),
                    width: btnWidth,
                    height: btnHeight,
                    lineHeight: btnHeight,
                    backgroundColor: '#9e5d2c',
                    color: '#fff2d9',
                    textAlign: 'center',
                    fontSize: 16,
                    borderRadius: 8,
                },
            });
            btn.onTap((res: any) => {
                clearTimeout(timer);
                try { btn?.destroy?.(); } catch { /* ignore */ }
                const userInfo = res?.userInfo;
                if (userInfo?.nickName) {
                    resolve({
                        nickname: String(userInfo.nickName).trim(),
                        avatar: String(userInfo.avatarUrl || '').trim(),
                    });
                } else {
                    reject(new Error('未授予 TapTap 资料权限'));
                }
            });
        } catch (err) {
            clearTimeout(timer);
            try { btn?.destroy?.(); } catch { /* ignore */ }
            reject(err instanceof Error ? err : new Error('创建 TapTap 授权按钮失败'));
        }
    });
}
