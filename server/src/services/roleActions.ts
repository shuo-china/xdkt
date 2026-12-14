import { BOSS_HOME_ID } from '../../../Project/assets/scripts/core/BossHome';
import { withUserRoleLock } from './roleLock';
import { cancelPosition } from './positionWriter';
import { commandId, findResult, saveResult } from './commandReceipt';
import { acceptsReceipt, actionIssuedAt, lockReceiptWindow } from './commandRetention';
import { buildEconomyDeltaPatch, EconomyDeltaPatch, EconomySave, Money, ROLE_RENAME_COST } from '../../../Project/assets/scripts/core/EconomyStore';
import type { Point } from '../../../Project/assets/scripts/core/Battle';
import { withRetryableTransaction } from '../db';
import { nowUnix } from '../config';
import { GiftCodeError, redeemGiftCodeInTx } from './giftCodeService';
import { computeAuthoritativeCombatProfile, extractClientSafeEconomy, ExtractedRoleStats, getAuthoritativeWorldMapTravelCost, mutateAuthoritativeRoleSave, pickServerTravelArrival } from './roleValidator';
import { RoleServiceError, lockActiveUserAndRole, persistExtractedRoleInTx, notifyPresenceProfileChanged, notifyRoleName } from './roleState';
import { requireValidRoleName, writeRoleNameInTx } from './roleNaming';
import { growthAction } from './growthAction';
import { equipmentAction } from './equipmentAction';
import { warehouseAction } from './warehouseAction';
import { craftingAction } from './craftingAction';

export interface AuthoritativeActionInput {
    userId: number;
    sessionId: string;
    clientVersion: string;
    ip: string;
    reqId?: string;
    action: string;
    params: Record<string, any>;
    /** Optional pre-computed destination from fieldPresence for use_random_scroll (pure, no room mutation) */
    pickRandomScrollPoint?: () => Point;
    assertCanReturnToTown?: () => void;
    /** Optional post-commit callback to apply and broadcast the random scroll teleport */
    applyRandomScrollTeleport?: (destination: Point) => Point;
    /** Optional pre-check before deducting 65-diamond revival fee */
    assertCanFieldRevive?: () => void;
    /** Optional post-commit callback to broadcast field revival */
    verifyAndApplyFieldRevive?: (fallback?: {
        x: number;
        y: number;
        maxHp: number;
    }) => { x: number; y: number; hp: number; maxHp: number };
}

export interface AuthoritativeActionOutput {
    replayed?: boolean;
    action: string;
    result: any;
    saveRevision: number;
    savedAt: number;
    mapId: string;
    posX: number;
    posY: number;
    level: number;
    vip: number;
    gold: number;
    yuanbao: number;
    weaponId: string;
    outfitId: string;
    economySnapshot: EconomySave;
    economyDelta: EconomyDeltaPatch;
}

