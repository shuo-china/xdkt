import { PlayerSaveError, SaveStorage } from '../core/PlayerSaveStorage';


export class OnlineStartupBlockError extends PlayerSaveError {
    constructor(
        readonly kind: 'force_update' | 'maintenance' | 'auth' | 'network',
        readonly heading: string,
        message: string
    ) {
        super(message);
    }
}

export interface OnlineSessionOptions {
    browser: SaveStorage;
    validate: (raw: string) => void;
    onFatalHalt?: (halted: boolean) => void;
}

export const TOKEN_PREFIX = 'xdkt.online.jwt.v1.';
