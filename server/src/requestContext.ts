import { FastifyRequest } from 'fastify';
import { extractClientIp } from './config';
import { executeAuthoritativeRoleAction } from './services/roleService';
import { fieldPresence } from './ws/fieldPresence';

export function clientIp(req: FastifyRequest): string {
    return extractClientIp(req.ip, req.headers);
}

export function bearerToken(req: FastifyRequest): string | null {
    const header = req.headers.authorization;
    if (typeof header === 'string' && header.startsWith('Bearer ')) {
        return header.slice(7).trim();
    }
    return null;
}

export async function dispatchRoleAction(auth:{uid:number;sid:string},clientVersion:string,ip:string,reqId:string|undefined,actionName:string,params:unknown){
    const out = await executeAuthoritativeRoleAction({
        userId: auth.uid,
        sessionId: auth.sid,
        clientVersion,
        ip,
        reqId,
        action: actionName,
        params: params && typeof params === 'object' ? params as Record<string,unknown> : {},
        assertCanReturnToTown: () => fieldPresence.assertCanReturnToTown(auth.uid),
        ...(actionName === 'use_random_scroll'
            ? {
                  pickRandomScrollPoint: () =>
                      fieldPresence.pickRandomScrollDestination(auth.uid),
                  applyRandomScrollTeleport: destination =>
                      fieldPresence.applyRandomScrollTeleport(auth.uid, destination),
              }
            : {}),
        ...(actionName === 'revive'
            ? {
                  assertCanFieldRevive: () => fieldPresence.assertPlayerDead(auth.uid),
                  verifyAndApplyFieldRevive: fallback =>
                      fieldPresence.verifyAndApplyPaidRevive(auth.uid, fallback),
              }
            : {}),
    });
    if (!out.replayed && actionName === 'finish_town_recovery') {
        fieldPresence.clearPlayerHpCache(auth.uid);
    }
    return out;
}
