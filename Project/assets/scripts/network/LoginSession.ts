import type { OnlineSaveSession } from '../OnlineSaveSession';
import { RULESET } from '../core/ProtocolV2';
import { gameRequest, type GameAbortSignal } from '../MiniGameHost';
import { AnnouncementData, readAnnouncement } from '../AnnouncementBody';
import { candidateServerHttpOrigins, validateRoleName } from '../OnlineConfig';
import { acquirePlatformCredential, requestTapUserProfile } from '../OnlinePlatform';
import { PLAYER_SAVE_KEY, PlayerSaveStorage } from '../core/PlayerSaveStorage';
import { OnlineStartupBlockError, TOKEN_PREFIX } from './SessionTypes';

export async function fetchLevelRanking(this: OnlineSaveSession, signal: GameAbortSignal): Promise<{rank: number; name: string; level: number}[]> {
    const res = await gameRequest(`${this.serverOrigin}/api/v1/rankings/level`, {
        headers: { Authorization: `Bearer ${this.token}`, 'X-Client-Version': this.clientVersion },
        cache: 'no-store', signal,
    });
    if (!res.ok) throw new Error('排行榜加载失败');
    const data = await res.json();
    if (!data.ok || !Array.isArray(data.entries)) throw new Error('排行榜数据无效');
    return data.entries;
}

export async function fetchAnnouncement(this: OnlineSaveSession): Promise<AnnouncementData | null> {
    if (!this.serverOrigin) return this.announcement;
    try {
        const res = await gameRequest(`${this.serverOrigin}/api/v1/announcement`, {
            cache: 'no-store',
            headers: { 'X-Client-Version': this.clientVersion },
        });
        const data: any = await res.json().catch(() => null);
        if (res.ok && data?.ok && data.announcement) {
            this.announcement = readAnnouncement(data.announcement);
        }
    } catch {
        // Fall back to cached announcement from login.
    }
    return this.announcement;
}

