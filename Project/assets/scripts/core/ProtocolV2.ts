import {BIN_OP_FIELD_TICK,BIN_OP_TOWN_MOVES,decodeUtf8,encodeUtf8} from './PresenceBinaryCodec';

export const PROTOCOL=2;
export const RELEASE='2.0.1';
export const MAGIC=0xd2;
export const RULESET='830f072fd490726f';
const names=('type userId mapId x y hp maxHp facing moving state seq monsterId kind ownerUserId ownerName level '+
    'nickname weaponId outfitId attack ability amount critical targetKind targetId attackerKind attackerId targetHp targetMaxHp '+
    'swingId castSpeedBps direction origin hits pkMode pkPoints nameColor dead respawnRemainingMs spawnId paralysisRemainingMs '+
    'field.combat.hit field.player.hp field.monster.death field.monster.respawn field.monster.attack field.player.attack '+
    'field.player.attack_start field.player.move field.player.update town.player.move town.player.update town.snapshot field.snapshot '+
    'field.minimap.players players monsters self reqId role.delta reward economyDelta saveRevision revision baseRevision gold yuanbao '+
    'experienceMilli experienceBase experienceCurve nextId lastClock randomScrolls eventId items experience boss respawnMs killId killerUserId '+
    'deathPosition id monster player idle run attack die normal cisha gongsha liehuo kaitian zhuri swingAgeMs '+
    'chat.message channel message text ts roomId chat.batch chat.history messages field.attack_start field.attack '+
    // Retain the two retired life-check dictionary entries to keep subsequent wire IDs stable.
    'field.monsters.check mode deadIds field.enter town.enter field.leave town.leave field.player.join field.player.leave '+
    'field.player.self field.players.hp field.monsters.reconcile field.monster.spawn field.loot.fx town.player.join town.player.leave '+
    'save.push save.ack role.action role.action.ack params result action savedAt autoRecycled appendInstances instanceId catalogId '+
    'enhancement locked invested credit protected dropAffixesV5 stored storedOrder position flags field.summary mini.update mini.remove '+
    'posX posY cseq adjusted field.move town.move field.monsters.sync movingTo tick data reason '+
    'town.position field.position updates remove full field.peer.in town.peer.in slot u nc f mhp m d pk '+
    'mengzhong squareForest centipedeCave lostDesert womaTemple womaForestTemple scorchingCanyon demonDragonWasteland '+
    'field.player.death killerKind killerId killerName killerIsBoss droppedItems field.player.revive weapon appearance field.focus '+
    'field.ready field.pong field.unavailable joinId farCount').split(' ');
