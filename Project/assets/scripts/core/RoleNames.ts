export const ROLE_NAME_MIN_WIDTH = 4;
export const ROLE_NAME_MAX_WIDTH = 12;

const ROLE_NAME_ALLOWED_CHARS = /^[\u4e00-\u9fffa-zA-Z0-9]+$/;
const ROLE_NAME_CJK_CHAR = /[\u4e00-\u9fff]/;
const RESERVED_ROLE_NAME_PATTERN = /(系统管理员|官方客服|系统公告|游戏管理员|^gm$|^admin$)/i;

/** Measure double-width length: 1 Chinese character = 2, 1 ASCII letter/digit = 1. */
export function measureRoleNameWidth(name: string): number {
    let width = 0;
    for (const ch of name) {
        width += ROLE_NAME_CJK_CHAR.test(ch) ? 2 : 1;
    }
    return width;
}

export type RoleNameValidationErrorCode =
    | 'EMPTY'
    | 'INVALID_CHARS'
    | 'TOO_SHORT'
    | 'TOO_LONG'
    | 'RESERVED';

export type RoleNameValidationResult =
    | { ok: true; name: string; width: number }
    | { ok: false; code: RoleNameValidationErrorCode; message: string };

export function validateRoleName(raw: unknown): RoleNameValidationResult {
    const clean = typeof raw === 'string' ? raw.trim() : '';
    if (!clean) {
        return { ok: false, code: 'EMPTY', message: '请输入角色名' };
    }
    if (!ROLE_NAME_ALLOWED_CHARS.test(clean)) {
        return { ok: false, code: 'INVALID_CHARS', message: '角色名仅支持中文、英文字母和数字' };
    }
    const width = measureRoleNameWidth(clean);
    if (width < ROLE_NAME_MIN_WIDTH) {
        return { ok: false, code: 'TOO_SHORT', message: '角色名过短，请输入 2–6 个汉字或 4–12 个字母数字' };
    }
    if (width > ROLE_NAME_MAX_WIDTH) {
        return { ok: false, code: 'TOO_LONG', message: '角色名过长，最多 6 个汉字或 12 个字母数字' };
    }
    if (RESERVED_ROLE_NAME_PATTERN.test(clean)) {
        return { ok: false, code: 'RESERVED', message: '该角色名包含保留字，请重新输入' };
    }
    return { ok: true, name: clean, width };
}
