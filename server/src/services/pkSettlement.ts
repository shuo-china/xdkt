import { withUserRoleLock, withUserRoleLocks } from './roleLock';
import { RowDataPacket } from 'mysql2/promise';
import { buildEconomyDeltaPatch, EconomyDeltaPatch, EconomySave, EquipmentInstance } from '../../../Project/assets/scripts/core/EconomyStore';
import type { FieldDeathDropSummary } from '../../../Project/assets/scripts/core/FieldPresenceTypes';
import { PK_KILL_GAIN, PkKillerKind, rollDeathDropSelection, sanitizePkPoints } from '../../../Project/assets/scripts/core/PkRules';
import { hydrateRole } from './roleSaveParts';
import { withTransaction } from '../db';
import { csprngFloat, extractClientSafeEconomy, mutateAuthoritativeRoleSave } from './roleValidator';
import { persistExtractedRoleInTx, notifyPresenceProfileChanged } from './roleState';

export async function recordAuthoritativePlayerDefeat(userId: number): Promise<{
    saveRevision: number;
    economySnapshot: EconomySave;
    economyDelta: EconomyDeltaPatch;
} | null> {
    return withUserRoleLock(userId, () =>
        withTransaction(async conn => {
            const [roles] = await conn.query<RowDataPacket[]>(
                `SELECT \`id\`, \`level\`, \`vip\`, \`gold\`, \`yuanbao\`, \`map_id\`, \`pos_x\`, \`pos_y\`,
                        \`save_version\`, \`save_revision\`, \`save_checksum\`, \`save_payload\`, \`last_save_time\`
                 FROM \`game_role\`
                 WHERE \`user_id\` = ? AND \`server_id\` = 1 AND \`delete_time\` IS NULL
                 LIMIT 1 FOR UPDATE`,
                [userId]
            );
            if (!roles.length) return null;
            const role = await hydrateRole(conn, roles[0]);
            const rawSave = String(role.save_payload || '');
            const beforeEco = extractClientSafeEconomy(rawSave);
            const mutated = mutateAuthoritativeRoleSave(rawSave, eco => {
                const wasPending = eco.pendingDefeat;
                eco.recordDefeat();
                return !wasPending;
            });
            if (!mutated.result) {
                return {
                    saveRevision: Number(role.save_revision) || 1,
                    economySnapshot: mutated.extracted.economySnapshot,
                    economyDelta: buildEconomyDeltaPatch(beforeEco, mutated.extracted.economySnapshot),
                };
            }
            const { nextRevision } = await persistExtractedRoleInTx(
                conn,
                role,
                userId,
                mutated.extracted,
                String(role.map_id || 'mengzhong'),
                Number(role.pos_x) || 0,
                Number(role.pos_y) || 0,
                'server',
                '127.0.0.1'
            );
            return {
                saveRevision: nextRevision,
                economySnapshot: mutated.extracted.economySnapshot,
                economyDelta: buildEconomyDeltaPatch(beforeEco, mutated.extracted.economySnapshot),
            };
        })
    );
}

/** Persist authoritative PK points for a player (used on PK decay flush, room leave, or adjustment). */
export async function persistAuthoritativePkPoints(
    userId: number,
    pkPoints: number
): Promise<{
    saveRevision: number;
    pkPoints: number;
    economySnapshot: EconomySave;
    economyDelta: EconomyDeltaPatch;
} | null> {
    const cleanPk = sanitizePkPoints(pkPoints);
    return withUserRoleLock(userId, () =>
        withTransaction(async conn => {
            const [roles] = await conn.query<RowDataPacket[]>(
                `SELECT \`id\`, \`level\`, \`vip\`, \`gold\`, \`yuanbao\`, \`map_id\`, \`pos_x\`, \`pos_y\`,
                        \`save_version\`, \`save_revision\`, \`save_checksum\`, \`save_payload\`, \`last_save_time\`
                 FROM \`game_role\`
                 WHERE \`user_id\` = ? AND \`server_id\` = 1 AND \`delete_time\` IS NULL
                 LIMIT 1 FOR UPDATE`,
                [userId]
            );
            if (!roles.length) return null;
            const role = await hydrateRole(conn, roles[0]);
            const rawSave = String(role.save_payload || '');
            const beforeEco = extractClientSafeEconomy(rawSave);
            if ((beforeEco.pkPoints ?? 0) === cleanPk) {
                return {
                    saveRevision: Number(role.save_revision) || 1,
                    pkPoints: cleanPk,
                    economySnapshot: beforeEco,
                    economyDelta: buildEconomyDeltaPatch(beforeEco, beforeEco),
                };
            }
            const mutated = mutateAuthoritativeRoleSave(rawSave, eco => {
                return eco.setPkPoints(cleanPk);
            });
            const { nextRevision } = await persistExtractedRoleInTx(
                conn,
                role,
                userId,
                mutated.extracted,
                String(role.map_id || 'mengzhong'),
                Number(role.pos_x) || 0,
                Number(role.pos_y) || 0,
                'server',
                '127.0.0.1'
            );
            return {
                saveRevision: nextRevision,
                pkPoints: mutated.result,
                economySnapshot: mutated.extracted.economySnapshot,
                economyDelta: buildEconomyDeltaPatch(beforeEco, mutated.extracted.economySnapshot),
            };
        })
    );
}