const codes=new Map(names.map((k,i)=>[k,i]));
const enum Kind { Nil,False,True,Int,Double,String,Dict,Object,Array,Bytes,Coord,Summary,Correction,Radar,Row,Small=16 }
// Exact, flat rows used by room snapshots and visibility events. Within
// one message only, a row can inherit matching fields from the preceding
// row of the same shape. A new connection needs no external dictionary.
type Row = Record<string,unknown>;
const commonPlayer = {
    userId:0,slot:0,nickname:'',level:1,x:0,y:0,facing:1,moving:false,
    outfitId:'',weaponId:'',pkPoints:0,nameColor:'white',
};
const rowDefaults:readonly Row[]=[
    commonPlayer,
    {...commonPlayer,paralysisRemainingMs:0,hp:0,maxHp:0,dead:false,pkMode:'peace'},
    {id:0,spawnId:'',paralysisRemainingMs:0,kind:'',x:0,y:0,facing:1,state:'idle',
        hp:0,maxHp:0,respawnRemainingMs:0,ownerUserId:0,ownerName:''},
    {type:'field.player.update',mapId:'',userId:0,hp:0,maxHp:0,dead:false,
        pkMode:'peace',pkPoints:0,nameColor:'white'},
];
const rowKeys=rowDefaults.map(row=>Object.keys(row));
function rowType(record:Row) {
    if(record.slot!==undefined && record.nickname!==undefined)return record.pkMode===undefined?0:1;
    if(record.spawnId!==undefined && record.kind!==undefined)return 2;
    return record.type==='field.player.update'?3:-1;
}
class Writer {
    private rows?:Row[];
    private row(index:number,v:Row,keys:string[],depth:number){
        const names=rowKeys[index];
        if(names.length!==keys.length)return false;
        const base=this.rows?.[index]??rowDefaults[index];
        let mask=0;
        for(let i=0;i<names.length;i++){
            const key=names[i];
            if(v[key]===undefined||!Object.prototype.hasOwnProperty.call(v,key))return false;
            if(v[key]!==base[key])mask|=1<<i;
        }
        this.byte(Kind.Row);this.byte(index);this.uint(mask);
        for(let i=0;i<names.length;i++)if(mask&(1<<i))this.value(v[names[i]],depth+1);
        (this.rows??=[])[index]=v;
        return true;
    }
    bytes=new Uint8Array(128);
    at=0;
    room(n:number) {
        if(this.at+n>this.bytes.length){
            const buf=new Uint8Array(Math.max(this.bytes.length*2,this.at+n));
            buf.set(this.bytes);this.bytes=buf;
        }
    }
    byte(n:number){this.room(1);this.bytes[this.at++]=n;}
    uint(n:number) {
        while(n>=128){ this.byte((n%128)|128);n=Math.floor(n/128); }
        this.byte(n);
    }
    signed(n:number){this.uint(n<0?-2*n-1:2*n);}
    raw(data:Uint8Array){this.uint(data.length);this.room(data.length);this.bytes.set(data,this.at);this.at+=data.length;}
    string(s:string){const i=codes.get(s);if(i!==undefined){this.byte(Kind.Dict);this.uint(i);}else{this.byte(Kind.String);this.raw(encodeUtf8(s));}}
    int16(n:number){this.byte(n&255);this.byte((n>>8)&255);}
    // Only use an exact shape. Unknown fields fall through to the tagged object codec.
    compact(record:Record<string,unknown>){
        const {type,mapId}=record;
        if(typeof mapId!=='string')return false;
        if(type==='mini.update'){
            const {full,updates,remove}=record;
            if(typeof full!=='boolean'||Object.keys(record).length!==5||
                !Array.isArray(updates)||updates.length%3||updates.length>3*8192||
                !Array.isArray(remove)||remove.length>8192)return false;
            // Preserve row order and quantized coordinates exactly. Consecutive
            // IDs use signed offsets; no per-recipient dictionary is required.
            for(let i=0;i<updates.length;i++){
                const n=updates[i];
                if(!Number.isInteger(n)||(i%3 ? Math.abs(n)>32767 : n<=0||n>0xffffffff))return false;
            }
            for(const id of remove)if(!Number.isInteger(id)||id<=0||id>0xffffffff)return false;
            this.byte(Kind.Radar);this.string(mapId);
            this.uint(updates.length/3*2+Number(full));this.uint(remove.length);
            let last=0;
            for(let i=0;i<updates.length;i+=3){
                this.signed(updates[i]-last);last=updates[i];
                this.signed(updates[i+1]);this.signed(updates[i+2]);
            }
            for(const id of remove){this.signed(id-last);last=id;}
            return true;
        }
        if(type==='field.summary'){
            const list=record.data;
            if(!Array.isArray(list)||list.length>10240||list.length%5||Object.keys(record).length!==3)return false;
            let last=0;
            for(let i=0;i<list.length;i+=5){
                const id=list[i],x=list[i+1],y=list[i+2],hp=list[i+3],face=list[i+4];
                if(!Number.isInteger(id)||id<=last||id>0xffffffff||!Number.isInteger(x)||!Number.isInteger(y)||
                    x< -32768||x>32767||y< -32768||y>32767||!Number.isInteger(hp)||hp<0||hp>0xffffffff||(face!==0&&face!==1))return false;
                last=id;
            }
            this.byte(Kind.Summary);this.string(mapId);this.uint(list.length/5);
            let hp=-1;last=0;
            for(let i=0;i<list.length;i+=5){
                const changed=hp!==list[i+3];
                this.uint((list[i]-last)*4+list[i+4]*2+Number(changed));
                last=list[i];this.int16(list[i+1]);this.int16(list[i+2]);
                if(changed){hp=list[i+3];this.uint(hp);}
            }
            return true;
        }
        if(type==='field.position'||type==='town.position'){
            const {x,y,seq,cseq}=record;
            if(typeof x!=='number'||typeof y!=='number'||typeof seq!=='number'||typeof cseq!=='number'||
               !Number.isSafeInteger(seq)||seq<0||!Number.isSafeInteger(cseq)||cseq<0||Object.keys(record).length!==6)return false;
            const a=Math.round(x*100),b=Math.round(y*100);
            if(a/100!==x||b/100!==y||a< -32768||a>32767||b< -32768||b>32767)return false;
            this.byte(Kind.Correction);this.byte(type==='town.position'?1:0);
            this.string(mapId);this.int16(a);this.int16(b);this.uint(seq);this.uint(cseq);
            return true;
        }
        return false;
    }
    value(v:unknown,depth=0){
        if(depth>24)throw Error('Wire depth');
        if(v==null){this.byte(Kind.Nil);return;}
        if(typeof v==='number'){
            if(!Number.isFinite(v))throw Error('Nonfinite value');
            if(Number.isInteger(v)&&v>=0&&v<240){this.byte(Kind.Small+v);return;}
            if(Number.isInteger(v)&&Math.abs(v)<2**51){this.byte(Kind.Int);this.uint(v<0?-2*v-1:2*v);return;}
            const q=Math.round(v*1000);
            if(Math.abs(q)<1000000&&q/1000===v){this.byte(Kind.Coord);this.uint(q<0?-q*2-1:q*2);return;}
            this.byte(Kind.Double);this.room(8);new DataView(this.bytes.buffer).setFloat64(this.at,v,true);this.at+=8;return;
        }
        if(typeof v==='string'){this.string(v);return;}
        if(typeof v==='boolean'){this.byte(v?Kind.True:Kind.False);return;}
        if(v instanceof Uint8Array){this.byte(Kind.Bytes);this.raw(v);return;}
        if(Array.isArray(v)){this.byte(Kind.Array);this.uint(v.length);for(const t of v)this.value(t,depth+1);return;}
        if(typeof v!=='object')throw Error('Invalid wire type');
        const record=v as Record<string,unknown>;
        if(depth===0&&this.compact(record))return;
        const keys=Object.keys(record),shape=rowType(record);
        if(shape>=0&&this.row(shape,record,keys,depth))return;
        this.byte(Kind.Object);
        for(const key of keys){
            if(record[key]===undefined)continue;
            const dict=codes.get(key);
            if(dict!==undefined)this.uint(dict+2);
            else {this.byte(1);this.raw(encodeUtf8(key));}
            this.value(record[key],depth+1);
        }
        this.byte(0);
    }
}
class Reader {
    private rows?:Row[];
    at=0;
    remaining=100000;
    constructor(readonly b:Uint8Array){}
    byte(){if(this.at>=this.b.length)throw Error('Short frame');return this.b[this.at++];}
    uint(){
        let result=0;
        for(let m=1;m<=2**49;m*=128){
            const b=this.byte();result+=(b&127)*m;
            if(b<128&&Number.isSafeInteger(result))return result;
        }
        throw Error('Bad varint');
    }
    signed(){const n=this.uint();return n%2?-(n+1)/2:n/2;}
    raw(){
        const n=this.uint(),i=this.at;
        if(n>this.b.length-i)throw Error('Short body');
        this.at+=n;return this.b.subarray(i,this.at);
    }
    int16(){return ((this.byte()|(this.byte()<<8))<<16)>>16;}
    text(){const data=this.raw();return decodeUtf8(data,0,data.length);}
    value(depth=0):unknown{
        if(depth>24||--this.remaining<0)throw Error('Invalid structure');
        const tag=this.byte();
        if(tag>=Kind.Small)return tag-Kind.Small;
        switch(tag){
            case Kind.Nil:return null;
            case Kind.True:return true;
            case Kind.False:return false;
            case Kind.Int:case Kind.Coord:{
                const n=this.uint();return (n%2?-(n+1)/2:n/2)/(tag===Kind.Int?1:1000);
            }
            case Kind.Double:{
                if(this.at+8>this.b.length)throw Error('Short double');
                const n=new DataView(this.b.buffer,this.b.byteOffset+this.at,8).getFloat64(0,true);
                this.at+=8;if(!Number.isFinite(n))throw Error('Invalid number');return n;
            }
            case Kind.Array:{
                const n=this.uint();if(n>this.b.length-this.at)throw Error('Invalid list');
                const list:unknown[]=[];for(let i=0;i<n;i++)list.push(this.value(depth+1));return list;
            }
            case Kind.Row:{
                const index=this.byte(),mask=this.uint(),keys=rowKeys[index];
                if(!keys||mask>=2**keys.length)throw Error('Invalid room row');
                const base=this.rows?.[index]??rowDefaults[index];
                const obj:Row={};
                for(let i=0;i<keys.length;i++){
                    const key=keys[i];
                    obj[key]=(mask&(1<<i))?this.value(depth+1):base[key];
                }
                (this.rows??=[])[index]=obj;
                return obj;
            }
            case Kind.Object:{
                const obj:Record<string,unknown>={};
                for(let k=this.uint();k!==0;k=this.uint()){
                    const key=k===1?this.text():names[k-2];
                    if(key===undefined||key==='__proto__'||key==='prototype'||key==='constructor'||Object.prototype.hasOwnProperty.call(obj,key))throw Error('Invalid key');
                    obj[key]=this.value(depth+1);
                }return obj;
            }
            case Kind.Radar:{
                if(depth!==0)throw Error('Unexpected nested radar');
                const mapId=this.value(depth+1),flags=this.uint(),n=Math.floor(flags/2),k=this.uint();
                if(typeof mapId!=='string'||n>8192||k>8192||3*n+k>this.b.length-this.at)throw Error('Bad radar count');
                const updates:number[]=[],remove:number[]=[];
                let id=0;
                for(let i=0;i<n+k;i++){
                    id+=this.signed();
                    if(id<1||id>0xffffffff)throw Error('Bad radar id');
                    if(i<n){
                        const x=this.signed(),y=this.signed();
                        if(Math.abs(x)>32767||Math.abs(y)>32767)throw Error('Bad radar position');
                        updates.push(id,x,y);
                    }else remove.push(id);
                }
                return {type:'mini.update',mapId,full:!!(flags&1),updates,remove};
            }
            case Kind.Summary:{
                if(depth!==0)throw Error('Unexpected nested map summary');
                const mapId=this.value(depth+1),n=this.uint();
                if(typeof mapId!=='string'||n>2048||5*n>this.b.length-this.at)throw Error('Invalid map summary');
                const data:number[]=[];
                let id=0,hp=-1;
                for(let i=0;i<n;i++){
                    const flags=this.uint(),delta=Math.floor(flags/4);
                    if(delta<1||delta+id>0xffffffff)throw Error('Invalid spawn order');
                    id+=delta;
                    const x=this.int16(),y=this.int16();
                    if(flags&1)hp=this.uint();
                    if(hp<0||hp>0xffffffff)throw Error('Invalid summary HP');
                    data.push(id,x,y,hp,(flags>>1)&1);
                }
                return {type:'field.summary',mapId,data};
            }
            case Kind.Correction:{
                if(depth!==0)throw Error('Unexpected nested correction');
                const town=this.byte(),mapId=this.value(depth+1);
                if(town>1||typeof mapId!=='string')throw Error('Invalid frame context');
                return {type:town?'town.position':'field.position',mapId,x:this.int16()/100,y:this.int16()/100,seq:this.uint(),cseq:this.uint()};
            }
            case Kind.Bytes:return this.raw();
            case Kind.String:return this.text();
            case Kind.Dict:{const name=names[this.uint()];if(name!==undefined)return name;}
        }
        throw Error('Unknown tag');
    }
}
export function encodeV2(payload:unknown,serverTime=0):Uint8Array {
    const out=new Writer();
    out.byte(MAGIC);
    if(serverTime) {
        out.byte(1);new DataView(out.bytes.buffer).setUint32(out.at,serverTime>>>0,true);out.at+=4;
    } else out.byte(0);
    out.value(payload);
    return out.bytes.slice(0,out.at);
}
export function decodeV2(bytes:Uint8Array,now=Date.now()):{time:number;message:unknown} {
    const r=new Reader(bytes);
    if(r.byte()!==MAGIC)throw Error('Protocol mismatch');
    const mode=r.byte();let time=0;
    if(mode===1){
        const stamp=new DataView(bytes.buffer,bytes.byteOffset+2,4).getUint32(0,true);
        time=now+((stamp-(now>>>0))|0);r.at+=4;
    }else if(mode!==0)throw Error('Invalid envelope');
    const message=r.value();
    if(r.at!==bytes.length)throw Error('Trailing data');
    return {time,message};
}

