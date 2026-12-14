import fs from 'node:fs';
import path from 'node:path';

function findServerRoot(): string {
    const candidates = [
        path.resolve(__dirname, '../..'), // tsx: server/src/utils -> server
        path.resolve(__dirname, '../../../..'), // node dist: server/dist/server/src/utils -> server
        process.cwd(),
    ];
    for (const dir of candidates) {
        if (
            fs.existsSync(path.join(dir, 'package.json')) &&
            fs.existsSync(path.join(dir, 'sql', '001_init_game_tables.sql'))
        ) {
            return dir;
        }
    }
    return candidates[0];
}

export const SERVER_ROOT = findServerRoot();

export function resolveServerPath(...segments: string[]): string {
    return path.join(SERVER_ROOT, ...segments);
}

function findGameDataRoot(): string {
    const override = (process.env.GAME_DATA_ROOT || '').trim();
    if (override) {
        return path.resolve(override);
    }
    const candidates = [
        path.resolve(SERVER_ROOT, '../Project/assets/resources/data'),
        path.resolve(SERVER_ROOT, 'Project/assets/resources/data'),
    ];
    for (const dir of candidates) {
        if (fs.existsSync(path.join(dir, 'economy-config.json'))) {
            return dir;
        }
    }
    return candidates[0];
}

export const GAME_DATA_ROOT = findGameDataRoot();