export interface SettledPlayerDeathDrop {
    victimSync: {
        saveRevision: number;
        economyDelta: EconomyDeltaPatch;
        normalizedRaw: string;
        lostEquipped: boolean;
    } | null;
    killerSync: {
        saveRevision: number;
        pkPoints: number;
        economyDelta: EconomyDeltaPatch;
        receivedCatalogIds: string[];
    } | null;
    droppedSummaries: FieldDeathDropSummary[];
    groundDrops: Array<{
        instance: EquipmentInstance;
        name: string;
    }>;
}

/**
 * Authoritatively settle a multiplayer field death:
 * 1. Marks victim pendingDefeat = true and extracts any rolled equipment/bag drops.
 * 2. If killed by a player, transfers dropped items directly into the killer's bag and adds +100 PK points when lawful.
 * 3. If killed by a monster (red-name only), returns extracted items for the room to spawn on the ground.
 */
interface PlayerDeathSettlement {
    victimUserId: number;
    victimPkPoints: number;
    killerKind: PkKillerKind;
    killerUserId?: number;
    grantKillerPkPoints: boolean;
    killerUnflushedDecay?: number;
}

export async function settleAuthoritativePlayerDeathDrop(params: PlayerDeathSettlement): Promise<SettledPlayerDeathDrop> {
    const victimId = params.victimUserId;
    const killerId = params.killerKind === 'player' && params.killerUserId !== victimId
        ? params.killerUserId : undefined;
    const userIds = killerId ? [victimId, killerId].sort((a, b) => a - b) : [victimId];
    const settle = () => withTransaction(async conn => {
        const rows = new Map<number, RowDataPacket>();
        for (const id of userIds) {
            const [roles] = await conn.query<RowDataPacket[]>(
                'SELECT * FROM game_role WHERE user_id = ? AND server_id = 1 AND delete_time IS NULL LIMIT 1 FOR UPDATE',
                [id]
            );
            if (roles.length) rows.set(id, roles[0]);
        }
        // Both participants must be locked before the first consistent read of their parts.
        for (const [id, row] of rows) {
            rows.set(id, await hydrateRole(conn, row));
        }
        const result: SettledPlayerDeathDrop = { victimSync: null, killerSync: null, droppedSummaries: [], groundDrops: [] };
        const role = rows.get(victimId);
        if (!role) return result;
        const rawSave = String(role.save_payload || '');
        const beforeEco = extractClientSafeEconomy(rawSave);
        const cleanVictimPk = sanitizePkPoints(params.victimPkPoints);

        const mutated = mutateAuthoritativeRoleSave(rawSave, eco => {
            if (eco.pkPoints !== cleanVictimPk) {
                eco.setPkPoints(cleanVictimPk);
            }
            const snap = eco.snapshot;
            const wornSet = new Set(
                Object.values(snap.equipped).filter((id): id is string => Boolean(id))
            );
            const equippedCandidates: Array<{
                instanceId: string;
                catalogId: string;
                kind?: string;
                stored?: boolean;
            }> = [];
            const bagCandidates: Array<{
                instanceId: string;
                catalogId: string;
                kind?: string;
                stored?: boolean;
            }> = [];
            const nameById = new Map<string, string>();
            for (const inst of snap.instances) {
                const owned = eco.ownedItem(inst.instanceId);
                nameById.set(inst.instanceId, owned?.name || inst.catalogId);
                const candidate = {
                    instanceId: inst.instanceId,
                    catalogId: inst.catalogId,
                    kind: owned?.kind,
                    stored: inst.stored,
                };
                if (wornSet.has(inst.instanceId)) {
                    equippedCandidates.push(candidate);
                } else if (!inst.stored) {
                    bagCandidates.push(candidate);
                }
            }
            const selection = rollDeathDropSelection(
                equippedCandidates,
                bagCandidates,
                cleanVictimPk,
                params.killerKind,
                csprngFloat
            );
            const extracted = eco.extractDeathDrops(selection.equippedIds, selection.bagIds);
            return {
                dropped: extracted.dropped.map(entry => ({
                    instance: entry.instance,
                    source: entry.source,
                    name: nameById.get(entry.instance.instanceId) || entry.instance.catalogId,
                })),
            };
        });

        const { nextRevision } = await persistExtractedRoleInTx(
            conn,
            role,
            params.victimUserId,
            mutated.extracted,
            String(role.map_id || 'mengzhong'),
            Number(role.pos_x) || 0,
            Number(role.pos_y) || 0,
            'server',
            '127.0.0.1'
        );

        const dropped = mutated.result.dropped;
        result.victimSync = {
            saveRevision: nextRevision,
            economyDelta: buildEconomyDeltaPatch(beforeEco, mutated.extracted.economySnapshot),
            normalizedRaw: mutated.extracted.normalizedRaw,
            lostEquipped: dropped.some(item => item.source === 'equipped'),
        };
        const killerRole = killerId ? rows.get(killerId) : undefined;
        if (killerId && killerRole && (dropped.length || params.grantKillerPkPoints)) {
            const rawSave = String(killerRole.save_payload || '');
            const beforeEco = extractClientSafeEconomy(rawSave);

            const mutated = mutateAuthoritativeRoleSave(rawSave, eco => {
                const transferItems = dropped.map(item => item.instance);
                const added = transferItems.length
                    ? eco.receiveTransferredItems(transferItems)
                    : [];
                if (added.length !== transferItems.length) throw new Error('PK transfer incomplete');
                const decayedOffset = sanitizePkPoints(params.killerUnflushedDecay ?? 0);
                const basePk = Math.max(0, eco.pkPoints - decayedOffset);
                const nextPk = params.grantKillerPkPoints
                    ? eco.setPkPoints(basePk + PK_KILL_GAIN)
                    : decayedOffset > 0
                    ? eco.setPkPoints(basePk)
                    : eco.pkPoints;
                return { added, nextPk };
            });

            const { nextRevision } = await persistExtractedRoleInTx(
                conn,
                killerRole,
                killerId,
                mutated.extracted,
                String(killerRole.map_id || 'mengzhong'),
                Number(killerRole.pos_x) || 0,
                Number(killerRole.pos_y) || 0,
                'server',
                '127.0.0.1'
            );

            result.killerSync = {
                saveRevision: nextRevision,
                pkPoints: mutated.result.nextPk,
                economyDelta: buildEconomyDeltaPatch(
                    beforeEco,
                    mutated.extracted.economySnapshot
                ),
                receivedCatalogIds: mutated.result.added.map(i => i.catalogId),
            };
        }
        for (const item of dropped) {
            result.droppedSummaries.push({
                catalogId: item.instance.catalogId, name: item.name, enhancement: item.instance.enhancement,
                source: item.source, grantedToKiller: Boolean(result.killerSync), instance: item.instance,
            });
            if (!result.killerSync) result.groundDrops.push({ instance: item.instance, name: item.name });
        }
        return result;
    });
    return withUserRoleLocks(userIds, async () => {
        const result = await settle();
        if (result.victimSync?.lostEquipped) notifyPresenceProfileChanged(victimId, result.victimSync.normalizedRaw);
        return result;
    });
}

