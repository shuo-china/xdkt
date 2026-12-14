import { withUserRoleLock } from './roleLock';
import { RowDataPacket } from 'mysql2/promise';
import { buildEconomyDeltaPatch, EconomyDeltaPatch, EconomySave, RewardReceipt } from '../../../Project/assets/scripts/core/EconomyStore';
import type { Point } from '../../../Project/assets/scripts/core/Battle';
import { hydrateRole } from './roleSaveParts';
import { withTransaction } from '../db';
import { computeAuthoritativeCombatProfile, extractClientSafeEconomy, mutateAuthoritativeRoleSave } from './roleValidator';
import { persistExtractedRoleInTx, notifyPresenceProfileChanged } from './roleState';

export interface MonsterKill {
    userId: number;
    mapId: string;
    kind: string;
    spawnId: string;
    killId: string;
    isMultiplayer: boolean;
    deathPosition?: Point;
    killedAt: number;
    respawnAt: number;
}

export async function settleAuthoritativeMonsterKill(params: MonsterKill, isPending: () => boolean): Promise<{
    reward: RewardReceipt | null;
    saveRevision: number;
    level: number;
    vip: number;
    gold: number;
    yuanbao: number;
    economySnapshot: EconomySave;
    economyDelta: EconomyDeltaPatch;
    leveledUp: boolean;
    normalizedRaw: string;
} | null> {
    return withUserRoleLock(params.userId, async () => {
        const out = await withTransaction(async conn => {
            const [roles] = await conn.query<RowDataPacket[]>(
                `SELECT \`id\`, \`level\`, \`vip\`, \`gold\`, \`yuanbao\`, \`map_id\`, \`pos_x\`, \`pos_y\`,
                        \`save_version\`, \`save_revision\`, \`save_checksum\`, \`save_payload\`, \`last_save_time\`
                 FROM \`game_role\`
                 WHERE \`user_id\` = ? AND \`server_id\` = 1 AND \`delete_time\` IS NULL
                 LIMIT 1 FOR UPDATE`,
                [params.userId]
            );
            if (!roles.length) return null;
            const role = await hydrateRole(conn, roles[0]);
            const prevLevel = Number(role.level) || 1;
            const rawSave = String(role.save_payload || '');
            const beforeEco = extractClientSafeEconomy(rawSave);
            const [receipts] = await conn.query<RowDataPacket[]>(
                'SELECT reward FROM game_monster_reward_receipt WHERE kill_id = ?',
                [params.killId]
            );
            // Cleanup removes the replay file before deleting this receipt. Read in the
            // opposite order so a concurrent cleanup cannot make a paid kill look new.
            if (!isPending()) return null;
            if (receipts.length) {
                const { extracted } = mutateAuthoritativeRoleSave(rawSave, () => undefined);
                return {
                    reward: JSON.parse(receipts[0].reward) as RewardReceipt,
                    saveRevision: Number(role.save_revision),
                    extracted,
                    economyDelta: buildEconomyDeltaPatch(beforeEco, beforeEco),
                    leveledUp: false,
                };
            }
            const profile = computeAuthoritativeCombatProfile(rawSave);
            const equipDropBonus = profile.equipmentDropBonusBps;

            const mutated = mutateAuthoritativeRoleSave(rawSave, eco => {
                if (params.isMultiplayer) {
                    return eco.claimMultiplayerKill(
                        params.mapId,
                        params.kind,
                        params.spawnId,
                        params.killId,
                        equipDropBonus,
                        params.deathPosition
                    );
                }
                const generation = eco.spawnState(params.spawnId).generation;
                return eco.claimKill(
                    params.spawnId,
                    generation,
                    params.mapId,
                    params.kind,
                    equipDropBonus,
                    params.deathPosition,
                    params.killedAt
                );
            });

            if (!mutated.result) throw new Error('Missing reward plan for ' + params.spawnId);
            await conn.execute(
                'INSERT INTO game_monster_reward_receipt (kill_id, reward) VALUES (?, ?)',
                [params.killId, JSON.stringify(mutated.result)]
            );

            const { nextRevision } = await persistExtractedRoleInTx(
                conn,
                role,
                params.userId,
                mutated.extracted,
                String(role.map_id || params.mapId),
                Number(role.pos_x) || 0,
                Number(role.pos_y) || 0,
                'server',
                '127.0.0.1'
            );

            return {
                reward: mutated.result,
                saveRevision: nextRevision,
                extracted: mutated.extracted,
                economyDelta: buildEconomyDeltaPatch(beforeEco, mutated.extracted.economySnapshot),
                leveledUp: mutated.extracted.level > prevLevel,
            };
        });

        if (!out) return null;
        if (out.leveledUp) {
            notifyPresenceProfileChanged(params.userId, out.extracted.normalizedRaw);
        }
        return {
            reward: out.reward,
            saveRevision: out.saveRevision,
            level: out.extracted.level,
            vip: out.extracted.vip,
            gold: out.extracted.gold,
            yuanbao: out.extracted.yuanbao,
            economySnapshot: out.extracted.economySnapshot,
            economyDelta: out.economyDelta,
            leveledUp: out.leveledUp,
            normalizedRaw: out.extracted.normalizedRaw,
        };
    });
}

/** Persist pendingDefeat = true on the server the instant a player dies in any field room. */