/** Transport batches retain individual timestamps and event order. Never accept these as client requests. */
export function bundleFrames(frames:readonly Uint8Array[]):Uint8Array {
    if(frames.length<1 || frames.length>64)throw Error('Batch size');
    if(frames.length===1)return frames[0];
    const w=new Writer();
    // A single wrapping timestamp, followed by signed millisecond offsets. Keep mode 2
    // for batches containing client-style frames without a timestamp (tooling and fixtures).
    if(frames.every(f=>f[0]===MAGIC&&f[1]===1&&f.length>6)){
        const base=frameStamp(frames[0]);
        w.byte(MAGIC);w.byte(3);w.uint(frames.length);
        for(let i=0;i<4;i++)w.byte((base>>>(8*i))&255);
        for(const frame of frames){
            const dt=(frameStamp(frame)-base)|0;
            w.uint(dt<0?-2*dt-1:2*dt);w.raw(frame.subarray(6));
        }
        return w.bytes.subarray(0,w.at);
    }
    w.byte(MAGIC);w.byte(2);w.uint(frames.length);
    for(const frame of frames){
        w.uint(frame.length);w.room(frame.length);w.bytes.set(frame,w.at);w.at+=frame.length;
    }
    return w.bytes.subarray(0,w.at);
}
// Server-only fast path for the ordered room stream. Tags 1 and 2 are the
// existing binary opcodes. A leading zero escapes to an ordinary V2 value.
// Only inner records need a length. The WS message bounds the final one.
const ROOM_BATCH = 0x80;
function frameStamp(frame:Uint8Array) {
    return new DataView(frame.buffer,frame.byteOffset+2,4).getUint32(0,true);
}
export function packServerFrames(frames:readonly Uint8Array[],rawTimes:readonly (number|undefined)[]):Uint8Array {
    if(frames.length!==rawTimes.length||frames.length<1||frames.length>64)throw Error('Invalid room batch');
    if(!rawTimes.some(t=>t!==undefined))return bundleFrames(frames);
    // Untimed control messages (e.g. tooling) retain the ordinary envelope.
    for(let i=0;i<frames.length;i++){
        const f=frames[i];
        if(rawTimes[i]===undefined && (f.length<7||f[0]!==MAGIC||f[1]!==1)){
            return bundleFrames(frames.map((body,j)=>rawTimes[j]!==undefined?encodeV2(body,rawTimes[j]):body));
        }
    }
    const base=rawTimes[0]??frameStamp(frames[0]);
    const w=new Writer();
    w.byte(MAGIC);w.byte(ROOM_BATCH+frames.length-1);
    for(let i=0;i<4;i++)w.byte(base>>>(8*i));
    for(let i=0;i<frames.length;i++){
        const frame=frames[i],raw=rawTimes[i];
        if(i){
            const dt=((raw??frameStamp(frame))-base)|0;
            w.uint(dt<0?-2*dt-1:2*dt);
        }
        if(i+1<frames.length)w.uint(raw!==undefined?frame.length:frame.length-5);
        if(raw===undefined)w.byte(0);
        const body=raw!==undefined?frame:frame.subarray(6);
        w.room(body.length);w.bytes.set(body,w.at);w.at+=body.length;
    }
    return w.bytes.subarray(0,w.at);
}

