export function parseSemver(version: string | undefined | null): [number, number, number] | null {
    if (!version || typeof version !== 'string') return null;
    const trimmed = version.trim().replace(/^v/i, '').split(/[-+]/)[0];
    if (!/^\d+(?:\.\d+){0,2}$/.test(trimmed)) return null;
    const parts = trimmed.split('.').map(n => Number(n));
    if (parts.some(n => !Number.isSafeInteger(n) || n < 0)) return null;
    return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

/**
 * Compare two semantic version strings (e.g. "1.0.0" vs "1.0.2").
 * Returns -1 if a < b, 0 if a == b, 1 if a > b, or null if either is malformed.
 */
export function compareSemver(a: string | undefined | null, b: string | undefined | null): -1 | 0 | 1 | null {
    const pa = parseSemver(a);
    const pb = parseSemver(b);
    if (!pa || !pb) return null;
    for (let i = 0; i < 3; i++) {
        if (pa[i] < pb[i]) return -1;
        if (pa[i] > pb[i]) return 1;
    }
    return 0;
}
