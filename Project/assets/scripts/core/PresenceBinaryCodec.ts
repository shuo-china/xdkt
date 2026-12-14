/**
 * Shared compact binary codec for high-frequency WebSocket presence & combat frames.
 * Used identically by both the Cocos H5/TapTap client and the Node.js game server.
 * Zero Node-only or DOM-only dependencies.
 */

export const BIN_OP_TOWN_MOVES = 0x01;
export const BIN_OP_FIELD_TICK = 0x02;
export const BIN_OP_TOWN_MOVE_UP = 0x03;
export const BIN_OP_FIELD_MOVE_UP = 0x04;

export type BinaryMoveTuple = [number, number, number, 1 | -1, 0 | 1, number];

export type BinaryAttackStartTuple = [
    number, // userId
    0 | 1, // targetKind: 1=player, 0=monster
    number, // targetId
    1 | -1, // facing
    number, // castSpeedBps
    number, // ox
    number, // oy
    number, // dx
    number, // dy
    swingId?: number,
];

export type BinaryAttackTuple = [
    number, // userId
    0 | 1, // targetKind: 1=player, 0=monster
    number, // targetId
    1 | -1, // facing
    string, // ability
    0 | 1, // gongshaEnabled
    0 | 1, // cishaEnabled
    number, // castSpeedBps
    number, // ox
    number, // oy
    number, // dx
    number, // dy
    swingId?: number,
    swingAgeMs?: number,
];

export type BinaryMonsterAttackTuple = readonly [
    number, // monsterId
    number, // targetUserId
    number, // x
    number, // y
    1 | -1, // facing
];

export type BinaryHitTuple = readonly [
    0 | 1, // attackerKind: 1=player, 0=monster
    number, // attackerId
    0 | 1, // targetKind: 1=player, 0=monster
    number, // targetId
    number, // amount
    0 | 1, // critical
    number, // targetHp
    number, // targetMaxHp
    string, // ability
    number, // ownerUserId (-1 if none)
    string, // ownerName
    swingId?: number,
];

export type BinaryMonsterSyncTuple =
    | [number, number, number, 1 | -1, 'idle' | 'run' | 'attack' | 'die', number]
    | [number, number, number, 1 | -1, 'idle' | 'run' | 'attack' | 'die', number, number, string, snap?: boolean];

export interface BinaryFieldTickData {
    mv?: BinaryMoveTuple[];
    ms?: BinaryMonsterSyncTuple[];
    ma?: BinaryMonsterAttackTuple[];
    as?: BinaryAttackStartTuple[];
    at?: BinaryAttackTuple[];
    ht?: BinaryHitTuple[];
    hp?: Array<[number,number,number]>;
}

export interface BinaryClientMoveUp {
    op: typeof BIN_OP_TOWN_MOVE_UP | typeof BIN_OP_FIELD_MOVE_UP;
    x: number;
    y: number;
    facing: 1 | -1;
    moving: boolean;
    cseq?: number;
}

const ABILITY_TO_CODE: Record<string, number> = {
    '': 0,
    normal: 1,
    gongsha: 2,
    cisha: 3,
    liehuo: 4,
    kaitian: 5,
    zhuri: 6,
};

const CODE_TO_ABILITY = ['', 'normal', 'gongsha', 'cisha', 'liehuo', 'kaitian', 'zhuri'] as const;

const STATE_TO_CODE: Record<string, number> = {
    idle: 0,
    run: 1,
    attack: 2,
    die: 3,
};

const CODE_TO_STATE = ['idle', 'run', 'attack', 'die'] as const;

function clampInt16(v: number): number {
    const r = Math.round(v);
    if (r < -32768) return -32768;
    if (r > 32767) return 32767;
    return r;
}

function clampUint16(v: number): number {
    const r = Math.round(v);
    if (r < 0) return 0;
    if (r > 65535) return 65535;
    return r;
}

