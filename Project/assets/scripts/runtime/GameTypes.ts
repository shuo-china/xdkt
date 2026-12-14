import { ImageAsset, Node, UITransform, Color, Size, SpriteFrame, Sprite, Label, UIOpacity, sp, KeyCode, Rect, Texture2D } from 'cc';
import { Unit } from '../core/Battle';
import { BackAccessoryConfig } from '../OutfitBackAccessory';
import { HERO_ATTACK_MIX_SECONDS, HERO_ATTACK_ANIMATIONS } from '../core/HeroBasicAttack';




export const P = 1280 / 26; // Original home-map orthographic camera size 13.
export const FIELD_ACTOR_THRESHOLD = 32;
export const FIELD_TAP_SLOP = 12;
export const TOWN_MAP_READ_TIMEOUT_MS = 15000;
export const TELEPORT_SOUND_VOLUME = .20;
export const REMOTE_SOUND_FULL_DISTANCE = 2.5;
export const REMOTE_SOUND_MAX_DISTANCE = 11;
export const REMOTE_SOUND_VIEWPORT_MARGIN = 0.5;
export const REMOTE_SOUND_MIN_GAIN = 0.04;
export const SOUND_MIN_INTERVAL_MS:Partial<Record<string,number>> = {hit:45, swing:45, 'wolf-die':60, 'hero-die':60};
export const CORPSE_FADE_END:Partial<Record<Unit['kind'],number>> = {
    niutoumo:2.4, niumoGuard:2.4, corpseKing:2.4, orc:2.4, womaWarlord:2.4, whiteBoar:2.4, womaGuard:2.4,
    huangquanLeader:2.4, fireDragonGod:3, zumaLeader:2.5, zumaStatue:2.2,
    womaLeader:2.4, magicDragonLord:2.8, zumaGuardian:2.6,
};

export function replacePageUrl(url:string|URL,state?:unknown){
    try{window.history.replaceState(state===undefined?window.history.state:state,'',url);}
    catch{/* Embedded WebViews can restrict History API writes. */}
}

// Calibrate the pale bitmap face to Top Heroes' dmg_1 and dmg fill colors.
export const INCOMING_DAMAGE_TINT = new Color(244,84,41);
export const OUTGOING_DAMAGE_TINT = new Color(253,249,253);
export const CRIT_DAMAGE_TINT = new Color(255,207,86);
export const DAMAGE_POOL_LIMIT = 48;
export const IMPACT_POOL_LIMIT = 24;
export const MINIMAP_SYNC_INTERVAL_SEC = 0.05;
// Proportions of the final overhead design, relative to the 68-unit health bar.
export const BOSS_BADGE = { art: 'boss-overhead-badge', width: 106, height: 106*61/228, aboveName: 31 };
export const OVERHEAD_TEXT_SCALE = 3;
export const HP_BAR_SCALE = 4;

export interface HdHealthFrames {
    bg: SpriteFrame;
    green: SpriteFrame;
    red: SpriteFrame;
}

export function drawCapsule(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, rx: number) {
    const ry = h / 2;
    const capX = Math.max(0.5, Math.min(rx, w / 2));
    const cy = y + ry;
    ctx.beginPath();
    ctx.moveTo(x + capX, y);
    ctx.lineTo(x + w - capX, y);
    ctx.ellipse(x + w - capX, cy, capX, ry, 0, -Math.PI / 2, Math.PI / 2);
    ctx.lineTo(x + capX, y + h);
    ctx.ellipse(x + capX, cy, capX, ry, 0, Math.PI / 2, Math.PI * 1.5);
    ctx.closePath();
}

export function createCanvasSpriteFrame(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void, insetX = 0): SpriteFrame | null {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    draw(ctx);
    const texture = new Texture2D();
    texture.setFilters(Texture2D.Filter.LINEAR, Texture2D.Filter.LINEAR);
    texture.setWrapMode(Texture2D.WrapMode.CLAMP_TO_EDGE, Texture2D.WrapMode.CLAMP_TO_EDGE);
    texture.image = new ImageAsset(canvas);
    const frame = new SpriteFrame();
    frame.texture = texture;
    frame.rect = new Rect(0, 0, width, height);
    frame.originalSize = new Size(width, height);
    frame.packable = false;
    if (insetX > 0) {
        frame.insetLeft = insetX;
        frame.insetRight = insetX;
    }
    return frame;
}