export async function postLogin(this: OnlineSaveSession, origin: string, body: Record<string, unknown>): Promise<{ status: number; data: any }> {
    for(;;){
        const res = await gameRequest(`${origin}/api/v1/auth/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Client-Version': this.clientVersion,
                'X-Client-Platform': String(body.platform || this.platform),
            },
            body: JSON.stringify({ ...body, clientVersion: this.clientVersion }),
        });
        const text = await res.text();
        let data: any = null;
        try {
            data = JSON.parse(text);
        } catch {
            data = null;
        }
        if(res.status===202 && data?.errorCode==='WAIT' && !this.halted){
            await new Promise(resolve=>setTimeout(resolve,Math.min(5000,Math.max(1000,Number(data.retryMs)||2500))));
            if(this.halted)throw Error('登录已取消');
            body={...body,ticket:data.ticket};
            continue;
        }
        if(data?.ok && data.rules && data.rules!==RULESET) return {status:426,data:{message:'游戏配置已更新，请重新进入。'}};
        return { status: res.status, data };
    }
}

export async function open(this: OnlineSaveSession): Promise<void> {
    const credential = await acquirePlatformCredential(this.opts.browser).catch(err => {
        throw new OnlineStartupBlockError(
            'auth',
            '登录未完成',
            err instanceof Error ? err.message : '无法获取平台登录凭证'
        );
    });
    this.platform = credential.platform;
    const tokenStorageKey = credential.cacheKey ? TOKEN_PREFIX + credential.cacheKey : null;
    const cachedToken = tokenStorageKey && this.opts.browser.getItem(tokenStorageKey);

    const origins = candidateServerHttpOrigins();
    let lastError: unknown = null;
    let loginPayload: any = null;

    for (const origin of origins) {
        try {
            let attempt: { status: number; data: any } | null = null;
            if (cachedToken) {
                const resumed = await this.postLogin(origin, {
                    platform: credential.platform,
                    token: cachedToken,
                });
                if (resumed.status === 200 && resumed.data?.ok) {
                    attempt = resumed;
                } else if (resumed.status === 426 || resumed.status === 503 || resumed.status === 403) {
                    attempt = resumed;
                }
            }
            if (!attempt) {
                attempt = await this.postLogin(origin, {
                    platform: credential.platform,
                    code: credential.code,
                    nickname: credential.nickname,
                    avatar: credential.avatar,
                });
            }

            // If hitting a pure static file server (404/405 without JSON ok field), try next candidate origin
            if ((attempt.status === 404 || attempt.status === 405) && !attempt.data?.errorCode) {
                lastError = new Error(`接口未就绪 (${attempt.status})`);
                continue;
            }

            if (attempt.status === 503 || attempt.data?.errorCode === 'SERVER_MAINTENANCE') {
                throw new OnlineStartupBlockError(
                    'maintenance',
                    attempt.data?.version?.title || '停服维护中',
                    attempt.data?.message || '服务器正在维护升级，请稍后再试。'
                );
            }

            if (attempt.status === 426 || attempt.data?.errorCode === 'VERSION_OUTDATED') {
                throw new OnlineStartupBlockError(
                    'force_update',
                    attempt.data?.version?.title || '发现新版本',
                    attempt.data?.message || '游戏已更新版本，请重启游戏完成更新。'
                );
            }

            if (attempt.status === 429 || attempt.status >= 500) {
                throw new OnlineStartupBlockError(
                    'network',
                    '连接服务器繁忙',
                    attempt.data?.message || `服务器连接繁忙，请稍后重试（${attempt.status}）`
                );
            }

            if (attempt.status !== 200 || !attempt.data?.ok) {
                throw new OnlineStartupBlockError(
                    'auth',
                    '登录失败',
                    attempt.data?.message || `服务器登录校验未通过 (${attempt.status})`
                );
            }

            this.serverOrigin = origin;
            loginPayload = attempt.data;
            break;
        } catch (err) {
            if (err instanceof OnlineStartupBlockError) throw err;
            lastError = err;
        }
    }

    if (!loginPayload) {
        const detail = lastError instanceof Error ? lastError.message : '无法连接游戏服务器';
        throw new OnlineStartupBlockError(
            'network',
            '连接服务器失败',
            `暂时无法连接游戏服务器，请检查网络后重试。（${detail}）`
        );
    }

    const role = loginPayload.role;
    const saveRaw = String(role?.savePayload || '');
    this.opts.validate(saveRaw);

    this.token = String(loginPayload.token || '');
    if (Number.isSafeInteger(loginPayload.serverTime) && loginPayload.serverTime > 0) {
        this.commandTimeOffsetMs = loginPayload.serverTime * 1000 - Date.now();
    }
    this.userId = Number(loginPayload.user?.userId) || 0;
    this.needsRoleName = Boolean(
        loginPayload.needsRoleName ?? (role && role.nameSet === false)
    );
    this.nickname = this.needsRoleName
        ? ''
        : String(role?.roleName || loginPayload.user?.nickname || '');
    this.avatar = String(loginPayload.user?.avatar || '');
    this.saveRevision = Number(role?.saveRevision) || 1;
    this.appliedEconomyRevision = this.saveRevision;
    this.appliedLocationRevision = this.saveRevision;
    this.savedMapId = String(role?.mapId || 'mengzhong');
    this.savedPosX = Number(role?.posX) || 0;
    this.savedPosY = Number(role?.posY) || 0;
    this.lastSyncTimeMs = (Number(role?.lastSaveTime) || Math.floor(Date.now() / 1000)) * 1000;
    if (loginPayload.announcement) {
        this.announcement = readAnnouncement(loginPayload.announcement);
    }

    if (loginPayload.version?.action === 'soft_update' && loginPayload.version?.message) {
        this.restoredMessage = String(loginPayload.version.message);
    }

    try {
        if (tokenStorageKey) this.opts.browser.setItem(tokenStorageKey, this.token);
    } catch {
        // Token persistence is optional.
    }

    this.memoryValues.clear();
    this.memoryValues.set(PLAYER_SAVE_KEY, saveRaw);
    this.store = new PlayerSaveStorage(
        this.memoryDisk,
        undefined,
        undefined,
        () => this.onLocalStoreMutated(),
        raw => this.opts.validate(raw)
    );
    this.syncedRaw = this.store.currentRaw;
    this.syncedCombatRecord = this.store.getItem('project.combat');
}

export async function renameRole(this: OnlineSaveSession, rawName: string): Promise<string> {
    if (this.needsRoleName || !this.nickname) throw new Error('请先创建角色名');
    const validated = validateRoleName(rawName);
    if (validated.ok === false) throw new Error(validated.message);
    if (validated.name === this.nickname) throw new Error('新名字不能和当前名字相同');
    const result = await this.executeRoleAction<{ roleName: string }>('rename_role', {
        roleName: validated.name,
        expectedName: this.nickname,
    });
    this.nickname = result.roleName;
    this.notify();
    return this.nickname;
}

export async function submitRoleName(this: OnlineSaveSession, rawName: string): Promise<string> {
    if (this.halted) {
        throw new Error('与服务器的连接已断开，请重新加载');
    }
    const validated = validateRoleName(rawName);
    if (validated.ok === false) {
        throw new Error(validated.message);
    }
    const cleanName = validated.name;
    const ack =
        this.ws && this.ws.readyState === 1
            ? await this.sendRoleNameViaWebSocket(cleanName).catch(err => {
                  if (err && (err as any).authoritativeRejection) throw err;
                  return this.sendRoleNameViaHttp(cleanName);
              })
            : await this.sendRoleNameViaHttp(cleanName);
    this.nickname = String(ack?.roleName || cleanName);
    this.needsRoleName = false;
    this.markLinkUp();
    this.notify();
    return this.nickname;
}

export function sendRoleNameViaWebSocket(this: OnlineSaveSession, roleName: string): Promise<{ roleName: string }> {
    return this.acks.send(this.ws,'role.set_name','n_'+(++this.reqCounter)+'_'+Date.now(),{roleName});
}

export async function sendRoleNameViaHttp(this: OnlineSaveSession, roleName: string): Promise<{ roleName: string }> {
    const res = await gameRequest(`${this.serverOrigin}/api/v1/role/name`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.token}`,
            'X-Client-Version': this.clientVersion,
        },
        body: JSON.stringify({ roleName }),
    });
    const data: any = await res.json().catch(() => null);
    if (res.ok && data?.ok) {
        return { roleName: String(data.roleName || roleName) };
    }
    this.inspectSaveError(res.status, data?.errorCode, data?.message, data?.version);
    const err: any = new Error(data?.message || `设置角色名失败 (${res.status})`);
    err.authoritativeRejection = true;
    throw err;
}

export async function syncTapProfile(this: OnlineSaveSession): Promise<string> {
    // Platform profile nicknames never overwrite a chosen in-game role name.
    if (!this.needsRoleName && this.nickname) return this.nickname;
    const profile = await requestTapUserProfile();
    if (!profile) throw new Error('未获取到 TapTap 资料');
    const res = await gameRequest(`${this.serverOrigin}/api/v1/auth/profile`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.token}`,
            'X-Client-Version': this.clientVersion,
        },
        body: JSON.stringify(profile),
    });
    const data: any = await res.json().catch(() => null);
    if (res.status === 426) {
        this.handleTerminalBlock('force_update', data?.version?.title || '发现新版本', data?.message || '游戏已更新版本，请重启游戏完成更新。');
        throw new Error('需要更新版本');
    }
    if (res.status === 409) {
        this.handleTerminalBlock('kicked', '账号异地登录', data?.message || '您的账号已在其他设备登录');
        throw new Error('账号已在其他设备登录');
    }
    if (!res.ok || !data?.ok) {
        throw new Error(data?.message || '同步资料失败');
    }
    this.nickname = data.profile.nickname;
    this.avatar = data.profile.avatar;
    this.notify();
    return this.nickname;
}
