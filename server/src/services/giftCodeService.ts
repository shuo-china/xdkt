import { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { nowUnix } from '../config';

export interface GiftCodeReward {
    code: string;
    gold: number;
    yuanbao: number;
}

export class GiftCodeError extends Error {
    constructor(readonly statusCode: number, readonly errorCode: string, message: string) {
        super(message);
    }
}

/**
 * Atomically validate and redeem a gift code inside an open role MySQL transaction.
 */
export async function redeemGiftCodeInTx(
    conn: PoolConnection,
    userId: number,
    roleId: number,
    rawInput: string,
    alreadyRedeemedInSave: readonly string[] = []
): Promise<GiftCodeReward> {
    const code = typeof rawInput === 'string' ? rawInput.trim().toLowerCase() : '';
    if (!code) {
        throw new GiftCodeError(400, 'EMPTY_GIFT_CODE', '请输入礼包码');
    }
    if (!/^[a-z0-9_-]{1,64}$/.test(code)) {
        throw new GiftCodeError(400, 'INVALID_GIFT_CODE', '礼包码无效');
    }

    const [codes] = await conn.query<RowDataPacket[]>(
        `SELECT \`id\`, \`code\`, \`gold\`, \`yuanbao\`, \`max_uses\`, \`used_count\`, \`expire_time\`, \`status\`
         FROM \`game_gift_code\`
         WHERE \`code\` = ?
         LIMIT 1 FOR UPDATE`,
        [code]
    );
    if (!codes.length || Number(codes[0].status) !== 1) {
        throw new GiftCodeError(400, 'INVALID_GIFT_CODE', '礼包码无效');
    }
    const row = codes[0];
    const now = nowUnix();
    const expireTime = Number(row.expire_time) || 0;
    if (expireTime > 0 && now >= expireTime) {
        throw new GiftCodeError(400, 'GIFT_CODE_EXPIRED', '该礼包码已过期');
    }

    if (alreadyRedeemedInSave.includes(code)) {
        throw new GiftCodeError(400, 'GIFT_CODE_ALREADY_REDEEMED', '该礼包码已兑换');
    }
    const [existing] = await conn.query<RowDataPacket[]>(
        `SELECT \`id\` FROM \`game_gift_redemption\`
         WHERE \`user_id\` = ? AND \`code\` = ?
         LIMIT 1 FOR UPDATE`,
        [userId, code]
    );
    if (existing.length > 0) {
        throw new GiftCodeError(400, 'GIFT_CODE_ALREADY_REDEEMED', '该礼包码已兑换');
    }

    const maxUses = Number(row.max_uses) || 0;
    const usedCount = Number(row.used_count) || 0;
    if (maxUses > 0 && usedCount >= maxUses) {
        throw new GiftCodeError(400, 'GIFT_CODE_DEPLETED', '该礼包码已被领完');
    }

    const gold = Math.max(0, Number(row.gold) || 0);
    const yuanbao = Math.max(0, Number(row.yuanbao) || 0);

    await conn.execute<ResultSetHeader>(
        `INSERT INTO \`game_gift_redemption\`
         (\`user_id\`, \`role_id\`, \`code\`, \`gold\`, \`yuanbao\`, \`create_time\`, \`update_time\`)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [userId, roleId, code, gold, yuanbao, now, now]
    );

    await conn.execute(
        `UPDATE \`game_gift_code\`
         SET \`used_count\` = \`used_count\` + 1, \`update_time\` = ?
         WHERE \`id\` = ?`,
        [now, Number(row.id)]
    );

    return { code, gold, yuanbao };
}
