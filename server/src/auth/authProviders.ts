import { isLoopbackIp, serverConfig } from '../config';

export type PlatformId = 'taptap_mini' | 'wechat_mini' | 'douyin_mini' | 'dev';

export const SUPPORTED_PLATFORMS = new Set<PlatformId>([
    'taptap_mini',
    'wechat_mini',
    'douyin_mini',
    'dev',
]);

export interface ExternalIdentity {
    platform: PlatformId;
    appid: string;
    openid: string;
    unionid: string | null;
    sessionKey: string;
    nickname?: string;
    avatar?: string;
}

export class AuthProviderError extends Error {
    constructor(readonly statusCode: number, readonly errorCode: string, message: string) {
        super(message);
    }
}

async function exchangeTapTapMiniCode(code: string, clientIp?: string): Promise<ExternalIdentity> {
    if (serverConfig.tap.allowMock && code.startsWith('mock_tap_')) {
        if (clientIp && !isLoopbackIp(clientIp) && !serverConfig.allowRemoteDevLogin) {
            throw new AuthProviderError(403, 'MOCK_AUTH_FORBIDDEN', '模拟登录仅限本机回环地址使用');
        }
        const suffix = code.slice('mock_tap_'.length).trim();
        if (!/^[a-zA-Z0-9_-]{1,64}$/.test(suffix)) {
            throw new AuthProviderError(400, 'INVALID_TAP_MOCK_CODE', '无效的模拟 TapTap 登录凭证');
        }
        return {
            platform: 'taptap_mini',
            appid: serverConfig.tap.miniAppId || 'tap_mock_miniapp_id',
            openid: `tap_openid_${suffix}`,
            unionid: `tap_unionid_${suffix}`,
            sessionKey: `tap_mock_sk_${suffix}`,
        };
    }

    const { miniAppId, miniAppSecret } = serverConfig.tap;
    if (!miniAppId || !miniAppSecret) {
        throw new AuthProviderError(
            500,
            'TAP_CONFIG_MISSING',
            '服务端尚未配置 TAP_MINIAPP_ID / TAP_MINIAPP_SECRET'
        );
    }

    const url = new URL('https://cloud-miniapp.tapapis.cn/auth/v1/jscode2session');
    url.searchParams.set('appid', miniAppId);
    url.searchParams.set('secret', miniAppSecret);
    url.searchParams.set('js_code', code);
    url.searchParams.set('grant_type', 'authorization_code');

    const response = await fetch(url, { method: 'GET', signal: AbortSignal.timeout(10000) });
    const payload: any = await response.json().catch(() => null);
    const body = payload?.data && typeof payload.data === 'object' ? payload.data : payload;
    const openid = typeof body?.openid === 'string' ? body.openid.trim() : '';
    if (!response.ok || body?.errcode || !openid) {
        const detail = body?.errmsg || payload?.msg || payload?.message || `HTTP ${response.status}`;
        throw new AuthProviderError(401, 'TAP_AUTH_FAILED', `TapTap 登录凭证校验失败：${detail}`);
    }
    return {
        platform: 'taptap_mini',
        appid: miniAppId,
        openid,
        unionid: typeof body.unionid === 'string' && body.unionid.trim() ? body.unionid.trim() : null,
        sessionKey: typeof body.session_key === 'string' ? body.session_key : '',
    };
}

async function exchangeWechatMiniCode(code: string): Promise<ExternalIdentity> {
    const { appId, secret } = serverConfig.wechatMini;
    if (!appId || !secret) {
        throw new AuthProviderError(500, 'WECHAT_CONFIG_MISSING', '服务端尚未配置微信小程序 AppID / Secret');
    }
    const url = new URL('https://api.weixin.qq.com/sns/jscode2session');
    url.searchParams.set('appid', appId);
    url.searchParams.set('secret', secret);
    url.searchParams.set('js_code', code);
    url.searchParams.set('grant_type', 'authorization_code');

    const body = await requestMiniGameSession(url);
    if (body.errcode || !validSession(body)) {
        throw new AuthProviderError(401, 'WECHAT_AUTH_FAILED', '微信登录凭证校验失败，请重新进入小游戏');
    }
    return {
        platform: 'wechat_mini',
        appid: appId,
        openid: body.openid,
        unionid: typeof body.unionid === 'string' && body.unionid ? body.unionid : null,
        sessionKey: typeof body.session_key === 'string' ? body.session_key : '',
    };
}

