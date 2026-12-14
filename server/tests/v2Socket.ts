import WebSocket from 'ws';
import {decodeServerFrames,encodeV2,PROTOCOL,RULESET} from '../../Project/assets/scripts/core/ProtocolV2';
import {RoomStream,decodeTownMovesBinary,decodeFieldTickBinary,BIN_OP_TOWN_MOVES} from '../../Project/assets/scripts/core/PresenceBinaryCodec';
/** Translate historical JSON test fixtures at the test boundary, including the handshake. */
export function fixtureSocket(address:string) {
    const u=new URL(address),q=u.searchParams;
    const hello={type:'auth',token:q.get('token'),platform:q.get('platform'),clientVersion:q.get('clientVersion'),rules:RULESET,protocol:PROTOCOL};
    const socket=new WebSocket(u.origin+u.pathname);
    const send=socket.send.bind(socket);
    socket.once('open',()=>send(encodeV2(hello)));
    socket.send=((value:string|Uint8Array)=>send(encodeV2(typeof value==='string'?JSON.parse(value):value))) as typeof socket.send;
    const emit=socket.emit.bind(socket);
    const stream=new RoomStream();
    socket.emit=((event:string,...args:any[])=>{
        if(event!=='message')return emit(event,...args);
        for(const {message} of decodeServerFrames(args[0])) {
        if(!(message instanceof Uint8Array)) stream.observe(message as any);
        const packet=message instanceof Uint8Array?(message[0]===BIN_OP_TOWN_MOVES?
            {type:'town.players.move',mapId:'mengzhong',mv:decodeTownMovesBinary(message,stream.ids,stream.history)}:
            {type:'field.tick',...stream.decode(message)}):message;
        const data=packet as any;
        for(const [monsterId,targetUserId,x,y,facing] of data.ma??[])emit('message',Buffer.from(JSON.stringify({
            type:'field.monster.attack',monsterId,targetUserId,x,y,facing
        })),false);
        if(data.ht?.length)emit('message',Buffer.from(JSON.stringify({type:'field.combat.hit',hits:data.ht.map((t:number[])=>({
            attackerKind:t[0]?'player':'monster',attackerId:t[1],targetKind:t[2]?'player':'monster',targetId:t[3],
            amount:t[4],critical:!!t[5],targetHp:t[6],targetMaxHp:t[7],ability:t[8],ownerUserId:t[9]<0?undefined:t[9],ownerName:t[10],swingId:t[11]
        }))})),false);
        // Decode binary monster deltas to the observer event expected by ownership fixtures.
        if(data.ms?.length)emit('message',Buffer.from(JSON.stringify({
            type:'field.monsters.sync',
            monsters:data.ms.map(([id,x,y,facing,state,hp,ownerUserId,ownerName]:any[])=>({id,x,y,facing,state,hp,ownerUserId,ownerName}))
        })),false);
        emit('message',Buffer.from(JSON.stringify(packet)),false);
        }
        return true;
    }) as typeof socket.emit;
    return socket;
}
