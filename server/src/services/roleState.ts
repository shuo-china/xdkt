import { withUserRoleLock, roleQueueTail } from './roleLock';
import { historyPayload } from './commandReceipt';
import { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { EconomySave } from '../../../Project/assets/scripts/core/EconomyStore';
import type { Point } from '../../../Project/assets/scripts/core/Battle';
import type { SkillId } from '../../../Project/assets/scripts/core/ProjectUIState';
import { hydrateRole, storeRoleParts } from './roleSaveParts';
import { afterCommit, withTransaction } from '../db';
import { nowUnix } from '../config';
import { AuthoritativeCombatProfile, computeAuthoritativeCombatProfile, createInitialRoleSave, extractClientSafeEconomy, ExtractedRoleStats, mergeClientCombatPrefsOnly, mergeClientPreferencesIntoAuthoritativeSave, RoleAssetTamperError, RoleValidationError, sanitizeLocation, sanitizeSavePayloadForClient } from './roleValidator';

export interface GameRoleDto {
    roleId: number;
    userId: number;
    serverId: number;
    roleName: string;
    nameSet: boolean;
    level: number;
    vip: number;
    gold: number;
    yuanbao: number;
    experienceMilli: number;
    weaponId: string;
    outfitId: string;
    mapId: string;
    posX: number;
    posY: number;
    saveVersion: number;
    saveRevision: number;
    saveChecksum: string;
    savePayload: string;
    lastSaveTime: number;
}

export class RoleServiceError extends Error {
    constructor(
        readonly statusCode: number,
        readonly errorCode: string,
        message: string,
        readonly extra?: Record<string, unknown>
    ) {
        super(message);
    }
}

const lastHistoryTimeByRole = new Map<number, number>();

type PresenceProfileHook = (userId: number, profile: AuthoritativeCombatProfile) => void;
let presenceProfileHook: PresenceProfileHook | null = null;
let nicknameHook: ((userId: number, nickname: string) => void) | null = null;

export function registerNicknameHook(hook: (userId: number, nickname: string) => void): void {
    nicknameHook = hook;
}

export function registerPresenceProfileHook(hook: PresenceProfileHook): void {
    presenceProfileHook = hook;
}

type PositionHook = (userId: number, mapId: string) => Point | null;
let positionHook: PositionHook | null = null;

export function registerPositionHook(hook: PositionHook): void {
    positionHook = hook;
}

function resolveAuthoritativeSaveLocation(userId: number, mapId: string, storedX: number, storedY: number) {
    const live = positionHook?.(userId, mapId);
    return sanitizeLocation(mapId, live?.x ?? storedX, live?.y ?? storedY);
}

export function notifyPresenceProfileChanged(userId: number, savePayload: string): void {
    if (!presenceProfileHook) return;
    try {
        const profile = computeAuthoritativeCombatProfile(savePayload);
        presenceProfileHook(userId, profile);
    } catch {
        // Ignore transient profile notification errors.
    }
}

function mapRoleRow(row: RowDataPacket): GameRoleDto {
    const safePayload = sanitizeSavePayloadForClient(String(row.save_payload || ''));
    return {
        roleId: Number(row.id),
        userId: Number(row.user_id),
        serverId: Number(row.server_id),
        roleName: String(row.role_name || ''),
        nameSet: Number(row.name_set) === 1,
        level: Number(row.level) || 1,
        vip: Number(row.vip) || 0,
        gold: Number(row.gold) || 0,
        yuanbao: Number(row.yuanbao) || 0,
        experienceMilli: Number(row.experience_milli) || 0,
        weaponId: String(row.weapon_id || ''),
        outfitId: String(row.outfit_id || ''),
        mapId: String(row.map_id || 'mengzhong'),
        posX: Number(row.pos_x) || 0,
        posY: Number(row.pos_y) || 0,
        saveVersion: Number(row.save_version) || 1,
        saveRevision: Number(row.save_revision) || 1,
        saveChecksum: String(row.save_checksum || ''),
        savePayload: safePayload,
        lastSaveTime: Number(row.last_save_time) || 0,
    };
}

export async function loadAuthoritativeRoleProfile(
    userId: number,
    skillToggles?: Partial<Record<SkillId, boolean>>
): Promise<{
    mapId: string;
    posX: number;
    posY: number;
    saveRevision: number;
    profile: AuthoritativeCombatProfile;
} | null> {
    const inflight = roleQueueTail(userId);
    if (inflight) {
        await inflight.catch(() => {});
    }
    return withTransaction(async conn => {
        const [rows] = await conn.query<RowDataPacket[]>(
            `SELECT \`id\`, \`save_checksum\`, \`map_id\`, \`pos_x\`, \`pos_y\`, \`save_revision\`, \`save_payload\`
             FROM \`game_role\`
             WHERE \`user_id\` = ? AND \`server_id\` = 1 AND \`delete_time\` IS NULL
             LIMIT 1 LOCK IN SHARE MODE`,
            [userId]
        );
        if (!rows.length) return null;
        const row = await hydrateRole(conn, rows[0]);
        const profile = computeAuthoritativeCombatProfile(
            String(row.save_payload || ''),
            skillToggles
        );
        return {
            mapId: String(row.map_id || 'mengzhong'),
            posX: Number(row.pos_x) || 0,
            posY: Number(row.pos_y) || 0,
            saveRevision: Number(row.save_revision) || 1,
            profile,
        };
    });
}

export async function getOrCreateRoleInTx(
    conn: PoolConnection,
    userId: number,
    initialRoleName: string,
    clientVersion: string,
    ip: string,
    initialNameSet = false
): Promise<{ role: GameRoleDto; created: boolean }> {
    const [existing] = await conn.query<RowDataPacket[]>(
        `SELECT * FROM \`game_role\`
         WHERE \`user_id\` = ? AND \`server_id\` = 1 AND \`delete_time\` IS NULL
         LIMIT 1 FOR UPDATE`,
        [userId]
    );
    if (existing.length > 0) {
        return { role: mapRoleRow(await hydrateRole(conn, existing[0])), created: false };
    }

    const cleanName = initialNameSet ? initialRoleName.trim() : '';
    const nameSetFlag = cleanName ? 1 : 0;
    const roleNameKey = cleanName ? cleanName : null;
    if (roleNameKey) {
        const [dup] = await conn.query<RowDataPacket[]>(
            `SELECT \`id\` FROM \`game_role\`
             WHERE \`server_id\` = 1 AND \`delete_time\` IS NULL AND \`role_name_key\` = ?
             LIMIT 1`,
            [roleNameKey]
        );
        if (dup.length > 0) {
            throw new RoleServiceError(409, 'DUPLICATE_ROLE_NAME', '该角色名已被占用，请重新输入');
        }
    }

    const initial = createInitialRoleSave();
    const now = nowUnix();
    let insertRes: ResultSetHeader;
    try {
        [insertRes] = await conn.execute<ResultSetHeader>(
            `INSERT INTO \`game_role\`
             (\`user_id\`, \`server_id\`, \`role_name\`, \`name_set\`, \`role_name_key\`,
              \`level\`, \`vip\`, \`gold\`, \`yuanbao\`, \`experience_milli\`,
              \`weapon_id\`, \`outfit_id\`, \`map_id\`, \`pos_x\`, \`pos_y\`,
              \`save_version\`, \`save_revision\`, \`save_checksum\`, \`save_payload\`,
              \`last_save_ip\`, \`last_save_time\`, \`create_time\`, \`update_time\`)
             VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'mengzhong', 0, 0, ?, 1, ?, ?, ?, ?, ?, ?)`,
            [
                userId,
                cleanName,
                nameSetFlag,
                roleNameKey,
                initial.level,
                initial.vip,
                initial.gold,
                initial.yuanbao,
                initial.experienceMilli,
                initial.weaponId,
                initial.outfitId,
                initial.saveVersion,
                initial.saveChecksum,
                initial.normalizedRaw,
                ip,
                now,
                now,
                now,
            ]
        );
    } catch (err: any) {
        if (err?.code === 'ER_DUP_ENTRY') {
            throw new RoleServiceError(409, 'DUPLICATE_ROLE_NAME', '该角色名已被占用，请重新输入');
        }
        throw err;
    }
    const roleId = Number(insertRes.insertId);
    await conn.execute(
        `INSERT INTO \`game_role_save_history\`
         (\`role_id\`, \`user_id\`, \`save_revision\`, \`reason\`, \`level\`, \`vip\`, \`gold\`, \`yuanbao\`,
          \`client_version\`, \`save_payload\`, \`create_time\`, \`update_time\`)
         VALUES (?, ?, 1, 'create', ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            roleId,
            userId,
            initial.level,
            initial.vip,
            initial.gold,
            initial.yuanbao,
            clientVersion,
            historyPayload(initial.normalizedRaw),
            now,
            now,
        ]
    );

    const [createdRows] = await conn.query<RowDataPacket[]>(
        `SELECT * FROM \`game_role\` WHERE \`id\` = ? LIMIT 1`,
        [roleId]
    );
    return { role: mapRoleRow(createdRows[0]), created: true };
}

export interface CommitRoleSaveInput {
    userId: number;
    sessionId: string;
    clientVersion: string;
    baseRevision: number;
    savePayload: string;
    mapId?: string;
    posX?: number;
    posY?: number;
    reason?: string;
    ip: string;
}

export interface CommitRoleSaveResult {
    saveRevision: number;
    saveChecksum: string;
    savedAt: number;
    level: number;
    vip: number;
    gold: number;
    yuanbao: number;
}

const HISTORY_INTERVAL_SECONDS = 600;
const MAX_HISTORY_PER_ROLE = 20;

export async function recordSaveHistoryIfNeeded(
    conn: PoolConnection,
    params: {
        roleId: number;
        userId: number;
        prevLevel: number;
        prevVip: number;
        nextRevision: number;
        extracted: ExtractedRoleStats;
        clientVersion: string;
        now: number;
    }
): Promise<void> {
    let historyReason: string | null = null;
    if (params.extracted.level > params.prevLevel) historyReason = 'level_up';
    else if (params.extracted.vip > params.prevVip) historyReason = 'vip_up';
    else {
        let lastTime = lastHistoryTimeByRole.get(params.roleId);
        if (lastTime === undefined) {
            const [lastHist] = await conn.query<RowDataPacket[]>(
                `SELECT \`create_time\` FROM \`game_role_save_history\`
                 WHERE \`role_id\` = ? ORDER BY \`id\` DESC LIMIT 1`,
                [params.roleId]
            );
            lastTime = Number(lastHist[0]?.create_time) || 0;
            lastHistoryTimeByRole.set(params.roleId, lastTime);
        }
        if (params.now - lastTime >= HISTORY_INTERVAL_SECONDS) {
            historyReason = 'periodic';
        }
    }

    if (!historyReason) return;

    await conn.execute(
        `INSERT INTO \`game_role_save_history\`
         (\`role_id\`, \`user_id\`, \`save_revision\`, \`reason\`, \`level\`, \`vip\`, \`gold\`, \`yuanbao\`,
          \`client_version\`, \`save_payload\`, \`create_time\`, \`update_time\`)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            params.roleId,
            params.userId,
            params.nextRevision,
            historyReason,
            params.extracted.level,
            params.extracted.vip,
            params.extracted.gold,
            params.extracted.yuanbao,
            params.clientVersion,
            historyPayload(params.extracted.normalizedRaw),
            params.now,
            params.now,
        ]
    );
    afterCommit(conn,()=>lastHistoryTimeByRole.set(params.roleId, params.now));
    const [oldRows] = await conn.query<RowDataPacket[]>(
        `SELECT \`id\` FROM \`game_role_save_history\`
         WHERE \`role_id\` = ?
         ORDER BY \`id\` DESC
         LIMIT 100 OFFSET ?`,
        [params.roleId, MAX_HISTORY_PER_ROLE]
    );
    if (oldRows.length > 0) {
        const ids = oldRows.map(r => Number(r.id));
        await conn.query(
            `DELETE FROM \`game_role_save_history\` WHERE \`id\` IN (${ids.map(() => '?').join(',')})`,
            ids
        );
    }
}

export async function lockActiveUserAndRole(
    conn: PoolConnection,
    userId: number,
    sessionId?: string
): Promise<RowDataPacket> {
    const [users] = await conn.query<RowDataPacket[]>(
        `SELECT \`id\`, \`status\`, \`active_session_id\`
         FROM \`game_user\`
         WHERE \`id\` = ? AND \`delete_time\` IS NULL
         LIMIT 1 FOR UPDATE`,
        [userId]
    );
    if (!users.length) {
        throw new RoleServiceError(401, 'USER_NOT_FOUND', '账号不存在');
    }
    const user = users[0];
    if (Number(user.status) !== 1) {
        throw new RoleServiceError(403, 'ACCOUNT_BANNED', '您的账号已被禁用，无法保存进度');
    }
    if (sessionId && String(user.active_session_id) !== sessionId) {
        throw new RoleServiceError(
            409,
            'SESSION_REPLACED',
            '您的账号已在其他设备或窗口登录，当前连接已停止写入'
        );
    }

    const [roles] = await conn.query<RowDataPacket[]>(
        `SELECT \`id\`, \`role_name\`, \`name_set\`, \`level\`, \`vip\`, \`gold\`, \`yuanbao\`, \`map_id\`, \`pos_x\`, \`pos_y\`,
                \`save_version\`, \`save_revision\`, \`save_checksum\`, \`save_payload\`, \`last_save_time\`
         FROM \`game_role\`
         WHERE \`user_id\` = ? AND \`server_id\` = 1 AND \`delete_time\` IS NULL
         LIMIT 1 FOR UPDATE`,
        [userId]
    );
    if (!roles.length) {
        throw new RoleServiceError(404, 'ROLE_NOT_FOUND', '未找到角色存档记录');
    }
    return hydrateRole(conn, roles[0]);
}

export async function persistExtractedRoleInTx(
    conn: PoolConnection,
    role: RowDataPacket,
    userId: number,
    extracted: ExtractedRoleStats,
    nextMapId: string,
    nextPosX: number,
    nextPosY: number,
    clientVersion: string,
    ip: string,
    stableItems=0
): Promise<{ nextRevision: number; now: number }> {
    const currentRevision = Number(role.save_revision);
    const nextRevision = currentRevision + 1;
    const now = nowUnix();

    const marker = await storeRoleParts(conn, role, extracted.normalizedRaw,stableItems);
    const [updateRes] = await conn.execute<ResultSetHeader>(
        `UPDATE \`game_role\`
         SET \`level\` = ?, \`vip\` = ?, \`gold\` = ?, \`yuanbao\` = ?, \`experience_milli\` = ?,
             \`weapon_id\` = ?, \`outfit_id\` = ?, \`map_id\` = ?, \`pos_x\` = ?, \`pos_y\` = ?,
             \`save_version\` = ?, \`save_revision\` = ?, \`save_checksum\` = ?, \`save_payload\` = ?,
             \`last_save_ip\` = ?, \`last_save_time\` = ?, \`update_time\` = ?
         WHERE \`id\` = ? AND \`save_revision\` = ?`,
        [
            extracted.level,
            extracted.vip,
            extracted.gold,
            extracted.yuanbao,
            extracted.experienceMilli,
            extracted.weaponId,
            extracted.outfitId,
            nextMapId,
            nextPosX,
            nextPosY,
            extracted.saveVersion,
            nextRevision,
            extracted.saveChecksum,
            marker,
            ip,
            now,
            now,
            Number(role.id),
            currentRevision,
        ]
    );
    if (updateRes.affectedRows !== 1) {
        throw new RoleServiceError(409, 'REVISION_CONFLICT', '存档并发冲突，请重试');
    }

    await recordSaveHistoryIfNeeded(conn, {
        roleId: Number(role.id),
        userId,
        prevLevel: Number(role.level) || 1,
        prevVip: Number(role.vip) || 0,
        nextRevision,
        extracted,
        clientVersion,
        now,
    });

    return { nextRevision, now };
}

function storedSaveResult(role: RowDataPacket): CommitRoleSaveResult {
    return {
        saveRevision: Number(role.save_revision), saveChecksum: role.save_checksum,
        savedAt: Number(role.last_save_time), level: Number(role.level), vip: Number(role.vip),
        gold: Number(role.gold), yuanbao: Number(role.yuanbao),
    };
}

async function persistLocationOnly(
    conn: PoolConnection, role: RowDataPacket, location: ReturnType<typeof sanitizeLocation>, ip: string
): Promise<CommitRoleSaveResult> {
    const ack = storedSaveResult(role);
    if (location.mapId === role.map_id && location.posX === Number(role.pos_x) && location.posY === Number(role.pos_y)) {
        return ack;
    }
    const now = nowUnix();
    const [res] = await conn.execute<ResultSetHeader>(
        'UPDATE game_role SET map_id=?, pos_x=?, pos_y=?, save_revision=save_revision+1, ' +
        'last_save_ip=?, last_save_time=?, update_time=? WHERE id=? AND save_revision=?',
        [location.mapId, location.posX, location.posY, ip, now, now, role.id, ack.saveRevision]
    );
    if (res.affectedRows !== 1) throw new RoleServiceError(409, 'REVISION_CONFLICT', '存档并发冲突，请重试');
    return { ...ack, saveRevision: ack.saveRevision + 1, savedAt: now };
}

export async function commitRoleSave(input: CommitRoleSaveInput): Promise<CommitRoleSaveResult> {
    if (!Number.isSafeInteger(input.baseRevision) || input.baseRevision < 1) {
        throw new RoleServiceError(400, 'INVALID_BASE_REVISION', '无效的存档基准修订号');
    }

    return withUserRoleLock(input.userId, () =>
        withTransaction(async conn => {
            const role = await lockActiveUserAndRole(conn, input.userId, input.sessionId);
            const currentRevision = Number(role.save_revision);
            const currentSaveVersion = Number(role.save_version) || 1;
            const currentMapId = String(role.map_id || 'mengzhong');

            if (input.mapId !== undefined && String(input.mapId) !== currentMapId) {
                throw new RoleServiceError(
                    403,
                    'FORBIDDEN_MAP_OVERRIDE',
                    '跨图切换必须通过服务端传送校验，禁止直接覆盖地图存档'
                );
            }

            let extracted: ExtractedRoleStats | null;
            try {
                extracted = mergeClientPreferencesIntoAuthoritativeSave(
                    String(role.save_payload || ''),
                    input.savePayload
                );
            } catch (error) {
                if (error instanceof RoleAssetTamperError) {
                    throw new RoleServiceError(
                        403,
                        'FORBIDDEN_CLIENT_STATE_MUTATION',
                        error.message
                    );
                }
                const msg =
                    error instanceof RoleValidationError ? error.message : '存档数据校验未通过';
                throw new RoleServiceError(400, 'INVALID_SAVE_PAYLOAD', msg);
            }

            if (extracted && extracted.saveVersion < currentSaveVersion) {
                throw new RoleServiceError(
                    426,
                    'SAVE_VERSION_OUTDATED',
                    '云端存档来自更新版本的客户端，请更新游戏后再试'
                );
            }

            // Idempotent retry protection
            if (input.baseRevision + 1 === currentRevision) {
                return storedSaveResult(role);
            }

            if (input.baseRevision !== currentRevision) {
                throw new RoleServiceError(
                    409,
                    'REVISION_CONFLICT',
                    '存档修订号与云端不一致，请重新加载同步最新存档',
                    { serverRevision: currentRevision }
                );
            }

            const location = resolveAuthoritativeSaveLocation(
                input.userId,
                currentMapId,
                Number(role.pos_x) || 0,
                Number(role.pos_y) || 0
            );

            if (!extracted) return persistLocationOnly(conn, role, location, input.ip);

            const { nextRevision, now } = await persistExtractedRoleInTx(
                conn,
                role,
                input.userId,
                extracted,
                location.mapId,
                location.posX,
                location.posY,
                input.clientVersion,
                input.ip
            );

            notifyPresenceProfileChanged(input.userId, extracted.normalizedRaw);

            return {
                saveRevision: nextRevision,
                saveChecksum: extracted.saveChecksum,
                savedAt: now,
                level: extracted.level,
                vip: extracted.vip,
                gold: extracted.gold,
                yuanbao: extracted.yuanbao,
            };
        })
    );
}

export async function commitRolePrefsAndLocation(input: {
    userId: number;
    sessionId: string;
    clientVersion: string;
    combatRecord?: string | null;
    mapId?: string;
    posX?: number;
    posY?: number;
    ip: string;
}): Promise<CommitRoleSaveResult> {
    return withUserRoleLock(input.userId, () =>
        withTransaction(async conn => {
            const role = await lockActiveUserAndRole(conn, input.userId, input.sessionId);
            const currentMapId = String(role.map_id || 'mengzhong');

            if (input.mapId !== undefined && String(input.mapId) !== currentMapId) {
                throw new RoleServiceError(
                    403,
                    'FORBIDDEN_MAP_OVERRIDE',
                    '跨图切换必须通过服务端传送校验，禁止直接覆盖地图存档'
                );
            }

            let extracted: ExtractedRoleStats | null;
            try {
                extracted = mergeClientCombatPrefsOnly(
                    String(role.save_payload || ''),
                    input.combatRecord
                );
            } catch (error) {
                const msg =
                    error instanceof RoleValidationError ? error.message : '角色战斗设置校验未通过';
                throw new RoleServiceError(400, 'INVALID_SAVE_PAYLOAD', msg);
            }

            const location = resolveAuthoritativeSaveLocation(
                input.userId,
                currentMapId,
                Number(role.pos_x) || 0,
                Number(role.pos_y) || 0
            );

            if (!extracted) return persistLocationOnly(conn, role, location, input.ip);

            const { nextRevision, now } = await persistExtractedRoleInTx(
                conn,
                role,
                input.userId,
                extracted,
                location.mapId,
                location.posX,
                location.posY,
                input.clientVersion,
                input.ip
            );

            if (input.combatRecord !== undefined) {
                notifyPresenceProfileChanged(input.userId, extracted.normalizedRaw);
            }

            return {
                saveRevision: nextRevision,
                saveChecksum: extracted.saveChecksum,
                savedAt: now,
                level: extracted.level,
                vip: extracted.vip,
                gold: extracted.gold,
                yuanbao: extracted.yuanbao,
            };
        })
    );
}

export async function loadAuthoritativeEconomySync(userId: number): Promise<{
    saveRevision: number;
    level: number;
    vip: number;
    gold: number;
    yuanbao: number;
    economySnapshot: EconomySave;
} | null> {
    return withUserRoleLock(userId, () => withTransaction(async conn => {
        const [rows] = await conn.query<RowDataPacket[]>(
            `SELECT \`id\`, \`save_checksum\`, \`level\`, \`vip\`, \`gold\`, \`yuanbao\`, \`save_revision\`, \`save_payload\`
             FROM \`game_role\`
             WHERE \`user_id\` = ? AND \`server_id\` = 1 AND \`delete_time\` IS NULL
             LIMIT 1 LOCK IN SHARE MODE`,
            [userId]
        );
        if (!rows.length) return null;
        const row = await hydrateRole(conn, rows[0]);
        const economySnapshot = extractClientSafeEconomy(String(row.save_payload || ''));
        return {
            saveRevision: Number(row.save_revision) || 1,
            level: Number(row.level) || 1,
            vip: Number(row.vip) || 0,
            gold: Number(row.gold) || 0,
            yuanbao: Number(row.yuanbao) || 0,
            economySnapshot,
        };
    }));
}

export function notifyRoleName(id:number,name:string){
    try{nicknameHook?.(id,name);}catch{/* Presence refresh is best effort. */}
}