export async function executeAuthoritativeRoleAction(
    input: AuthoritativeActionInput
): Promise<AuthoritativeActionOutput> {
    const action = String(input.action || '').trim();
    if (!action) {
        throw new RoleServiceError(400, 'MISSING_ACTION', '缺少角色操作类型');
    }
    const params = input.params && typeof input.params === 'object' ? input.params : {};
    const reqId = typeof input.reqId === 'string' ? input.reqId.trim() : '';
    if (!reqId || reqId.length > 128) {
        throw new RoleServiceError(400, 'INVALID_REQUEST_ID', '角色操作缺少有效的请求编号');
    }
    // The durable identity survives session rotation. Authenticate the current session and load
    // the current role before replay, so a stale socket cannot recover an old asset snapshot.
    const key = commandId('action', JSON.stringify([input.userId, action, reqId]));
    return withUserRoleLock(input.userId, async () => {
        const txOut = await withRetryableTransaction(async conn => {
            const role = await lockActiveUserAndRole(conn, input.userId, input.sessionId);
            const prior = await findResult(conn, key);
            if (prior === true) {
                throw new RoleServiceError(409, 'COMMAND_EXPIRED', '该操作已处理，请重新登录核对角色状态');
            }
            if (prior) {
                const unchanged = mutateAuthoritativeRoleSave(role.save_payload, () => undefined).extracted;
                return { ...prior, replay: true, extracted: unchanged, saveRevision: Number(role.save_revision),
                    mapId: role.map_id, posX: Number(role.pos_x), posY: Number(role.pos_y),
                    economyDelta: buildEconomyDeltaPatch(unchanged.economySnapshot, unchanged.economySnapshot) };
            }
            // Existing opaque IDs may replay their exact stored result. A fresh
            // operation must have an immutable timestamp before it can mutate assets.
            const issuedAt = actionIssuedAt(reqId);
            if (issuedAt === null) {
                throw new RoleServiceError(400, 'INVALID_REQUEST_ID', '操作编号无效，请更新游戏后重新进入');
            }
            if (!acceptsReceipt(await lockReceiptWindow(conn), issuedAt)) {
                throw new RoleServiceError(409, 'COMMAND_EXPIRED', '操作已过期，请重新登录核对角色状态');
            }
            const rawSave = String(role.save_payload || '');
            let nextMapId = String(role.map_id || 'mengzhong');
            let nextPosX = Number(role.pos_x) || 0;
            let nextPosY = Number(role.pos_y) || 0;
            let actionResult: any = null;
            let extracted: ExtractedRoleStats;
            let profileDirty = false;

            try {
                if (action === 'rename_role') {
                    const cleanName = requireValidRoleName(String(params.roleName || ''));
                    if (Number(role.name_set) !== 1) {
                        throw new RoleServiceError(409, 'ROLE_NAME_REQUIRED', '请先创建角色名');
                    }
                    if (cleanName === String(role.role_name)) {
                        throw new RoleServiceError(400, 'ROLE_NAME_UNCHANGED', '新名字不能和当前名字相同');
                    }
                    if (typeof params.expectedName !== 'string' || params.expectedName !== String(role.role_name)) {
                        throw new RoleServiceError(409, 'ROLE_NAME_CHANGED', '角色名已更新，请重新打开改名弹窗');
                    }
                    const out = mutateAuthoritativeRoleSave(rawSave, eco => {
                        if (eco.wallet.yuanbao < ROLE_RENAME_COST) {
                            throw new RoleServiceError(400, 'NOT_ENOUGH_DIAMONDS', '钻石不足');
                        }
                        eco.spendRoleRename();
                        return { roleName: cleanName };
                    });
                    await writeRoleNameInTx(conn, input.userId, Number(role.id), cleanName, nowUnix());
                    actionResult = out.result;
                    extracted = out.extracted;
                } else if (action === 'redeem_gift_code') {
                    const preMutated = mutateAuthoritativeRoleSave(rawSave, eco => ({
                        redeemed: eco.snapshot.redeemedGiftCodes ?? [],
                    }));
                    const gift = await redeemGiftCodeInTx(
                        conn,
                        input.userId,
                        Number(role.id),
                        String(params.code || ''),
                        preMutated.result.redeemed
                    );
                    const applied = mutateAuthoritativeRoleSave(rawSave, eco =>
                        eco.grantVerifiedGiftReward(gift.code, {
                            gold: gift.gold,
                            yuanbao: gift.yuanbao,
                        })
                    );
                    actionResult = { reward: applied.result };
                    extracted = applied.extracted;
                } else if (action === 'upgrade_vip' || action === 'upgrade_stone' || action === 'upgrade_skill' || action === 'collect_bestiary') {
                    ({actionResult,extracted,profileDirty}=growthAction(action,params,rawSave));
                } else if (action === 'buy_equipment' || action === 'equip' || action === 'lock_equipment') {
                    ({actionResult,extracted,profileDirty}=equipmentAction(action,params,rawSave));
                } else if (action === 'warehouse_deposit' || action === 'warehouse_withdraw' || action === 'warehouse_sort') {
                    ({actionResult,extracted,profileDirty}=warehouseAction(action,params,rawSave,nextMapId));
                } else if (action === 'recycle' || action === 'save_auto_recycle' || action === 'enhance' || action === 'improve_weapon_luck') {
                    ({actionResult,extracted,profileDirty}=craftingAction(action,params,rawSave));
                } else if (action === 'buy_random_scrolls') {
                    const quantity = Math.floor(Number(params.quantity));
                    const out = mutateAuthoritativeRoleSave(rawSave, eco => {
                        eco.buyRandomScrolls(quantity);
                        return { quantity, randomScrolls: eco.randomScrolls };
                    });
                    actionResult = out.result;
                    extracted = out.extracted;
                } else if (action === 'use_random_scroll') {
                    if (!input.pickRandomScrollPoint) {
                        throw new Error('当前不在野外战斗地图，无法使用随机卷轴');
                    }
                    const out = mutateAuthoritativeRoleSave(rawSave, eco => {
                        eco.useRandomScroll();
                        const destination = input.pickRandomScrollPoint!();
                        return { destination, randomScrolls: eco.randomScrolls };
                    });
                    nextPosX = Math.round(out.result.destination.x * 1000) / 1000;
                    nextPosY = Math.round(out.result.destination.y * 1000) / 1000;
                    actionResult = out.result;
                    extracted = out.extracted;
                } else if (action === 'travel') {
                    const targetMapId = String(params.targetMapId || '').trim();
                    if (targetMapId === BOSS_HOME_ID && (nextMapId !== 'mengzhong' ||
                        (params.mode !== 'solo' && params.mode !== 'multi'))) {
                        throw new RoleServiceError(400, 'INVALID_BOSS_HOME_ENTRY', '请从盟重土城选择BOSS之家入口');
                    }
                    if (targetMapId === 'mengzhong') input.assertCanReturnToTown?.();
                    const mode: 'solo' | 'multi' = params.mode === 'multi' ? 'multi' : 'solo';
                    const cost: Money = getAuthoritativeWorldMapTravelCost(targetMapId);
                    const arrival = pickServerTravelArrival(targetMapId, rawSave);
                    const out = mutateAuthoritativeRoleSave(rawSave, eco => {
                        if (targetMapId === 'mengzhong') {
                            eco.finishTownRecovery();
                        } else {
                            eco.spendTravel(cost);
                        }
                        return {
                            targetMapId,
                            mode: targetMapId === 'mengzhong' ? 'solo' : mode,
                            arrival,
                            cost,
                        };
                    });
                    nextMapId =
                        targetMapId === 'mengzhong'
                            ? 'mengzhong'
                            : mode === 'multi'
                            ? `multi:${targetMapId}`
                            : targetMapId;
                    nextPosX = arrival.x;
                    nextPosY = arrival.y;
                    actionResult = out.result;
                    extracted = out.extracted;
                } else if (action === 'revive') {
                    if (!input.verifyAndApplyFieldRevive) {
                        throw new Error('当前不在阵亡状态，无需原地复活');
                    }
                    input.assertCanFieldRevive?.();
                    const out = mutateAuthoritativeRoleSave(rawSave, eco => {
                        eco.spendRevival();
                        return { pendingApply: true };
                    });
                    actionResult = out.result;
                    extracted = out.extracted;
                } else if (action === 'finish_town_recovery') {
                    input.assertCanReturnToTown?.();
                    const out = mutateAuthoritativeRoleSave(rawSave, eco => {
                        eco.finishTownRecovery();
                        return { recovered: true };
                    });
                    if (nextMapId !== 'mengzhong') {
                        const townArrival = pickServerTravelArrival('mengzhong');
                        nextMapId = 'mengzhong';
                        nextPosX = townArrival.x;
                        nextPosY = townArrival.y;
                    }
                    actionResult = out.result;
                    extracted = out.extracted;
                } else {
                    throw new RoleServiceError(400, 'UNKNOWN_ROLE_ACTION', `不支持的操作: ${action}`);
                }
            } catch (error) {
                if (error instanceof RoleServiceError) throw error;
                if (error instanceof GiftCodeError) {
                    throw new RoleServiceError(error.statusCode, error.errorCode, error.message);
                }
                throw new RoleServiceError(
                    400,
                    'ROLE_ACTION_REJECTED',
                    error instanceof Error ? error.message : '操作未通过服务端校验'
                );
            }

            const beforeEco = extractClientSafeEconomy(rawSave);
            const economyDelta = buildEconomyDeltaPatch(beforeEco, extracted.economySnapshot);
            const { nextRevision, now } = await persistExtractedRoleInTx(
                conn,
                role,
                input.userId,
                extracted,
                nextMapId,
                nextPosX,
                nextPosY,
                input.clientVersion,
                input.ip
            );

            // Replay always uses the locked role's current location. Keep the original
            // action result (including travel arrival), timestamp and legacy JSON shape.
            if (!await saveResult(conn, key, issuedAt, {action, result: actionResult, savedAt: now})) {
                throw new RoleServiceError(409, 'COMMAND_EXPIRED', '该操作已处理，请重新登录核对角色状态');
            }
            return {
                replay:false,
                action,
                result: actionResult,
                saveRevision: nextRevision,
                savedAt: now,
                mapId: nextMapId,
                posX: nextPosX,
                posY: nextPosY,
                extracted,
                economyDelta,
                profileDirty,
            };
        });

        if (!txOut.replay && ['travel', 'revive', 'finish_town_recovery', 'use_random_scroll'].includes(action)) {
            cancelPosition(input.userId);
        }
        if (!txOut.replay && action === 'rename_role') {
            // Publish only the committed name, once; cached retries must not rebroadcast stale names.
            notifyRoleName(input.userId,txOut.result.roleName);
        }
        let finalResult = txOut.result;
        if (
            !txOut.replay && action === 'use_random_scroll' &&
            input.applyRandomScrollTeleport &&
            txOut.result?.destination
        ) {
            const appliedDestination = input.applyRandomScrollTeleport(txOut.result.destination);
            finalResult = { ...txOut.result, destination: appliedDestination };
        }
        if (!txOut.replay && action === 'revive' && input.verifyAndApplyFieldRevive) {
            const profile = computeAuthoritativeCombatProfile(txOut.extracted.normalizedRaw);
            finalResult = input.verifyAndApplyFieldRevive({
                x: txOut.posX,
                y: txOut.posY,
                maxHp: profile.stats.maxHp,
            });
        }
        if (txOut.profileDirty) {
            notifyPresenceProfileChanged(input.userId, txOut.extracted.normalizedRaw);
        }

        const output: AuthoritativeActionOutput = {
            ...(txOut.replay ? { replayed: true } : {}),
            action: txOut.action,
            result: finalResult,
            saveRevision: txOut.saveRevision,
            savedAt: txOut.savedAt,
            mapId: txOut.mapId,
            posX: txOut.posX,
            posY: txOut.posY,
            level: txOut.extracted.level,
            vip: txOut.extracted.vip,
            gold: txOut.extracted.gold,
            yuanbao: txOut.extracted.yuanbao,
            weaponId: txOut.extracted.weaponId,
            outfitId: txOut.extracted.outfitId,
            economySnapshot: txOut.extracted.economySnapshot,
            economyDelta: txOut.economyDelta,
        };
        return output;
    });
}

/**
 * Settle a monster kill directly on the server for either a Solo Field room or Multiplayer Field room.
 */