async function exchangeDouyinMiniCode(code: string): Promise<ExternalIdentity> {
    const { appId, secret } = serverConfig.douyinMini;
    if (!appId || !secret) {
        throw new AuthProviderError(500, 'DOUYIN_CONFIG_MISSING', '服务端尚未配置抖音小程序 AppID / Secret');
    }
    const url = new URL('https://minigame.zijieapi.com/mgplatform/api/apps/jscode2session');
    url.searchParams.set('appid', appId);
    url.searchParams.set('secret', secret);
    url.searchParams.set('code', code);
    const data = await requestMiniGameSession(url);
    if (data.error !== 0 || data.errcode || !validSession(data)) {
        throw new AuthProviderError(401, 'DOUYIN_AUTH_FAILED', '抖音登录凭证校验失败，请重新进入小游戏');
    }
    return {
        platform: 'douyin_mini',
        appid: appId,
        openid: data.openid,
        unionid: typeof data.unionid === 'string' && data.unionid ? data.unionid : null,
        sessionKey: typeof data.session_key === 'string' ? data.session_key : '',
    };
}

function validSession(data: Record<string, unknown>): boolean {
    return typeof data.openid === 'string' && !!data.openid.trim()
        && typeof data.session_key === 'string' && !!data.session_key.trim();
}

async function requestMiniGameSession(url: URL) {
    try {
        const response = await fetch(url, {
            method: 'GET', headers: { 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(10000), redirect: 'error',
        });
        if (!response.ok) throw new Error();
        const body = await response.json();
        if (!body || typeof body !== 'object') throw new Error();
        return body;
    } catch {
        // The upstream URL contains the application secret and the one-time code.
        throw new AuthProviderError(502, 'PLATFORM_UNAVAILABLE', '暂时无法连接平台登录服务，请稍后重试');
    }
}

async function exchangeDevCode(code: string, clientIp?: string): Promise<ExternalIdentity> {
    if (!serverConfig.allowDevLogin) {
        throw new AuthProviderError(403, 'DEV_LOGIN_DISABLED', '当前环境已关闭开发调试登录通道');
    }
    if (clientIp && !isLoopbackIp(clientIp) && !serverConfig.allowRemoteDevLogin) {
        throw new AuthProviderError(403, 'DEV_LOGIN_LOCAL_ONLY', '开发调试登录仅允许本机回环地址访问');
    }
    const clean = code.trim();
    if (!/^[a-zA-Z0-9_-]{2,64}$/.test(clean)) {
        throw new AuthProviderError(400, 'INVALID_DEV_ACCOUNT', '开发账号标识仅允许 2-64 位字母、数字、下划线或横线');
    }
    return {
        platform: 'dev',
        appid: 'local_dev',
        openid: `dev_${clean}`,
        unionid: null,
        sessionKey: '',
    };
}

export async function resolveExternalIdentity(
    platform: string,
    code: string,
    clientIp?: string
): Promise<ExternalIdentity> {
    if (!SUPPORTED_PLATFORMS.has(platform as PlatformId)) {
        throw new AuthProviderError(400, 'UNSUPPORTED_PLATFORM', `不支持的登录平台: ${platform}`);
    }
    if (!code || typeof code !== 'string' || !code.trim()) {
        throw new AuthProviderError(400, 'MISSING_AUTH_CODE', '缺少登录授权凭证 code');
    }
    const trimmed = code.trim();
    switch (platform as PlatformId) {
        case 'taptap_mini':
            return exchangeTapTapMiniCode(trimmed, clientIp);
        case 'wechat_mini':
            return exchangeWechatMiniCode(trimmed);
        case 'douyin_mini':
            return exchangeDouyinMiniCode(trimmed);
        case 'dev':
            return exchangeDevCode(trimmed, clientIp);
    }
}