/** Authoritatively grant a ground-dropped equipment item to the player who picked it up. */
export async function claimAuthoritativeGroundDrop(
    userId: number,
    item: EquipmentInstance
): Promise<{
    saveRevision: number;
    economyDelta: EconomyDeltaPatch;
    catalogId: string;
} | null> {
    return withUserRoleLock(userId, () =>
        withTransaction(async conn => {
            const [roles] = await conn.query<RowDataPacket[]>(
                `SELECT \`id\`, \`level\`, \`vip\`, \`gold\`, \`yuanbao\`, \`map_id\`, \`pos_x\`, \`pos_y\`,
                        \`save_version\`, \`save_revision\`, \`save_checksum\`, \`save_payload\`, \`last_save_time\`
                 FROM \`game_role\`
                 WHERE \`user_id\` = ? AND \`server_id\` = 1 AND \`delete_time\` IS NULL
                 LIMIT 1 FOR UPDATE`,
                [userId]
            );
            if (!roles.length) return null;
            const role = await hydrateRole(conn, roles[0]);
            const rawSave = String(role.save_payload || '');
            const beforeEco = extractClientSafeEconomy(rawSave);

            const mutated = mutateAuthoritativeRoleSave(rawSave, eco => {
                const added = eco.receiveTransferredItems([item]);
                return added[0] ?? null;
            });
            if (!mutated.result) return null;

            const { nextRevision } = await persistExtractedRoleInTx(
                conn,
                role,
                userId,
                mutated.extracted,
                String(role.map_id || 'mengzhong'),
                Number(role.pos_x) || 0,
                Number(role.pos_y) || 0,
                'server',
                '127.0.0.1'
            );

            return {
                saveRevision: nextRevision,
                economyDelta: buildEconomyDeltaPatch(beforeEco, mutated.extracted.economySnapshot),
                catalogId: mutated.result.catalogId,
            };
        })
    );
}