function clampUint32(v: number): number {
    const r = Math.round(v);
    if (r < 0) return 0;
    if (r > 0xffffffff) return 0xffffffff;
    return r >>> 0;
}

function clampInt8(v: number): number {
    const r = Math.round(v);
    if (r < -128) return -128;
    if (r > 127) return 127;
    return r;
}

export function wrapSeq16(seq: number): number {
    if (!Number.isFinite(seq) || seq <= 0) return 0;
    return ((Math.floor(seq) - 1) % 65535) + 1;
}

export function encodeUtf8(str: string): Uint8Array {
    if (!str) return new Uint8Array(0);
    if (typeof TextEncoder !== 'undefined') {
        const bytes = new TextEncoder().encode(str);
        return bytes.length > 255 ? bytes.subarray(0, 255) : bytes;
    }
    const out: number[] = [];
    for (let i = 0; i < str.length && out.length < 252; i++) {
        let code = str.charCodeAt(i);
        if (code < 0x80) {
            out.push(code);
        } else if (code < 0x800) {
            out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
        } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
            const next = str.charCodeAt(++i);
            const cp = ((code - 0xd800) << 10) + (next - 0xdc00) + 0x10000;
            out.push(
                0xf0 | (cp >> 18),
                0x80 | ((cp >> 12) & 0x3f),
                0x80 | ((cp >> 6) & 0x3f),
                0x80 | (cp & 0x3f)
            );
        } else {
            out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
        }
    }
    return new Uint8Array(out);
}

