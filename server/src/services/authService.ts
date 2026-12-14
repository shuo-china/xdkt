import crypto from 'node:crypto';
import { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { withTransaction } from '../db';
import type { PoolConnection } from 'mysql2/promise';
import { setTimeout as delay } from 'node:timers/promises';

// Serialize concurrent registrations for one identity, without gap-locking unrelated new users.
const logins=new Map<string,Promise<void>>();
async function registerIdentity<T>(key:string,fn:(connection:PoolConnection)=>Promise<T>) {
    const previous=logins.get(key);
    let done!:()=>void;
    const barrier=new Promise<void>(resolve=>{done=resolve;});
    logins.set(key,barrier);
    try {
        if(previous)await previous;
        for(let attempt=0;;attempt++){
            try{return await withTransaction(fn,true);}
            catch(error){
                const code=(error as {code?:string}).code;
                if(attempt>=2||(code!=='ER_LOCK_DEADLOCK'&&code!=='ER_DUP_ENTRY'))throw error;
                await delay(15*(1+attempt));
            }
        }
    } finally {
        done();if(logins.get(key)===barrier)logins.delete(key);
    }
}
import { nowUnix } from '../config';
import { AuthProviderError, resolveExternalIdentity } from '../auth/authProviders';
import { signAuthToken, verifyAuthToken } from '../utils/jwt';
import { GameRoleDto, getOrCreateRoleInTx, RoleServiceError } from './roleService';
import { wsHub } from '../ws/wsHub';
import { validateRoleName } from '../../../Project/assets/scripts/core/RoleNames';

export interface GameUserDto {
    userId: number;
    nickname: string;
    avatar: string;
    platform: string;
}

export interface LoginResult {
    token: string;
    sessionId: string;
    isNewUser: boolean;
    isNewRole: boolean;
    needsRoleName: boolean;
    user: GameUserDto;
    role: GameRoleDto;
}

function generateSessionId(): string {
    return crypto.randomBytes(16).toString('hex');
}

function sanitizeOptionalInitialRoleName(raw: string | undefined): string {
    const trimmed = (raw || '').replace(/[\u0000-\u001f\u007f-\u009f]/g, '').trim();
    if (!trimmed) return '';
    const check = validateRoleName(trimmed);
    if (check.ok === false) {
        throw new AuthProviderError(
            400,
            check.code === 'RESERVED' ? 'RESERVED_NICKNAME' : 'INVALID_ROLE_NAME',
            check.message
        );
    }
    return check.name;
}

export async function loginWithCode(params: {
    platform: string;
    code: string;
    clientVersion: string;
    ip: string;
    nickname?: string;
    avatar?: string;
}): Promise<LoginResult> {
    const identity = await resolveExternalIdentity(params.platform, params.code, params.ip);
    const sessionId = generateSessionId();
    const now = nowUnix();
    const cleanNick = sanitizeOptionalInitialRoleName(params.nickname || identity.nickname);
    const cleanAvatar = (params.avatar || identity.avatar || '').trim().slice(0, 500);

    const txResult = await registerIdentity(identity.platform+'|'+(identity.unionid||identity.openid),async conn => {
        let [authRows] = await conn.query<RowDataPacket[]>(
            `SELECT \`id\`, \`user_id\` FROM \`game_user_auth\`
             WHERE \`platform\` = ? AND \`openid\` = ?
             LIMIT 1 FOR UPDATE`,
            [identity.platform, identity.openid]
        );

        let userId: number | null = authRows.length ? Number(authRows[0].user_id) : null;
        let authId: number | null = authRows.length ? Number(authRows[0].id) : null;

        // If same developer entity has unionid bound under another sibling app on the same platform, link to same user_id
        if (!userId && identity.unionid) {
            const [unionRows] = await conn.query<RowDataPacket[]>(
                `SELECT \`user_id\` FROM \`game_user_auth\`
                 WHERE \`platform\` = ? AND \`unionid\` = ?
                 LIMIT 1 FOR UPDATE`,
                [identity.platform, identity.unionid]
            );
            if (unionRows.length) {
                userId = Number(unionRows[0].user_id);
            }
        }

        let isNewUser = false;
        let nickname = cleanNick;
        let avatar = cleanAvatar;

        if (!userId) {
            isNewUser = true;
            const [userRes] = await conn.execute<ResultSetHeader>(
                `INSERT INTO \`game_user\`
                 (\`nickname\`, \`avatar\`, \`status\`, \`register_platform\`, \`active_session_id\`,
                  \`last_login_platform\`, \`last_login_version\`, \`last_login_ip\`, \`last_login_time\`,
                  \`create_time\`, \`update_time\`)
                 VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    nickname,
                    avatar,
                    identity.platform,
                    sessionId,
                    identity.platform,
                    params.clientVersion,
                    params.ip,
                    now,
                    now,
                    now,
                ]
            );
            userId = Number(userRes.insertId);
        } else {
            const [users] = await conn.query<RowDataPacket[]>(
                `SELECT \`id\`, \`nickname\`, \`avatar\`, \`status\`
                 FROM \`game_user\`
                 WHERE \`id\` = ? AND \`delete_time\` IS NULL
                 LIMIT 1 FOR UPDATE`,
                [userId]
            );
            if (!users.length) {
                throw new AuthProviderError(401, 'USER_NOT_FOUND', '账号不存在或已被注销');
            }
            const existingUser = users[0];
            if (Number(existingUser.status) !== 1) {
                wsHub.kickBannedUser(userId);
                throw new AuthProviderError(403, 'ACCOUNT_BANNED', '您的账号已被禁用，请联系管理员');
            }
            nickname = String(existingUser.nickname || '').trim();
            avatar = String(existingUser.avatar || '').trim() || cleanAvatar;
            await conn.execute(
                `UPDATE \`game_user\`
                 SET \`nickname\` = ?, \`avatar\` = ?, \`active_session_id\` = ?,
                     \`last_login_platform\` = ?, \`last_login_version\` = ?,
                     \`last_login_ip\` = ?, \`last_login_time\` = ?, \`update_time\` = ?
                 WHERE \`id\` = ?`,
                [
                    nickname,
                    avatar,
                    sessionId,
                    identity.platform,
                    params.clientVersion,
                    params.ip,
                    now,
                    now,
                    userId,
                ]
            );
        }

        if (!authId) {
            await conn.execute(
                `INSERT INTO \`game_user_auth\`
                 (\`user_id\`, \`platform\`, \`appid\`, \`openid\`, \`unionid\`, \`session_key\`,
                  \`platform_nickname\`, \`platform_avatar\`, \`create_time\`, \`update_time\`)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    userId,
                    identity.platform,
                    identity.appid,
                    identity.openid,
                    identity.unionid,
                    identity.sessionKey,
                    cleanNick,
                    cleanAvatar,
                    now,
                    now,
                ]
            );
        } else {
            await conn.execute(
                `UPDATE \`game_user_auth\`
                 SET \`appid\` = ?, \`unionid\` = COALESCE(?, \`unionid\`), \`session_key\` = ?,
                     \`platform_nickname\` = IF(? <> '', ?, \`platform_nickname\`),
                     \`platform_avatar\` = IF(? <> '', ?, \`platform_avatar\`),
                     \`update_time\` = ?
                 WHERE \`id\` = ?`,
                [
                    identity.appid,
                    identity.unionid,
                    identity.sessionKey,
                    cleanNick,
                    cleanNick,
                    cleanAvatar,
                    cleanAvatar,
                    now,
                    authId,
                ]
            );
        }

        let role: GameRoleDto;
        let created: boolean;
        try {
            ({ role, created } = await getOrCreateRoleInTx(
                conn,
                userId,
                cleanNick,
                params.clientVersion,
                params.ip,
                Boolean(cleanNick)
            ));
        } catch (err) {
            if (err instanceof RoleServiceError) {
                throw new AuthProviderError(err.statusCode, err.errorCode, err.message);
            }
            throw err;
        }
        const effectiveName = role.nameSet ? role.roleName || nickname : '';
        if (effectiveName !== nickname) {
            nickname = effectiveName;
            await conn.execute(`UPDATE \`game_user\` SET \`nickname\` = ? WHERE \`id\` = ?`, [
                nickname,
                userId,
            ]);
        }

        return {
            userId,
            nickname,
            avatar,
            platform: identity.platform,
            isNewUser,
            isNewRole: created,
            role,
        };
    });

    // Immediately kick any older WebSocket connection on another device/window.
    wsHub.kickReplacedSession(txResult.userId, sessionId);

    const token = signAuthToken(txResult.userId, sessionId, txResult.platform);
    return {
        token,
        sessionId,
        isNewUser: txResult.isNewUser,
        isNewRole: txResult.isNewRole,
        needsRoleName: !txResult.role.nameSet,
        user: {
            userId: txResult.userId,
            nickname: txResult.nickname,
            avatar: txResult.avatar,
            platform: txResult.platform,
        },
        role: txResult.role,
    };
}

export async function resumeWithToken(params: {
    token: string;
    clientVersion: string;
    ip: string;
}): Promise<LoginResult> {
    const payload = verifyAuthToken(params.token);
    if (!payload) {
        throw new AuthProviderError(401, 'TOKEN_EXPIRED', '登录凭证已过期，请重新登录');
    }

    // Older TapTap clients retry with their current platform code after a 401.
    if (payload.platform === 'taptap_mini') {
        throw new AuthProviderError(401, 'PLATFORM_LOGIN_REQUIRED', '请使用当前 TapTap 账号重新登录');
    }

    const nextSessionId = generateSessionId();
    const now = nowUnix();

    const txResult = await withTransaction(async conn => {
        const [users] = await conn.query<RowDataPacket[]>(
            `SELECT \`id\`, \`nickname\`, \`avatar\`, \`status\`, \`active_session_id\`
             FROM \`game_user\`
             WHERE \`id\` = ? AND \`delete_time\` IS NULL
             LIMIT 1 FOR UPDATE`,
            [payload.uid]
        );
        if (!users.length) {
            throw new AuthProviderError(401, 'USER_NOT_FOUND', '账号不存在');
        }
        const user = users[0];
        if (Number(user.status) !== 1) {
            wsHub.kickBannedUser(payload.uid);
            throw new AuthProviderError(403, 'ACCOUNT_BANNED', '您的账号已被禁用');
        }
        if (String(user.active_session_id) !== payload.sid) {
            throw new AuthProviderError(
                409,
                'SESSION_REPLACED',
                '账号已在其他设备登录，正在重新验证身份'
            );
        }

        await conn.execute(
            `UPDATE \`game_user\`
             SET \`active_session_id\` = ?, \`last_login_version\` = ?, \`last_login_ip\` = ?,
                 \`last_login_time\` = ?, \`update_time\` = ?
             WHERE \`id\` = ?`,
            [nextSessionId, params.clientVersion, params.ip, now, now, payload.uid]
        );

        let nickname = String(user.nickname || '').trim();
        const { role, created } = await getOrCreateRoleInTx(
            conn,
            payload.uid,
            '',
            params.clientVersion,
            params.ip,
            false
        );
        if (role.nameSet && role.roleName && role.roleName !== nickname) {
            nickname = role.roleName;
            await conn.execute(`UPDATE \`game_user\` SET \`nickname\` = ? WHERE \`id\` = ?`, [
                nickname,
                payload.uid,
            ]);
        } else if (!role.nameSet && nickname) {
            nickname = '';
        }

        return {
            userId: payload.uid,
            nickname,
            avatar: String(user.avatar || ''),
            platform: payload.platform,
            isNewRole: created,
            role,
        };
    });

    wsHub.kickReplacedSession(txResult.userId, nextSessionId);

    const nextToken = signAuthToken(txResult.userId, nextSessionId, txResult.platform);
    return {
        token: nextToken,
        sessionId: nextSessionId,
        isNewUser: false,
        isNewRole: txResult.isNewRole,
        needsRoleName: !txResult.role.nameSet,
        user: {
            userId: txResult.userId,
            nickname: txResult.nickname,
            avatar: txResult.avatar,
            platform: txResult.platform,
        },
        role: txResult.role,
    };
}

export async function updatePlayerProfile(params: {
    userId: number;
    sessionId: string;
    platform: string;
    nickname: string;
    avatar: string;
}): Promise<{ nickname: string; avatar: string }> {
    const cleanAvatar = (params.avatar || '').trim().slice(0, 500);
    const now = nowUnix();

    return withTransaction(async conn => {
        const [users] = await conn.query<RowDataPacket[]>(
            `SELECT \`id\`, \`status\`, \`active_session_id\`, \`nickname\`, \`avatar\`
             FROM \`game_user\`
             WHERE \`id\` = ? AND \`delete_time\` IS NULL
             LIMIT 1 FOR UPDATE`,
            [params.userId]
        );
        if (!users.length || Number(users[0].status) !== 1) {
            throw new AuthProviderError(403, 'ACCOUNT_UNAVAILABLE', '账号状态异常');
        }
        if (String(users[0].active_session_id) !== params.sessionId) {
            throw new AuthProviderError(409, 'SESSION_REPLACED', '账号已在其他设备登录');
        }
        const [roles] = await conn.query<RowDataPacket[]>(
            `SELECT \`id\`, \`role_name\`, \`name_set\`
             FROM \`game_role\`
             WHERE \`user_id\` = ? AND \`server_id\` = 1 AND \`delete_time\` IS NULL
             LIMIT 1 FOR UPDATE`,
            [params.userId]
        );
        if (roles.length && Number(roles[0].name_set) === 1) {
            throw new AuthProviderError(409, 'ROLE_NAME_LOCKED', '角色名已固定，不可覆盖');
        }
        const check = validateRoleName(params.nickname);
        if (check.ok === false) {
            throw new AuthProviderError(
                400,
                check.code === 'RESERVED' ? 'RESERVED_NICKNAME' : 'INVALID_NICKNAME',
                check.message
            );
        }
        const cleanNick = check.name;
        const finalAvatar = cleanAvatar || String(users[0].avatar || '');
        if (roles.length) {
            try {
                await conn.execute(
                    `UPDATE \`game_role\`
                     SET \`role_name\` = ?, \`name_set\` = 1, \`role_name_key\` = ?, \`update_time\` = ?
                     WHERE \`id\` = ?`,
                    [cleanNick, cleanNick, now, Number(roles[0].id)]
                );
            } catch (err: any) {
                if (err?.code === 'ER_DUP_ENTRY') {
                    throw new AuthProviderError(409, 'DUPLICATE_ROLE_NAME', '该角色名已被占用，请重新输入');
                }
                throw err;
            }
        }
        await conn.execute(
            `UPDATE \`game_user\` SET \`nickname\` = ?, \`avatar\` = ?, \`update_time\` = ? WHERE \`id\` = ?`,
            [cleanNick, finalAvatar, now, params.userId]
        );
        await conn.execute(
            `UPDATE \`game_user_auth\`
             SET \`platform_nickname\` = ?, \`platform_avatar\` = ?, \`update_time\` = ?
             WHERE \`user_id\` = ? AND \`platform\` = ?`,
            [cleanNick, finalAvatar, now, params.userId, params.platform]
        );
        return { nickname: cleanNick, avatar: finalAvatar };
    });
}
