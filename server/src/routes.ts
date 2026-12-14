import { FastifyInstance } from 'fastify';
import { registerPositionHook, registerPresenceProfileHook, registerNicknameHook } from './services/roleService';
import { flushPosition } from './services/positionWriter';
import { wsHub } from './ws/wsHub';
import { townPresence, TOWN_MAP_ID } from './ws/townPresence';
import { fieldPresence } from './ws/fieldPresence';
import { chatService } from './ws/chatService';
import { registerHTTP } from './httpRoutes';
import { registerSocket } from './socketRoutes';

let lifecycleHooksBound = false;
function bindLifecycleHooks(): void {
    if (lifecycleHooksBound) return;
    lifecycleHooksBound = true;
    wsHub.onDisconnect(userId => {
        townPresence.leave(userId);
        fieldPresence.leave(userId);
        chatService.forget(userId);
        void flushPosition(userId);
    });
    registerPresenceProfileHook((userId, profile) => {
        townPresence.refreshAuthoritativeProfile(userId, profile);
        fieldPresence.refreshAuthoritativeProfile(userId, profile);
    });
    registerNicknameHook((userId, nickname) => {
        wsHub.updateNickname(userId, nickname);
        townPresence.updateNickname(userId, nickname);
        fieldPresence.updateNickname(userId, nickname);
    });
    registerPositionHook((userId, mapId) =>
        mapId === TOWN_MAP_ID
            ? townPresence.getAuthoritativePosition(userId)
            : fieldPresence.getAuthoritativePosition(userId, mapId)
    );
}

export async function registerRoutes(app:FastifyInstance){
    bindLifecycleHooks();
    registerHTTP(app);
    registerSocket(app);
}
