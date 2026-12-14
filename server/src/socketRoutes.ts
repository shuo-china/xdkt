import type {} from '@fastify/websocket';
import { behaviorRisk } from './ws/BehaviorRisk';
import { authenticateSocket, readFrame, RULESET } from './ws/gateway';
import { FastifyInstance } from 'fastify';
import { RowDataPacket } from 'mysql2/promise';
import { getPool } from './db';
import { isLoopbackIp, nowUnix } from './config';
import { versionService } from './services/versionService';
import { commitRolePrefsAndLocation, commitRoleSave, loadAuthoritativeEconomySync, RoleServiceError, setInitialRoleName } from './services/roleService';
import { verifyAuthToken } from './utils/jwt';
import { BIN_OP_FIELD_MOVE_UP, BIN_OP_TOWN_MOVE_UP, decodeClientMoveBinary } from '../../Project/assets/scripts/core/PresenceBinaryCodec';
import { isDeltaV1Compatible } from '../../Project/assets/scripts/core/EconomyStore';
import { wsHub } from './ws/wsHub';
import { townPresence } from './ws/townPresence';
import { fieldPresence } from './ws/fieldPresence';
import { chatService } from './ws/chatService';
import { clientIp, dispatchRoleAction } from './requestContext';

export function registerSocket(app:FastifyInstance){
    app.get('/ws', { websocket: true }, async (socket, req) => {
        const query=await authenticateSocket(socket);
        if(!query){if(socket.readyState===socket.OPEN)socket.close(4001,'AUTH_REQUIRED');return;}
        if(query.rules!==RULESET){
            wsHub.send(socket,{type:'system.force_update',message:'游戏配置已更新，请重新进入。'});
            socket.close(4026,'RULESET');return;
        }
        const token=query.token;
        const clientVersion=query.clientVersion;
        const auth = verifyAuthToken(token);
        if (!auth) {
            wsHub.send(socket, {
                type: 'auth.error',
                code: 'UNAUTHORIZED',
                message: '登录凭证已失效，请重新登录',
            });
            socket.close(4001, 'UNAUTHORIZED');
            return;
        }

        const platform = auth.platform;
        const evaluation = versionService.evaluate(platform, clientVersion);
        if (evaluation.action === 'maintenance') {
            wsHub.send(socket, {
                type: 'system.maintenance',
                title: evaluation.title,
                message: evaluation.message,
            });
            socket.close(4002, 'MAINTENANCE');
            return;
        }
        if (evaluation.action === 'force_update') {
            wsHub.send(socket, {
                type: 'system.force_update',
                title: evaluation.title,
                message: evaluation.message,
                latestVersion: evaluation.latestVersion,
                minVersion: evaluation.minVersion,
            });
            socket.close(4026, 'FORCE_UPDATE');
            return;
        }

        let closedBeforeRegister = false;
        let registered = false;
        socket.on('close', () => {
            closedBeforeRegister = true;
            if (registered) {
                wsHub.unregister(auth.uid, socket);
            }
        });

        let userNickname = '';
        try {
            const [users] = await getPool().query<RowDataPacket[]>(
                `SELECT \`status\`, \`active_session_id\`, \`nickname\`
                 FROM \`game_user\`
                 WHERE \`id\` = ? AND \`delete_time\` IS NULL
                 LIMIT 1`,
                [auth.uid]
            );
            if (closedBeforeRegister || socket.readyState !== socket.OPEN) {
                return;
            }
            if (!users.length || Number(users[0].status) !== 1) {
                wsHub.send(socket, {
                    type: 'session.kicked',
                    code: 'ACCOUNT_BANNED',
                    message: '您的账号已被禁用，无法继续游戏。',
                });
                socket.close(4003, 'ACCOUNT_BANNED');
                return;
            }
            if (String(users[0].active_session_id) !== auth.sid) {
                wsHub.send(socket, {
                    type: 'session.kicked',
                    code: 'SESSION_REPLACED',
                    message: '您的账号已在其他设备或窗口登录，当前连接已下线。',
                });
                socket.close(4001, 'SESSION_REPLACED');
                return;
            }
            userNickname = String(users[0].nickname || '');
        } catch (err) {
            req.log.error(err);
            socket.close(1011, 'SERVER_ERROR');
            return;
        }

        const supportsBinary = true;
        const clientRecord = {
            ws: socket,
            userId: auth.uid,
            nickname: userNickname,
            sessionId: auth.sid,
            platform: auth.platform,
            clientVersion,
            connectedAt: nowUnix(),
            lastSeenAt: nowUnix(),
            notifiedSoftVersion:
                evaluation.action === 'soft_update' ? evaluation.latestVersion : undefined,
            supportsBinary,
        };
        registered = true;
        wsHub.register(clientRecord);
        wsHub.send(socket, {
            type: 'connected',
            serverTime: nowUnix(),
            version: evaluation,
            binary: supportsBinary,
        });
        chatService.sendWorldHistory(auth.uid);

        const ip = clientIp(req);
        const enforceWsRateLimit =
            process.env.NODE_ENV === 'production' || !isLoopbackIp(ip);
        let wsTokens = 90;
        let wsTokenRefillAt = Date.now();
        let lastStateSyncAt = 0;
        let sceneTicket = 0;

        socket.on('pong', () => {
            clientRecord.lastSeenAt = nowUnix();
        });

        socket.on('message', async (rawData, isBinary) => {
            try {
            clientRecord.lastSeenAt = nowUnix();
            if(!wsHub.isCurrent(auth.uid,socket))return;
            const nowMs = Date.now();
            if(auth.exp<=nowUnix()){socket.close(4001,'EXPIRED');return;}
            if (enforceWsRateLimit) {
                const elapsedSec = Math.max(0, (nowMs - wsTokenRefillAt) / 1000);
                if (elapsedSec > 0) {
                    wsTokens = Math.min(90, wsTokens + elapsedSec * 60);
                    wsTokenRefillAt = nowMs;
                }
                if(behaviorRisk.rateLimited(auth.uid,nowMs))return;
                if (wsTokens < 1) {
                    behaviorRisk.observe(auth.uid,'rateLimit',nowMs);
                    wsHub.send(socket, {
                        type: 'error',
                        code: 'RATE_LIMITED',
                        message: '请求过于频繁，请稍后再试',
                    });
                    return;
                }
                wsTokens -= 1;
            }

            let msg:any;
            try{
                if(!isBinary) throw new Error('Binary frame required');
                msg=readFrame(rawData);
                if(msg instanceof Uint8Array){
                    const decoded=decodeClientMoveBinary(msg);
                    if(!decoded)throw new Error('Invalid move');
                    if(decoded.op===BIN_OP_TOWN_MOVE_UP)townPresence.move(auth.uid,decoded);
                    else if(decoded.op===BIN_OP_FIELD_MOVE_UP)fieldPresence.move(auth.uid,decoded);
                    return;
                }
                if(typeof msg?.type!=='string')throw new Error('Malformed command');
            }catch{behaviorRisk.observe(auth.uid,'invalidFrame',nowMs);socket.close(1003,'INVALID_FRAME');return;}

            if (msg?.type === 'ping') {
                if (Number.isSafeInteger(msg.joinId) && msg.joinId > 0 && Number.isSafeInteger(msg.ts)) {
                    fieldPresence.probe(auth.uid, msg.joinId, msg.ts);
                    return;
                }
                wsHub.send(socket, { type: 'pong', ts: msg.ts, serverTime: nowUnix() });
                return;
            }

            if (msg?.type === 'role.set_name') {
                const reqId = String(msg.reqId || '');
                const liveEval = versionService.evaluate(auth.platform, clientVersion);
                if (liveEval.action === 'maintenance') {
                    wsHub.send(socket, {
                        type: 'system.maintenance',
                        title: liveEval.title,
                        message: liveEval.message,
                    });
                    socket.close(4002, 'MAINTENANCE');
                    return;
                }
                if (liveEval.action === 'force_update') {
                    wsHub.send(socket, {
                        type: 'system.force_update',
                        title: liveEval.title,
                        message: liveEval.message,
                        latestVersion: liveEval.latestVersion,
                        minVersion: liveEval.minVersion,
                    });
                    socket.close(4026, 'FORCE_UPDATE');
                    return;
                }
                try {
                    const out = await setInitialRoleName({
                        userId: auth.uid,
                        sessionId: auth.sid,
                        roleName: String(msg.roleName || ''),
                    });
                    wsHub.updateNickname(auth.uid, out.roleName);
                    townPresence.updateNickname(auth.uid, out.roleName);
                    fieldPresence.updateNickname(auth.uid, out.roleName);
                    wsHub.send(socket, {
                        type: 'role.name.ack',
                        reqId,
                        roleName: out.roleName,
                    });
                } catch (error) {
                    if (error instanceof RoleServiceError) {
                        wsHub.send(socket, {
                            type: 'role.name.error',
                            reqId,
                            statusCode: error.statusCode,
                            errorCode: error.errorCode,
                            message: error.message,
                        });
                        if (error.errorCode === 'SESSION_REPLACED') {
                            socket.close(4001, 'SESSION_REPLACED');
                        } else if (error.errorCode === 'ACCOUNT_BANNED') {
                            socket.close(4003, 'ACCOUNT_BANNED');
                        }
                        return;
                    }
                    req.log.error(error);
                    wsHub.send(socket, {
                        type: 'role.name.error',
                        reqId,
                        statusCode: 500,
                        errorCode: 'INTERNAL_ERROR',
                        message: '设置角色名失败，请稍后重试',
                    });
                }
                return;
            }

            if (msg?.type === 'role.action') {
                const reqId = String(msg.reqId || '');
                const liveEval = versionService.evaluate(auth.platform, clientVersion);
                if (liveEval.action === 'maintenance') {
                    wsHub.send(socket, {
                        type: 'system.maintenance',
                        title: liveEval.title,
                        message: liveEval.message,
                    });
                    socket.close(4002, 'MAINTENANCE');
                    return;
                }
                if (liveEval.action === 'force_update') {
                    wsHub.send(socket, {
                        type: 'system.force_update',
                        title: liveEval.title,
                        message: liveEval.message,
                        latestVersion: liveEval.latestVersion,
                        minVersion: liveEval.minVersion,
                    });
                    socket.close(4026, 'FORCE_UPDATE');
                    return;
                }

                try {
                    const actionName = String(msg.action || '').trim();
                    const out=await dispatchRoleAction(auth,clientVersion,ip,reqId.trim()||undefined,actionName,msg.params);
                    const canOmitSnapshot = !out.replayed && (
                        msg.acceptDelta === 2 ||
                        (msg.acceptDelta === true && isDeltaV1Compatible(out.economyDelta)));
                    if (canOmitSnapshot) {
                        const { economySnapshot: _omit, ...deltaOut } = out;
                        wsHub.send(socket, {
                            type: 'role.action.ack',
                            reqId,
                            serverTime: nowUnix(),
                            ...deltaOut,
                        });
                    } else {
                        wsHub.send(socket, {
                            type: 'role.action.ack',
                            reqId,
                            serverTime: nowUnix(),
                            ...out,
                        });
                    }
                } catch (error) {
                    if (error instanceof RoleServiceError) {
                        wsHub.send(socket, {
                            type: 'role.action.error',
                            reqId,
                            statusCode: error.statusCode,
                            errorCode: error.errorCode,
                            message: error.message,
                            ...(error.extra || {}),
                        });
                        if (error.errorCode === 'SESSION_REPLACED') {
                            wsHub.send(socket, {
                                type: 'session.kicked',
                                code: 'SESSION_REPLACED',
                                message: error.message,
                            });
                            socket.close(4001, 'SESSION_REPLACED');
                        } else if (error.errorCode === 'ACCOUNT_BANNED') {
                            wsHub.send(socket, {
                                type: 'session.kicked',
                                code: 'ACCOUNT_BANNED',
                                message: error.message,
                            });
                            socket.close(4003, 'ACCOUNT_BANNED');
                        }
                        return;
                    }
                    req.log.error(error);
                    wsHub.send(socket, {
                        type: 'role.action.error',
                        reqId,
                        statusCode: 500,
                        errorCode: 'INTERNAL_ERROR',
                        message: '角色服务暂时繁忙',
                    });
                }
                return;
            }

            if (msg?.type === 'role.pull') {
                const synced = await loadAuthoritativeEconomySync(auth.uid).catch(() => null);
                if (synced) {
                    wsHub.send(socket, {
                        type: 'role.sync',
                        ...synced,
                    });
                }
                return;
            }

            if (msg?.type === 'save.push') {
                const reqId = String(msg.reqId || '');
                const liveEval = versionService.evaluate(auth.platform, clientVersion);
                if (liveEval.action === 'maintenance') {
                    wsHub.send(socket, {
                        type: 'system.maintenance',
                        title: liveEval.title,
                        message: liveEval.message,
                    });
                    socket.close(4002, 'MAINTENANCE');
                    return;
                }
                if (liveEval.action === 'force_update') {
                    wsHub.send(socket, {
                        type: 'system.force_update',
                        title: liveEval.title,
                        message: liveEval.message,
                        latestVersion: liveEval.latestVersion,
                        minVersion: liveEval.minVersion,
                    });
                    socket.close(4026, 'FORCE_UPDATE');
                    return;
                }

                try {
                    const saved =
                        msg.prefsOnly === true
                            ? await commitRolePrefsAndLocation({
                                  userId: auth.uid,
                                  sessionId: auth.sid,
                                  clientVersion,
                                  combatRecord:
                                      typeof msg.combatRecord === 'string'
                                          ? msg.combatRecord
                                          : undefined,
                                  mapId: msg.mapId,
                                  posX: msg.posX,
                                  posY: msg.posY,
                                  ip,
                              })
                            : await commitRoleSave({
                                  userId: auth.uid,
                                  sessionId: auth.sid,
                                  clientVersion,
                                  baseRevision: Number(msg.baseRevision),
                                  savePayload: String(msg.savePayload || ''),
                                  mapId: msg.mapId,
                                  posX: msg.posX,
                                  posY: msg.posY,
                                  reason: msg.reason,
                                  ip,
                              });
                    wsHub.send(socket, {
                        type: 'save.ack',
                        reqId,
                        serverTime: nowUnix(),
                        ...saved,
                    });
                } catch (error) {
                    if (error instanceof RoleServiceError) {
                        wsHub.send(socket, {
                            type: 'save.error',
                            reqId,
                            statusCode: error.statusCode,
                            errorCode: error.errorCode,
                            message: error.message,
                            ...(error.extra || {}),
                        });
                        if (error.errorCode === 'SESSION_REPLACED') {
                            wsHub.send(socket, {
                                type: 'session.kicked',
                                code: 'SESSION_REPLACED',
                                message: error.message,
                            });
                            socket.close(4001, 'SESSION_REPLACED');
                        } else if (error.errorCode === 'ACCOUNT_BANNED') {
                            wsHub.send(socket, {
                                type: 'session.kicked',
                                code: 'ACCOUNT_BANNED',
                                message: error.message,
                            });
                            socket.close(4003, 'ACCOUNT_BANNED');
                        }
                        return;
                    }
                    req.log.error(error);
                    wsHub.send(socket, {
                        type: 'save.error',
                        reqId,
                        statusCode: 500,
                        errorCode: 'INTERNAL_ERROR',
                        message: '实时存档服务暂时繁忙',
                    });
                }
                return;
            }

            if (msg?.type === 'town.enter') {
                const ticket = ++sceneTicket;
                fieldPresence.leave(auth.uid);
                const result = await townPresence.enter(
                    auth.uid,
                    clientRecord.nickname,
                    msg,
                    () =>
                        ticket === sceneTicket &&
                        socket.readyState === socket.OPEN &&
                        wsHub.isCurrentSocket(auth.uid, socket)
                );
                if (!result.entered) {
                    return;
                }
                if (result.clearedFieldHp) {
                    fieldPresence.clearPlayerHpCache(auth.uid);
                }
                chatService.sendRoomHistory(auth.uid);
                return;
            }

            if (msg?.type === 'town.move') {
                townPresence.move(auth.uid, msg);
                return;
            }

            if (msg?.type === 'town.state') {
                if (nowMs - lastStateSyncAt < 500) return;
                lastStateSyncAt = nowMs;
                await townPresence.updateState(auth.uid, msg);
                return;
            }

            if (msg?.type === 'town.leave') {
                townPresence.leave(auth.uid);
                return;
            }

            if (msg?.type === 'field.enter') {
                const ticket = ++sceneTicket;
                townPresence.leave(auth.uid);
                const entered = await fieldPresence.enter(
                    auth.uid,
                    clientRecord.nickname,
                    msg,
                    () =>
                        ticket === sceneTicket &&
                        socket.readyState === socket.OPEN &&
                        wsHub.isCurrentSocket(auth.uid, socket)
                ).catch(error => {
                    req.log.error(error, 'Field admission failed');
                    if (ticket === sceneTicket && wsHub.isCurrentSocket(auth.uid, socket)) {
                        wsHub.send(socket, msg.joinId ? { type: 'field.unavailable', joinId: msg.joinId }
                            : { type: 'error', code: 'INTERNAL_ERROR' });
                    }
                    return false;
                });
                if (!entered) {
                    return;
                }
                chatService.sendRoomHistory(auth.uid);
                return;
            }

            if (msg?.type === 'field.focus') {
                fieldPresence.focus(auth.uid, msg.targetId);
                return;
            }

            if (msg?.type === 'field.move') {
                fieldPresence.move(auth.uid, msg);
                return;
            }

            if (msg?.type === 'field.state') {
                if (nowMs - lastStateSyncAt < 500) return;
                lastStateSyncAt = nowMs;
                await fieldPresence.updateState(auth.uid, msg);
                return;
            }

            if (msg?.type === 'field.pk_mode') {
                fieldPresence.updatePkMode(auth.uid, msg.pkMode);
                return;
            }

            if (msg?.type === 'field.attack_start') {
                fieldPresence.attackStart(auth.uid, msg);
                return;
            }

            if (msg?.type === 'field.attack') {
                fieldPresence.attack(auth.uid, msg);
                return;
            }

            if (msg?.type === 'field.drop.pickup') {
                fieldPresence.pickupGroundDrop(auth.uid, msg.dropId);
                return;
            }

            if (msg?.type === 'field.leave') {
                ++sceneTicket;
                fieldPresence.leave(auth.uid);
                return;
            }

            if (msg?.type === 'field.minimap_sync') {
                fieldPresence.syncMinimapMonsters(auth.uid);
                return;
            }

            if (msg?.type === 'chat.send') {
                chatService.send(auth.uid, clientRecord.nickname, msg);
                return;
            }

            if (msg?.type === 'presence.map') {
                wsHub.send(socket, { type: 'presence.ack', mapId: msg.mapId });
            }
            } catch (err) {
                req.log.error(err, 'Unhandled WebSocket message error');
                wsHub.send(socket, {
                    type: 'error',
                    code: 'INTERNAL_ERROR',
                    message: '服务器处理消息异常，请稍后重试',
                });
            }
        });
    });
}