function readRoomFrames(bytes:Uint8Array,now:number) {
    const count=bytes[1]-ROOM_BATCH+1;
    if(count>64)throw Error('Invalid room batch');
    const r=new Reader(bytes);r.at=2;
    const base=r.byte()|(r.byte()<<8)|(r.byte()<<16)|(r.byte()<<24);
    const frames:Array<{time:number;message:unknown}>=[];
    for(let i=0;i<count;i++){
        const n=i?r.uint():0;
        if(n>0xffffffff)throw Error('Invalid clock offset');
        const dt=n%2?-(n+1)/2:n/2;
        const body=i+1<count?r.raw():bytes.subarray(r.at);
        let message:unknown;
        if(body[0]===0){
            const item=new Reader(body);item.at=1;
            message=item.value();
            if(item.at!==body.length)throw Error('Extra room data');
        }else{
            if(body.length<3||(body[0]!==BIN_OP_FIELD_TICK&&body[0]!==BIN_OP_TOWN_MOVES))throw Error('Invalid room record');
            message=body;
        }
        frames.push({time:now+((base+dt-(now>>>0))|0),message});
    }
    return frames;
}

export function decodeServerFrames(bytes:Uint8Array,now=Date.now()) {
    if(bytes[0]===MAGIC&&bytes[1]>=ROOM_BATCH)return readRoomFrames(bytes,now);
    if(bytes[0]!==MAGIC || (bytes[1]!==2&&bytes[1]!==3))return [decodeV2(bytes,now)];
    const r=new Reader(bytes);r.at=2;
    const count=r.uint();
    if(count<2 || count>64)throw Error('Invalid batch');
    const frames:Array<{time:number;message:unknown}>=[];
    if(bytes[1]===3){
        const base=r.byte()|(r.byte()<<8)|(r.byte()<<16)|(r.byte()<<24);
        for(let i=0;i<count;i++){
            const n=r.uint(),dt=n%2?-(n+1)/2:n/2;
            const item=new Reader(r.raw());
            const message=item.value();
            if(item.at!==item.b.length)throw Error('Invalid batch item');
            frames.push({time:now+((base+dt-(now>>>0))|0),message});
        }
    }else for(let i=0;i<count;i++)frames.push(decodeV2(r.raw(),now));
    if(r.at!==bytes.length)throw Error('Trailing data');
    return frames;
}
