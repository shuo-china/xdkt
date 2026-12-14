import { withUserRoleLock } from './roleLock';
import { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { validateRoleName } from '../../../Project/assets/scripts/core/RoleNames';
import { withTransaction } from '../db';
import { nowUnix } from '../config';
import { RoleServiceError } from './roleState';

export function requireValidRoleName(rawName: string): string {
    const validated = validateRoleName(rawName);
    if (validated.ok === false) {
        throw new RoleServiceError(
            400,
            validated.code === 'RESERVED' ? 'RESERVED_ROLE_NAME' : 'INVALID_ROLE_NAME',
            validated.message
        );
    }
    return validated.name;
}

export async function writeRoleNameInTx(conn: PoolConnection, userId: number, roleId: number, cleanName: string, now: number): Promise<void> {
    const [dup] = await conn.query<RowDataPacket[]>(
        `SELECT \`id\` FROM \`game_role\`
         WHERE \`server_id\` = 1 AND \`delete_time\` IS NULL AND \`role_name_key\` = ? AND \`id\` <> ?
         LIMIT 1`,
        [cleanName, roleId]
    );
    if (dup.length > 0) {
        throw new RoleServiceError(409, 'DUPLICATE_ROLE_NAME', '该角色名已被占用，请重新输入');
    }

    try {
        await conn.execute(
            `UPDATE \`game_role\`
             SET \`role_name\` = ?, \`name_set\` = 1, \`role_name_key\` = ?, \`update_time\` = ?
             WHERE \`id\` = ?`,
            [cleanName, cleanName, now, roleId]
        );
    } catch (err: any) {
        if (err?.code === 'ER_DUP_ENTRY') {
            throw new RoleServiceError(409, 'DUPLICATE_ROLE_NAME', '该角色名已被占用，请重新输入');
        }
        throw err;
    }

    await conn.execute(
        `UPDATE \`game_user\` SET \`nickname\` = ?, \`update_time\` = ? WHERE \`id\` = ?`,
        [cleanName, now, userId]
    );

}

export async function setInitialRoleName(params: {
    userId: number;
    sessionId: string;
    roleName: string;
}): Promise<{ roleName: string }> {
    const cleanName = requireValidRoleName(params.roleName);
    const now = nowUnix();

    return withUserRoleLock(params.userId, () =>
        withTransaction(async conn => {
            const [users] = await conn.query<RowDataPacket[]>(
                `SELECT \`id\`, \`status\`, \`active_session_id\`
                 FROM \`game_user\`
                 WHERE \`id\` = ? AND \`delete_time\` IS NULL
                 LIMIT 1 FOR UPDATE`,
                [params.userId]
            );
            if (!users.length) {
                throw new RoleServiceError(401, 'USER_NOT_FOUND', '账号不存在');
            }
            if (Number(users[0].status) !== 1) {
                throw new RoleServiceError(403, 'ACCOUNT_BANNED', '您的账号已被禁用');
            }
            if (String(users[0].active_session_id) !== params.sessionId) {
                throw new RoleServiceError(409, 'SESSION_REPLACED', '您的账号已在其他设备登录');
            }

            const [roles] = await conn.query<RowDataPacket[]>(
                `SELECT \`id\`, \`role_name\`, \`name_set\`
                 FROM \`game_role\`
                 WHERE \`user_id\` = ? AND \`server_id\` = 1 AND \`delete_time\` IS NULL
                 LIMIT 1 FOR UPDATE`,
                [params.userId]
            );
            if (!roles.length) {
                throw new RoleServiceError(404, 'ROLE_NOT_FOUND', '未找到角色记录');
            }
            const role = roles[0];
            if (Number(role.name_set) === 1) {
                throw new RoleServiceError(409, 'ROLE_ALREADY_NAMED', '角色已完成取名，不可重复修改');
            }

            await writeRoleNameInTx(conn, params.userId, Number(role.id), cleanName, now);

            return { roleName: cleanName };
        })
    );
}