export function decodeUtf8(bytes: Uint8Array, offset: number, length: number): string {
    if (length <= 0) return '';
    const slice = bytes.subarray(offset, offset + length);
    if (typeof TextDecoder !== 'undefined') {
        return new TextDecoder().decode(slice);
    }
    let out = '';
    let i = 0;
    while (i < slice.length) {
        const b0 = slice[i++];
        if (b0 < 0x80) {
            out += String.fromCharCode(b0);
        } else if ((b0 & 0xe0) === 0xc0 && i < slice.length) {
            const b1 = slice[i++];
            out += String.fromCharCode(((b0 & 0x1f) << 6) | (b1 & 0x3f));
        } else if ((b0 & 0xf0) === 0xe0 && i + 1 < slice.length) {
            const b1 = slice[i++];
            const b2 = slice[i++];
            out += String.fromCharCode(((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f));
        } else if ((b0 & 0xf8) === 0xf0 && i + 2 < slice.length) {
            const b1 = slice[i++];
            const b2 = slice[i++];
            const b3 = slice[i++];
            const cp =
                (((b0 & 0x07) << 18) | ((b1 & 0x3f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f)) -
                0x10000;
            out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
        }
    }
    return out;
}

class BinaryWriter {
    private buf: Uint8Array;
    private view: DataView;
    private offset = 0;

    constructor(initialCapacity = 128) {
        this.buf = new Uint8Array(initialCapacity);
        this.view = new DataView(this.buf.buffer);
    }

    private ensure(extra: number): void {
        if (this.offset + extra <= this.buf.length) return;
        let nextLen = this.buf.length * 2;
        while (nextLen < this.offset + extra) nextLen *= 2;
        const next = new Uint8Array(nextLen);
        next.set(this.buf);
        this.buf = next;
        this.view = new DataView(this.buf.buffer);
    }

    u8(v: number): void {
        this.ensure(1);
        this.view.setUint8(this.offset, v & 0xff);
        this.offset += 1;
    }

    i8(v: number): void {
        this.ensure(1);
        this.view.setInt8(this.offset, clampInt8(v));
        this.offset += 1;
    }

    u16(v: number): void {
        this.ensure(2);
        this.view.setUint16(this.offset, clampUint16(v), true);
        this.offset += 2;
    }

    i16(v: number): void {
        this.ensure(2);
        this.view.setInt16(this.offset, clampInt16(v), true);
        this.offset += 2;
    }

    u32(v: number): void {
        this.ensure(4);
        this.view.setUint32(this.offset, clampUint32(v), true);
        this.offset += 4;
    }

    uint(v: number) {
        let n = clampUint32(v);
        while (n >= 128) { this.u8((n & 127) | 128); n >>>= 7; }
        this.u8(n);
    }

    str(s: string): void {
        const bytes = encodeUtf8(s);
        this.ensure(1 + bytes.length);
        this.buf[this.offset] = bytes.length;
        this.offset += 1;
        if (bytes.length > 0) {
            this.buf.set(bytes, this.offset);
            this.offset += bytes.length;
        }
    }

    finish(): Uint8Array {
        return this.buf.subarray(0, this.offset);
    }
}

class BinaryReader {
    private view: DataView;
    private offset: number;
    private end: number;

    constructor(private bytes: Uint8Array) {
        this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        this.offset = 0;
        this.end = bytes.byteLength;
    }

    remaining(): number {
        return this.end - this.offset;
    }

    u8(): number {
        const v = this.view.getUint8(this.offset);
        this.offset += 1;
        return v;
    }

    i8(): number {
        const v = this.view.getInt8(this.offset);
        this.offset += 1;
        return v;
    }

    u16(): number {
        const v = this.view.getUint16(this.offset, true);
        this.offset += 2;
        return v;
    }

    i16(): number {
        const v = this.view.getInt16(this.offset, true);
        this.offset += 2;
        return v;
    }

    u32(): number {
        const v = this.view.getUint32(this.offset, true);
        this.offset += 4;
        return v;
    }

    uint(): number {
        let result=0;
        for(let shift=0; shift<=28; shift+=7){
            const b=this.u8();
            if(shift===28&&b>15)throw Error('Oversized integer');
            result+=(b&127)*2**shift;
            if(b<128)return result;
        }
        throw Error('Invalid integer');
    }
    str(): string {
        const len = this.u8();
        if (len === 0) return '';
        if(len>this.remaining())throw Error("Short text");
        const s = decodeUtf8(this.bytes, this.offset, len);
        this.offset += len;
        return s;
    }
}

// Town and field movement share the same coordinate and sequence codec.
export function encodeTownMovesBinary(mv:ReadonlyArray<BinaryMoveTuple>,peers?:SlotIndex,history?:TickHistory){
    return writeTick(BIN_OP_TOWN_MOVES,{mv},peers,history);
}
export function decodeTownMovesBinary(bytes:Uint8Array,peers?:ReadonlyMap<number,number>,history?:TickHistory):BinaryMoveTuple[]{
    return readTick(BIN_OP_TOWN_MOVES,bytes,peers,history)?.mv??[];
}

// Per ordered WebSocket stream. Only commit the baseline for packets actually written.
// Entity keys are positive for players, negative for monsters. Room transitions reset all state.
export class TickHistory {
    readonly hp = new Map<number,number>();
    readonly positions = new Map<number,number>();
    readonly sequences = new Map<number,number>();
    readonly swings=new Map<number,number[]>();
    readonly owners=new Map<number,string>();
    clear(){this.hp.clear();this.positions.clear();this.sequences.clear();this.swings.clear();this.owners.clear();}
    forget(id:number){this.hp.delete(id);this.positions.delete(id);this.sequences.delete(id);this.swings.delete(id);this.owners.delete(id);}
}
export type SlotIndex = ReadonlyMap<number,{slot?:number}>;
const monsterKey=(id:number)=>-id-1;

export function encodeFieldTickBinary(tick:BinaryFieldTickData, peers?:SlotIndex, history?:TickHistory):Uint8Array {
    return writeTick(BIN_OP_FIELD_TICK,tick,peers,history);
}

type WireTick = Omit<BinaryFieldTickData,'mv'>&{mv?:ReadonlyArray<BinaryMoveTuple>};
function writeTick(op:number,tick:WireTick,peers?:SlotIndex,history?:TickHistory){
    const w=new BinaryWriter(96);
    const {mv,ms,ma,as,at,ht,hp}=tick;
    const timeline=as?.some(t=>t[9]!==undefined)||at?.some(t=>t[12]!==undefined||t[13]!==undefined);
    function player(id:number,maxChanged?:boolean){
        const slot=peers?.get(id)?.slot??0;
        w.uint(maxChanged===undefined?slot:slot*2+Number(maxChanged));
        if(!slot)w.uint(id);
    }
    function maxChanged(key:number,max:number){
        if(history?.hp.get(key)===max)return false;
        history?.hp.set(key,max);return true;
    }
    // A small signed difference is valid only against the last sent absolute sample.
    function point(key:number,x:number,y:number,flags:number){
        const a=clampInt16(100*x),b=clampInt16(100*y);
        const old=history?.positions.get(key);
        history?.positions.set(key,(a<<16)|(b&65535));
        if(old!==undefined){
            const dx=a-(old>>16),dy=b-((old<<16)>>16);
            if(Math.abs(dx)<=127&&Math.abs(dy)<=127){
                w.u8(flags|128);w.i8(dx);w.i8(dy);return;
            }
        }
        w.u8(flags);w.i16(a);w.i16(b);
    }
    w.u8(op);
    w.u8((mv?.length?1:0)|(ms?.length?2:0)|(ma?.length?4:0)|(as?.length?8:0)|
         (at?.length?16:0)|(ht?.length?32:0)|(timeline?64:0)|(hp?.length?128:0));
    // Bit 0 marks a stateful stream. Bits 1..7 omit a count of one in
    // section order. A decoder still checks the presence mask first.
    w.u8((history?1:0)|(mv?.length===1?2:0)|(ms?.length===1?4:0)|(ma?.length===1?8:0)|
        (as?.length===1?16:0)|(at?.length===1?32:0)|(ht?.length===1?64:0)|(hp?.length===1?128:0));
    if(mv?.length){
        if(mv.length!==1)w.uint(mv.length);
        for(const t of mv){
            const id=t[0],seq=wrapSeq16(t[5]);
            const prev=history?.sequences.get(id);
            const diff=prev && seq ? (seq-prev+65535)%65535 : 0;
            // Five unused movement bits encode a small positive sequence delta.
            const step=diff<=31?diff:0;
            player(id);
            point(id,t[1],t[2],(t[3]<0?1:0)|(t[4]<<1)|(step<<2));
            if(!step)w.uint(seq);
            history?.sequences.set(id,seq);
        }
    }
    if(ms?.length){
        if(ms.length!==1)w.uint(ms.length);
        for(const t of ms){
            w.uint(t[0]);
            point(monsterKey(t[0]),t[1],t[2],STATE_TO_CODE[t[4]]|(t[3]<0?4:0)|(t.length>6?8:0)|(t[8]?16:0));
            w.uint(t[5]);
            if(t.length>6){player(t[6]!);w.str(t[7]||'');}
        }
    }
    if(ma?.length){
        if(ma.length!==1)w.uint(ma.length);
        for(const t of ma){
            w.uint(t[0]);player(t[1]);point(monsterKey(t[0]),t[2],t[3],t[4]<0?1:0);
        }
    }
    function attack(id:number,kind:number,target:number,facing:number,speed:number,x:number,y:number,dx:number,dy:number,flags:number){
        player(id);
        // Echo only a previously confirmed pose, never a future action or damage.
        // Reserve skill 7 for a shared pose; a new target or direction forces an absolute sample.
        if(history){
            const old=history.swings.get(id);
            if(old&&old[0]===kind&&old[1]===target&&old[2]===facing&&old[3]===speed&&
               old[4]===x&&old[5]===y&&old[6]===dx&&old[7]===dy){
                // Ability 7 is reserved. The other five bits carry the current
                // ability and proc flags, even if the previous pose was identical.
                w.u8(0x70|((flags>>2)&15)|((flags&64)<<1));return;
            }
            history.swings.set(id,[kind,target,facing,speed,x,y,dx,dy]);
        }
        w.u8(flags|kind|(facing<0?2:0)|(speed===10000?128:0));
        if(kind)player(target);else w.uint(target);
        if(speed!==10000)w.uint(speed);
        w.i16(x*10);w.i16(y*10);w.i8(dx*100);w.i8(dy*100);
    }
    if(as?.length){
        if(as.length!==1)w.uint(as.length);
        for(const t of as)attack(t[0],t[1],t[2],t[3],t[4],t[5],t[6],t[7],t[8],0);
    }
    if(at?.length){
        if(at.length!==1)w.uint(at.length);
        for(const t of at)attack(t[0],t[1],t[2],t[3],t[7],t[8],t[9],t[10],t[11],
            (t[5]<<2)|(t[6]<<3)|((ABILITY_TO_CODE[t[4]]??3)<<4));
    }
    if(ht?.length){
        if(ht.length!==1)w.uint(ht.length);
        for(const t of ht){
            const max=maxChanged(t[2]?t[3]:monsterKey(t[3]),t[7]);
            w.u8(t[0]|(t[2]<<1)|(t[5]<<2)|(t[9]>=0?8:0)|((ABILITY_TO_CODE[t[8]]??0)<<4)|(max?128:0));
            if(t[0])player(t[1]);else w.uint(t[1]);
            if(t[2])player(t[3]);else w.uint(t[3]);
            w.uint(t[4]);w.uint(t[6]);if(max)w.uint(t[7]);
            if(t[9]>=0){
                player(t[9]);
                if(history&&t[10]&&history.owners.get(t[9])===t[10])w.str('');
                else {w.str(t[10]);if(t[10])history?.owners.set(t[9],t[10]);}
            }
            w.uint(t[11]??0);
        }
    }
    if(hp?.length){
        if(hp.length!==1)w.uint(hp.length);
        for(const [id,value,max] of hp){
            const sendMax=maxChanged(id,max);
            player(id,sendMax);w.uint(value);if(sendMax)w.uint(max);
        }
    }
    if(timeline){
        for(const t of as??[])w.uint(t[9]??0);
        for(const t of at??[]){w.uint(t[12]??0);w.uint(t[13]??0);}
    }
    return w.finish();
}

export function decodeFieldTickBinary(bytes:Uint8Array,peers?:ReadonlyMap<number,number>,history?:TickHistory):BinaryFieldTickData|null {
    return readTick(BIN_OP_FIELD_TICK,bytes,peers,history);
}

function readTick(op:number,bytes:Uint8Array,peers?:ReadonlyMap<number,number>,history?:TickHistory):BinaryFieldTickData|null {
    const r=new BinaryReader(bytes);
    const out:BinaryFieldTickData={};
    function player(slot=r.uint()){
        if(!slot)return r.uint();
        const id=peers?.get(slot);
        if(id===undefined)throw Error('Unknown player slot');
        return id;
    }
    function maximum(key:number,value:number){
        if(value){history?.hp.set(key,value);return value;}
        const old=history?.hp.get(key);
        if(!old)throw Error('Missing HP baseline');
        return old;
    }
    function point(key:number):[number,number,number]{
        const flags=r.u8();
        let x:number,y:number;
        if(flags&128){
            const old=history?.positions.get(key);
            if(old===undefined)throw Error('Missing movement baseline');
            x=(old>>16)+r.i8();y=((old<<16)>>16)+r.i8();
        }else{x=r.i16();y=r.i16();}
        history?.positions.set(key,(x<<16)|(y&65535));
        return [x/100,y/100,flags];
    }
    let format=0;
    function count(single:number){
        const n=(format&single)?1:r.uint();
        if(!n||n>r.remaining())throw Error('Invalid record count');
        return n;
    }
    try{
        if(r.u8()!==op)return null;
        const mask=r.u8();
        format=r.u8();
        if(op===BIN_OP_TOWN_MOVES&&(mask&~1))return null;
        if((format&254)&~(((mask&63)<<1)|(mask&128)))return null;
        if((format&1)&&!history)return null;
        if(!(format&1))history=undefined;
        if(mask&1){
            out.mv=[];
            for(let i=count(2);i>0;i--){
                const id=player(),[x,y,f]=point(id);
                const step=(f>>2)&31;
                const prev=history?.sequences.get(id);
                if(step&&!prev)throw Error('Missing sequence baseline');
                const seq=step?wrapSeq16(prev!+step):r.uint();
                history?.sequences.set(id,seq);
                out.mv.push([id,x,y,f&1?-1:1,f&2?1:0,seq]);
            }
        }
        if(mask&2){
            out.ms=[];
            for(let i=count(4);i>0;i--){
                const id=r.uint(),[x,y,f]=point(monsterKey(id)),face=f&4?-1:1,state=CODE_TO_STATE[f&3],hp=r.uint();
                if (f & 16) {
                    if (!(f & 8)) throw Error('Missing monster anchor ownership');
                    out.ms.push([id,x,y,face,state,hp,player(),r.str(),true]);
                } else out.ms.push(f&8?[id,x,y,face,state,hp,player(),r.str()]:[id,x,y,face,state,hp]);
            }
        }
        if(mask&4){
            out.ma=[];
            for(let i=count(8);i>0;i--){
                const id=r.uint(),target=player(),[x,y,f]=point(monsterKey(id));
                out.ma.push([id,target,x,y,f&1?-1:1]);
            }
        }
        for(const bit of [8,16]){
            if(!(mask&bit))continue;
            for(let i=count(bit<<1);i>0;i--){
                const id=player();
                let f=r.u8();
                let kind:1|0,target:number,face:1|-1,speed:number,x:number,y:number,dx:number,dy:number;
                if((f&0x70)===0x70){
                    const old=history?.swings.get(id);
                    if(!old)throw Error('Missing swing baseline');
                    kind=old[0]?1:0;target=old[1];face=old[2]<0?-1:1;
                    speed=old[3];x=old[4];y=old[5];dx=old[6];dy=old[7];f=((f&15)<<2)|((f&128)>>1);
                }else{
                    kind=f&1?1:0;target=kind?player():r.uint();face=f&2?-1:1;
                    speed=f&128?10000:r.uint();x=r.i16()/10;y=r.i16()/10;dx=r.i8()/100;dy=r.i8()/100;
                    history?.swings.set(id,[kind,target,face,speed,x,y,dx,dy]);
                }
                if(bit===8)(out.as??=[]).push([id,kind,target,face,speed,x,y,dx,dy]);
                else (out.at??=[]).push([id,kind,target,face,CODE_TO_ABILITY[(f>>4)&7]??'normal',
                        f&4?1:0,f&8?1:0,speed,x,y,dx,dy]);
            }
        }
        if(mask&32){
            out.ht=[];
            for(let i=count(64);i>0;i--){
                const f=r.u8(),actor=f&1?1:0,kind=f&2?1:0,id=actor?player():r.uint(),target=kind?player():r.uint();
                const amount=r.uint(),hp=r.uint(),max=maximum(kind?target:monsterKey(target),f&128?r.uint():0);
                const owner=f&8?player():-1;
                let name=f&8?r.str():'';
                if(name)history?.owners.set(owner,name);
                else if(owner>0)name=history?.owners.get(owner)??'';
                const swing=r.uint();
                const hit:BinaryHitTuple=[actor,id,kind,target,amount,f&4?1:0,hp,max,CODE_TO_ABILITY[(f>>4)&7]??'',owner,name];
                out.ht.push(swing?[actor,id,kind,target,amount,f&4?1:0,hp,max,hit[8],owner,name,swing]:hit);
            }
        }
        if(mask&128){
            out.hp=[];
            for(let i=count(128);i>0;i--){
                const ref=r.uint(),id=player(ref>>>1),hp=r.uint();
                out.hp.push([id,hp,maximum(id,ref&1?r.uint():0)]);
            }
        }
        if(mask&64){
            for(const t of out.as??[])t[9]=r.uint()||undefined;
            for(const t of out.at??[]){t[12]=r.uint()||undefined;t[13]=r.uint();}
        }
        if(r.remaining())throw Error('Trailing bytes');
        return out;
    }catch{history?.clear();return null;}
}

/** Encode client -> server town.move / field.move (6 or 10 bytes). */
export function encodeClientMoveBinary(
    op: typeof BIN_OP_TOWN_MOVE_UP | typeof BIN_OP_FIELD_MOVE_UP,
    x: number,
    y: number,
    facing: 1 | -1,
    moving: boolean,
    cseq?: number
): Uint8Array {
    const hasCseq = cseq !== undefined && Number.isFinite(cseq);
    const w = new BinaryWriter(hasCseq ? 10 : 6);
    w.u8(op);
    w.i16(x * 100);
    w.i16(y * 100);
    w.u8((moving ? 1 : 0) | (facing < 0 ? 2 : 0) | (hasCseq ? 4 : 0));
    if (hasCseq) {
        w.u32(cseq!);
    }
    return w.finish();
}

/** Decode client -> server town.move / field.move. */
export function decodeClientMoveBinary(bytes: Uint8Array): BinaryClientMoveUp | null {
    const r = new BinaryReader(bytes);
    if (r.remaining() < 6) return null;
    const op = r.u8();
    if (op !== BIN_OP_TOWN_MOVE_UP && op !== BIN_OP_FIELD_MOVE_UP) return null;
    const x = r.i16() / 100;
    const y = r.i16() / 100;
    const flags = r.u8();
    if((flags&~7)!==0 || r.remaining()!==((flags&4)?4:0))return null;
    let cseq: number | undefined;
    if ((flags & 4) !== 0 && r.remaining() >= 4) {
        cseq = r.u32();
    }
    return {
        op,
        x,
        y,
        facing: (flags & 2) !== 0 ? -1 : 1,
        moving: (flags & 1) !== 0,
        ...(cseq !== undefined ? { cseq } : {}),
    };
}

/** Only peers introduced on this connection may be referenced by short ID. */
export class RoomStream {
    readonly ids=new Map<number,number>();
    readonly players=new Map<number,{slot:number}>();
    readonly history=new TickHistory();
    clear(){this.ids.clear();this.players.clear();this.history.clear();}
    private remove(id:number){
        const peer=this.players.get(id);
        if(peer)this.ids.delete(peer.slot);
        this.players.delete(id);
        this.history.forget(id);
    }
    private add(id:number,slot:number){
        if(!id||!slot)return;
        const old=this.ids.get(slot);
        if(old!==undefined&&old!==id)this.remove(old);
        if(this.players.get(id)?.slot!==slot)this.remove(id);
        this.ids.set(slot,id);this.players.set(id,{slot});
    }
    observe(m:{type?:unknown;[k:string]:any}){
        if(m.type==='field.snapshot'||m.type==='town.snapshot'){
            this.clear();
            if(m.self)this.add(m.self.userId,m.self.slot);
            for(const p of m.players??[])this.add(p.userId,p.slot);
        }else if(m.type==='field.player.leave'||m.type==='town.player.leave')this.remove(m.userId);
        else if(m.type==='field.player.death'||m.type==='field.player.revive')this.history.swings.delete(m.userId);
        else if(m.player?.slot)this.add(m.player.userId,m.player.slot);
        else if(m.u&&m.slot)this.add(m.u,m.slot);
    }
    decode(bytes:Uint8Array){return decodeFieldTickBinary(bytes,this.ids,this.history);}
}