let cachedHdHealthFrames: HdHealthFrames | null | undefined;
export function getHdHealthFrames(): HdHealthFrames | null {
    if (cachedHdHealthFrames !== undefined) return cachedHdHealthFrames;
    const bgW = 68 * HP_BAR_SCALE, bgH = 9 * HP_BAR_SCALE;
    const fillW = 16 * HP_BAR_SCALE, fillH = 6 * HP_BAR_SCALE;
    const outerCapX = Math.round(5.0 * HP_BAR_SCALE);
    const fillCapX = Math.round(3.5 * HP_BAR_SCALE);
    const bg = createCanvasSpriteFrame(bgW, bgH, ctx => {
        drawCapsule(ctx, 1, 1, bgW - 2, bgH - 2, outerCapX);
        ctx.fillStyle = 'rgba(12, 16, 12, 0.72)';
        ctx.fill();
        const padX = 2 * HP_BAR_SCALE, padY = 1.5 * HP_BAR_SCALE;
        const innerW = bgW - padX * 2, innerH = bgH - padY * 2;
        const grad = ctx.createLinearGradient(0, padY, 0, padY + innerH);
        grad.addColorStop(0, '#686868');
        grad.addColorStop(0.45, '#868686');
        grad.addColorStop(1, '#727272');
        drawCapsule(ctx, padX, padY, innerW, innerH, fillCapX);
        ctx.fillStyle = grad;
        ctx.fill();
    });
    const makeFill = (top: string, mid: string, low: string, bottom: string) =>
        createCanvasSpriteFrame(fillW, fillH, ctx => {
            const grad = ctx.createLinearGradient(0, 0, 0, fillH);
            grad.addColorStop(0, top);
            grad.addColorStop(0.32, mid);
            grad.addColorStop(0.76, low);
            grad.addColorStop(1, bottom);
            drawCapsule(ctx, 0, 0, fillW, fillH, fillCapX);
            ctx.fillStyle = grad;
            ctx.fill();
        }, fillCapX);
    const green = makeFill('#5be04b', '#43c836', '#3fc233', '#31aa27');
    const red = makeFill('#f25f3a', '#df4620', '#dc4321', '#bd3315');
    cachedHdHealthFrames = bg && green && red ? { bg, green, red } : null;
    return cachedHdHealthFrames;
}
// Resting support centers in source sprite coordinates, independent of shadow art.
export const BOSS_TARGET_RING_ANCHORS:Partial<Record<Unit['kind'],readonly [number,number]>>={
    evilCentipede:[-45,17], corpseKing:[-2,9], womaLeader:[-4,18],
    zumaLeader:[13,6], niumoKing:[-10,8], magicDragonLord:[86,26],
    fireDragonGod:[-3,19],
};
export const TARGET_RING_TURN_SECONDS=3.6;
export const REMOTE_PLAYER_TARGET_RING_FOOTPRINT=165;
export const TARGET_RING_EDGE=new Color(72,19,21,240);
export const TARGET_RING_ARCS=[
    {start:198,end:342,width:1,body:new Color(217,60,55),highlight:new Color(255,125,108)},
    {start:32,end:148,width:.64,body:new Color(175,44,46),highlight:new Color(238,98,83)},
];

// Actors supported by the legacy maps but absent from the selectable monster catalog.
export const NON_CATALOG_NAMES:Partial<Record<Unit['kind'],string>>={hero:'战士',blackMaggot:'黑色恶蛆',hongmoLeader:'虹魔教主'};

export const movementKeys:Record<string,KeyCode>={
    KeyW:KeyCode.KEY_W,KeyA:KeyCode.KEY_A,KeyS:KeyCode.KEY_S,KeyD:KeyCode.KEY_D,
    ArrowUp:KeyCode.ARROW_UP,ArrowLeft:KeyCode.ARROW_LEFT,ArrowDown:KeyCode.ARROW_DOWN,ArrowRight:KeyCode.ARROW_RIGHT
};

export function configureHeroAttack(skeleton:sp.Skeleton){
    // Only the default brown-head rig provides this independent facial track.
    // Tracks 0/1 remain reserved for locomotion and combat.
    if(skeleton.findAnimation('face_blink'))skeleton.setAnimation(2,'face_blink',true);
    // Keep the outgoing running pose visible while a canceled chase settles into idle.
    skeleton.setMix('run','idle',.12);
    for(const name of HERO_ATTACK_ANIMATIONS){
        if(!skeleton.findAnimation(name))throw new Error('Missing authored hero attack: '+name);
        skeleton.setMix(name,'idle',HERO_ATTACK_MIX_SECONDS);
        skeleton.setMix('run',name,0);
        skeleton.setMix(name,'run',0);
    }
}

declare global {
    interface Window {
        prepareGameResources?:(progress:(percent:number)=>void)=>Promise<void>;
        gameLoading?:{
            progress(percent:number,message:string):void;
            travel(destination:string):void;
            ready():void;
            fail(code:string,detail?:string):void;
        };
    }
}

export function compareDepth(a:Node,b:Node) {
    return ((b as any).depth||0)-((a as any).depth||0)
        ||((a as any).mapDrawOrder??Number.MAX_SAFE_INTEGER)-((b as any).mapDrawOrder??Number.MAX_SAFE_INTEGER);
}
export type ActorView = {kind:Unit['kind'];root:Node; body:Node; shadow:Node; skeleton:sp.Skeleton; health:Node; bar:Sprite; barUi:UITransform; rootOpacity:UIOpacity; lastBarWidth:number; lastOpacity:number; hitTinted:boolean; grayTinted?:boolean; label:Label; damageAnchorY:number; animation:string; deathAge:number; hitAge:number;
};

export type Floating = {node:Node; age:number; duration:number; x:number; y:number; label?:Label; opacity?:UIOpacity; sprite?:Sprite; hit?:boolean; lastIdx?:number};

export type OutfitOption = {id:string;name:string;skeleton:string;backAccessory:BackAccessoryConfig};

export type WeaponOption = {id:string;name:string;texture:string};

export type MonsterPixels = {height:number;width:number;shadowX:number;shadowWidth:number;previewBounds:number[]};
