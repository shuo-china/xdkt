import { Director, director, EffectAsset, gfx, Material, Node, Rect, Size, sp, Sprite, SpriteFrame, UIOpacity, UITransform, Vec2, Vec4 } from 'cc';
import { CISHA, Point, PreparedSwordAbility, Unit } from './core/Battle';
import { sceneEffectDensity } from './DisplaySettings';
import { isHeroAttack } from './core/HeroBasicAttack';
import { GONGSHA_LIGHT, gongshaSample, gongshaDirection, gongshaAtlasIndex, GONGSHA_FX_SECONDS } from './GongshaEffect';
import { CISHA_EXTENSION, CISHA_RELEASE_FRAMES, CISHA_RELEASE_START, CISHA_FLIGHT_SECONDS, cishaExtensionSample, cishaTakeoff } from './CishaExtensionEffect';
import { LIEHUO_LIGHT, liehuoSample, LIEHUO_FX_SECONDS } from './LiehuoEffect';
import { kaitianFacing, kaitianBladeAxis, kaitianBladeFrame, swordTile, SWORD_LAYERS, SWORD_SKILL_LAYERS, SwordLayer, swordLayerSeconds, swordLayerSample, swordLayerAnchor, swordNativeScale } from './SwordSkillEffects';
import { SWORD_CAST_HEIGHT, swordOrientation } from './SkillEffectGeometry';
import { WEAPON_VFX_TIPS, WEAPON_VFX_AXES, weaponTipOnQuad } from './WeaponVfxTips';
import { GONGSHA_SEGMENTS } from './GongshaRegistration';
import { SWORD_LIGHT_PALETTE } from './SwordLightPalette';

type WeaponFxPose = {gx:number;gy:number;dx:number;dy:number;tipDX:number;tipDY:number;mirror:number;displayScale:number};
type SwordFx = {weaponPose?:WeaponFxPose;node:Node;age:number;duration:number;sprite:Sprite;frame:number;groundY:number};
type DirectedSwordFx = SwordFx & {aimDirection:Readonly<Point>;attackOrigin:Readonly<Point>};
type CishaLaunch = {age:number} & ReturnType<typeof cishaTakeoff>;
type NormalSwordFx = DirectedSwordFx & {gongsha:boolean;cisha:boolean;direction:number;extension:{node:Node;sprite:Sprite;frame:number;direction:number;released?:boolean;launch?:CishaLaunch}};
type LayeredSwordFx = SwordFx & {layer:SwordLayer;bank:number};

interface SwordEffectHost {
    hero(): Unit;
    actor(): { root: Node; body: Node; skeleton: sp.Skeleton } | undefined;
    weaponId(): string;
    displayScale(): number;
    createNode(name: string, x: number, y: number, width: number, height: number): Node;
}

export const SWORD_EFFECT_TEXTURES = ['gongsha-frames', 'cisha-extension', 'liehuo-frames', ...Object.keys(SWORD_LAYERS)];

type CombatSheet = {size:[number,number];cell:number;frames:[number,number,number,number,number,number][]};
function atlasFrames(key:string, source: SpriteFrame, size: number, columns: number, count: number): SpriteFrame[] {
    const sheet=(window as Window & {__combatSheets?:Record<string,CombatSheet>}).__combatSheets?.[key];
    const packed=sheet && sheet.size[0]===source.texture.width && sheet.size[1]===source.texture.height;
    if(packed && (sheet.cell!==size || sheet.frames.length!==count))throw Error('Combat frame layout mismatch: '+key);
    return Array.from({ length: count }, (_, index) => {
        const frame = new SpriteFrame();
        const [x,y,w,h,left,top]=packed?sheet.frames[index]:[index%columns*size,Math.floor(index/columns)*size,size,size,0,0];
        frame.reset({texture:source.texture,rect:new Rect(x,y,w,h),originalSize:new Size(size,size),
            offset:new Vec2(left+(w-size)/2,(size-h)/2-top)});
        frame.packable = false;
        return frame;
    });
}

/** Owns the sword lights, materials and atlas frames for one battle scene. */
export class SwordEffectRenderer {
    gongshaFx: NormalSwordFx[] = [];
    liehuoFx: SwordFx[] = [];
    swordFx: LayeredSwordFx[] = [];
    gongshaFrames: SpriteFrame[] = [];
    liehuoFrames: SpriteFrame[] = [];
    swordFrames: Partial<Record<SwordLayer, SpriteFrame[]>> = {};
    private cishaExtensionFrames: SpriteFrame[] = [];
    private swordPaletteMaterials: Partial<Record<'gongsha' | 'cisha', Material>> = {};

    constructor(private readonly host: SwordEffectHost, private readonly pixelsPerWorld: number) {}

    prepare(sprites: Record<string, SpriteFrame>, palette: EffectAsset) {
        for (const skill of ['gongsha', 'cisha'] as const) {
            const settings = SWORD_LIGHT_PALETTE[skill];
            const material = new Material();
            material.initialize({ effectAsset: palette, defines: { USE_TEXTURE: true } });
            material.setProperty('lightTint', new Vec4(...settings.tint, 1));
            material.setProperty('lightAdjust', new Vec4(settings.whiten, settings.opacity, 0, 0));
            this.swordPaletteMaterials[skill] = material;
        }
        this.gongshaFrames = atlasFrames('gongsha-frames', sprites['gongsha-frames'], GONGSHA_LIGHT.framePixels,
            GONGSHA_LIGHT.columns, GONGSHA_LIGHT.frames * GONGSHA_LIGHT.directions);
        this.cishaExtensionFrames = atlasFrames('cisha-extension', sprites['cisha-extension'], CISHA_EXTENSION.framePixels,
            CISHA_EXTENSION.columns, CISHA_EXTENSION.frames);
        this.liehuoFrames = atlasFrames('liehuo-frames', sprites['liehuo-frames'], LIEHUO_LIGHT.framePixels,
            LIEHUO_LIGHT.columns, LIEHUO_LIGHT.frames);
        for (const layer of Object.keys(SWORD_LAYERS) as SwordLayer[]) {
            const { cell, columns, tiles } = SWORD_LAYERS[layer];
            this.swordFrames[layer] = atlasFrames(layer, sprites[layer], cell, columns, tiles);
        }
        director.on(Director.EVENT_BEFORE_DRAW, this.syncWeaponLights, this);
    }

    update(dt: number) {
        this.updateGongshaFx(dt);
        this.updateLiehuoFx(dt);
        this.updateSwordFx(dt);
    }

    clear() {
        this.clearGongshaFx();
        this.clearLiehuoFx();
        this.clearSwordFx();
    }

    destroy() {
        director.off(Director.EVENT_BEFORE_DRAW, this.syncWeaponLights, this);
        this.clear();
        for (const frames of [this.gongshaFrames, this.cishaExtensionFrames, this.liehuoFrames, ...Object.values(this.swordFrames)]) {
            frames.forEach(frame => frame.destroy());
            frames.length = 0;
        }
        Object.values(this.swordPaletteMaterials).forEach(material => material.destroy());
        this.swordPaletteMaterials = {};
    }

    captureWeaponFxPose(refreshBones=false):WeaponFxPose|null{
        const view=this.host.actor(),tip=WEAPON_VFX_TIPS[this.host.weaponId()];
        if(!view||!tip)return null;
        const slot=view.skeleton.findSlot('archer24'),attachment=slot?.getAttachment() as any;
        if(!attachment||attachment.worldVerticesLength!==8)return null;
        // The Spine WASM renderer normally resolves world bones after BEFORE_DRAW.
        // Resolve this frame's pose before reading the quad without advancing its clock.
        if(refreshBones)slot.bone.skeleton.updateWorldTransform();
        const vertices=new Float32Array(8);attachment.computeWorldVertices(slot,0,8,vertices,0,2);
        const grip=weaponTipOnQuad(vertices,[176/896,288/480]),end=weaponTipOnQuad(vertices,tip);
        const gx=view.root.position.x+grip.x*view.body.scale.x,gy=view.root.position.y+grip.y*view.body.scale.y;
        const tipDX=(end.x-grip.x)*view.body.scale.x,tipDY=(end.y-grip.y)*view.body.scale.y;
        let dx=tipDX,dy=tipDY;
        const axis=WEAPON_VFX_AXES[this.host.weaponId()];
        if(axis){
            // A curved blade's raised tip measures reach, not the direction of its handle.
            const lower=weaponTipOnQuad(vertices,[axis[0],axis[1]]),upper=weaponTipOnQuad(vertices,[axis[2],axis[3]]);
            dx=(upper.x-lower.x)*view.body.scale.x;dy=(upper.y-lower.y)*view.body.scale.y;
        }
        // Keep the weapon pose for grip registration and the unchanged Gongsha base light.
        const mirror=this.host.hero().facing<0?-1:1;
        return {gx,gy,dx,dy,tipDX,tipDY,mirror,displayScale:this.host.displayScale()};
    }

    lockReleasedSwordFx(){
        if(!this.gongshaFx.length)return;
        const pose=this.captureWeaponFxPose();
        for(const f of this.gongshaFx){
            if(f.cisha)f.extension.released=true;
            if(pose&&!f.weaponPose)f.weaponPose={...pose};
        }
    }

    syncWeaponLights(){
        this.syncGongshaFx();
        this.syncKaitianBlade();
    }

    syncKaitianBlade(){
        const blade=this.swordFx.find(f=>f.layer==='kaitian-long-blade');
        if(!blade)return;
        const track=this.host.actor()?.skeleton.getCurrent(0);
        blade.age=isHeroAttack(track?.animation.name)?track.trackTime:blade.duration;
        const pose=blade.age<blade.duration&&this.host.hero().hp>0?this.captureWeaponFxPose(true):null;
        blade.node.active=!!pose;
        if(!pose)return;
        const frame=kaitianBladeFrame(blade.age),cell=SWORD_LAYERS[blade.layer].cell;
        const [gx,gy,tx,ty]=kaitianBladeAxis(blade.bank,frame);
        if(frame!==blade.frame){
            blade.frame=frame;
            blade.sprite.spriteFrame=this.swordFrames[blade.layer][swordTile(blade.layer,frame,blade.bank)];
        }
        blade.node.getComponent(UITransform).setAnchorPoint(gx/cell,1-gy/cell);
        blade.node.setPosition(pose.gx,pose.gy);
        // Rotate the native-sized light about the grip, including mirrored atlas views.
        const nativeAngle=Math.atan2(gy-ty,Math.sign(blade.node.scale.x)*(tx-gx));
        blade.node.angle=frame===0?0:(Math.atan2(pose.dy,pose.dx)-nativeAngle)*180/Math.PI;
    }

    syncGongshaFx(){
        if(!this.gongshaFx.length)return;
        const track=this.host.actor()?.skeleton.getCurrent(0);
        const poseTime=isHeroAttack(track?.animation.name)?track.trackTime:GONGSHA_FX_SECONDS;
        const needsPose=poseTime<GONGSHA_FX_SECONDS&&this.gongshaFx.some(f=>f.gongsha);
        const live=needsPose?this.captureWeaponFxPose(true):null;
        for(const f of this.gongshaFx)if(f.extension.released)this.syncCishaExtension(f);
        for(const f of this.gongshaFx)if(f.gongsha){
            f.node.active=!!live&&poseTime<GONGSHA_FX_SECONDS;
            if(!f.node.active)continue;
            const frame=gongshaSample(poseTime).frame;
            if(frame!==f.frame){f.frame=frame;f.sprite.spriteFrame=this.gongshaFrames[gongshaAtlasIndex(f.direction,frame)];}
            this.alignGongshaBlade(f.node,live,GONGSHA_SEGMENTS[f.direction][frame]);
        }
    }

    private syncCishaExtension(f:NormalSwordFx){
        const e=f.extension;
        if(!e.launch){
            const displayScale=this.host.displayScale();
            const origin={x:f.attackOrigin.x*this.pixelsPerWorld,y:f.attackOrigin.y*this.pixelsPerWorld};
            const castHeight=SWORD_CAST_HEIGHT*sceneEffectDensity(displayScale);
            e.launch={age:f.age,...cishaTakeoff(origin,f.aimDirection,castHeight,CISHA.range*this.pixelsPerWorld,swordNativeScale(displayScale))};
            f.duration=Math.max(f.gongsha?f.duration:0,f.age+CISHA_EXTENSION.duration-CISHA_RELEASE_START);
        }
        const {age,start,control,end,scale}=e.launch,elapsed=f.age-age;
        const sample=cishaExtensionSample(CISHA_RELEASE_START+elapsed);
        e.node.active=sample.active;
        if(!sample.active)return;
        if(e.frame!==sample.frame){e.frame=sample.frame;e.sprite.spriteFrame=this.cishaExtensionFrames[e.frame];}
        const {anchorX,anchorY,nativePerPixel}=CISHA_RELEASE_FRAMES[e.frame];
        const t=e.node.getComponent(UITransform),cell=CISHA_EXTENSION.framePixels;
        t.setAnchorPoint(anchorX/cell,1-anchorY/cell);
        const density=scale*sample.size*nativePerPixel/(t.width/cell);
        e.node.setScale(e.direction===6?-density:density,density,1);
        const travel=Math.min(elapsed/CISHA_FLIGHT_SECONDS,1),remaining=1-travel;
        const a=remaining*remaining,b=2*remaining*travel,c=travel*travel;
        e.node.setPosition(a*start.x+b*control.x+c*end.x,a*start.y+b*control.y+c*end.y);
        e.node.getComponent(UIOpacity).opacity=sample.opacity;
    }

    private alignGongshaBlade(node:Node,pose:WeaponFxPose,segment:readonly number[]){
        const [ax,ay,bx,by]=segment,t=node.getComponent(UITransform);
        const cell=GONGSHA_LIGHT.nativeCellSize,edgeStart=.28;
        t.setAnchorPoint(.5+ax/cell,.5-ay/cell);
        // Fit the painted edge to the outer blade; the hand and the guard stay visible.
        const scale=(1-edgeStart)*Math.hypot(pose.tipDX,pose.tipDY)/(Math.hypot(bx-ax,by-ay)*t.width/cell);
        node.setScale(scale,scale,1);
        node.angle=(Math.atan2(pose.tipDY,pose.tipDX)-Math.atan2(ay-by,bx-ax))*180/Math.PI;
        node.setPosition(pose.gx+edgeStart*pose.tipDX,pose.gy+edgeStart*pose.tipDY);
    }

    spawnGongshaFx(origin:Point,direction:Point,gongsha:boolean,cisha:boolean){
        const size=GONGSHA_LIGHT.nativeCellSize/GONGSHA_LIGHT.sourcePixelsPerWorld*this.pixelsPerWorld;
        const factor=sceneEffectDensity(this.host.displayScale());
        const n=this.host.createNode('GongshaBaseLight',origin.x*this.pixelsPerWorld,origin.y*this.pixelsPerWorld,size,size);
        n.active=gongsha;
        const directionIndex=gongshaDirection({x:this.host.hero().facing,y:0});n.setScale(factor,factor,1);
        n.getComponent(UITransform).setAnchorPoint(.5,.5);
        n.addComponent(UIOpacity).opacity=gongshaSample(0).opacity;
        const sprite=n.addComponent(Sprite);sprite.trim=false;sprite.spriteFrame=this.gongshaFrames[gongshaAtlasIndex(directionIndex,0)];sprite.sizeMode=Sprite.SizeMode.CUSTOM;
        sprite.customMaterial=this.swordPaletteMaterials.gongsha;
        n.getComponent(UITransform).setContentSize(size,size);
        // Separate visual node, but one attack instance and clock for both layers.
        const extension=this.createCishaExtension(origin,direction);
        const track=this.host.actor()?.skeleton.getCurrent(0);
        const baseSeconds=gongsha?GONGSHA_FX_SECONDS/(track?.timeScale||1):0;
        this.gongshaFx.push({node:n,age:0,duration:Math.max(baseSeconds,cisha?CISHA_EXTENSION.duration:0),sprite,frame:0,gongsha,cisha,direction:directionIndex,extension,aimDirection:Object.freeze({...direction}),attackOrigin:Object.freeze({...origin}),groundY:origin.y*this.pixelsPerWorld});
        if(isHeroAttack(track?.animation.name)&&track?.next)track.next.delay=Math.max(track.next.delay,Math.max(gongsha?GONGSHA_FX_SECONDS:0,cisha?CISHA_EXTENSION.duration:0));
        this.syncGongshaFx();
    }

    updateGongshaFx(dt:number){
        this.gongshaFx=this.gongshaFx.filter(f=>{
            f.age+=dt;
            const waitingForRelease=f.cisha&&!f.extension.launch&&(this.host.hero().castPhase==='windup'||f.extension.released);
            if((f.age>=f.duration&&!waitingForRelease)||this.host.hero().hp<=0){f.extension.node.destroy();f.node.destroy();return false;}
            return true;
        });
    }

    clearGongshaFx(){for(const f of this.gongshaFx){f.extension.node.destroy();f.node.destroy();}this.gongshaFx=[];}
    private createCishaExtension(origin:Point,direction:Point){
        const size=CISHA_EXTENSION.nativeCellSize*CISHA_EXTENSION.displayScale/CISHA_EXTENSION.sourcePixelsPerWorld*this.pixelsPerWorld;
        const factor=sceneEffectDensity(this.host.displayScale());
        const node=this.host.createNode('CishaExtensionLight',origin.x*this.pixelsPerWorld,origin.y*this.pixelsPerWorld+SWORD_CAST_HEIGHT*factor,size,size);
        const orientation=swordOrientation(direction);node.setScale(orientation.mirror*factor,factor,1);node.angle=orientation.angle;
        const directionIndex=orientation.mirror<0?6:2;
        node.addComponent(UIOpacity).opacity=0;node.active=false;
        const sprite=node.addComponent(Sprite);sprite.spriteFrame=this.cishaExtensionFrames[0];sprite.sizeMode=Sprite.SizeMode.CUSTOM;
        sprite.customMaterial=this.swordPaletteMaterials.cisha;
        node.getComponent(UITransform).setContentSize(size,size);return {node,sprite,frame:0,direction:directionIndex};
    }

    spawnLiehuoFx(origin:Point,direction:Point){
        const size=LIEHUO_LIGHT.nativeCellSize;
        const heroScale=this.host.displayScale(),factor=swordNativeScale(heroScale);
        const n=this.host.createNode('LiehuoSwordFlame',origin.x*this.pixelsPerWorld,origin.y*this.pixelsPerWorld+SWORD_CAST_HEIGHT*sceneEffectDensity(heroScale),size,size);
        const orientation=swordOrientation(direction);n.setScale(orientation.mirror*factor,factor,1);n.angle=orientation.angle;
        n.getComponent(UITransform).setAnchorPoint(LIEHUO_LIGHT.originX/size,1-LIEHUO_LIGHT.originY/size);
        n.addComponent(UIOpacity);const sprite=n.addComponent(Sprite);sprite.trim=false;sprite.spriteFrame=this.liehuoFrames[0];sprite.sizeMode=Sprite.SizeMode.CUSTOM;
        n.getComponent(UITransform).setContentSize(size,size);
        this.liehuoFx.push({node:n,age:0,duration:LIEHUO_FX_SECONDS,sprite,frame:0,groundY:origin.y*this.pixelsPerWorld});
        const track=this.host.actor()?.skeleton.getCurrent(0);
        if(isHeroAttack(track?.animation.name)&&track?.next)track.next.delay=Math.max(track.next.delay,LIEHUO_FX_SECONDS);
    }

    updateLiehuoFx(dt:number){
        this.liehuoFx=this.liehuoFx.filter(f=>{
            f.age+=dt;if(f.age>=f.duration||this.host.hero().hp<=0){f.node.destroy();return false;}
            const sample=liehuoSample(f.age);
            if(sample.frame!==f.frame){f.frame=sample.frame;f.sprite.spriteFrame=this.liehuoFrames[f.frame];}
            f.node.getComponent(UIOpacity).opacity=sample.opacity;return true;
        });
    }

    clearLiehuoFx(){for(const f of this.liehuoFx)f.node.destroy();this.liehuoFx=[];}
    spawnSwordFx(ability:PreparedSwordAbility,origin:Point,direction:Point){
        const {bank,mirror}=kaitianFacing(direction);
        const orientation=ability==='kaitian'?{mirror,angle:0}:swordOrientation(direction);
        const factor=swordNativeScale(this.host.displayScale());
        for(const layer of SWORD_SKILL_LAYERS[ability]){
            const {cell,startSlot}=SWORD_LAYERS[layer],groundY=origin.y*this.pixelsPerWorld;
            const node=this.host.createNode(layer,origin.x*this.pixelsPerWorld,groundY,cell,cell);
            const anchor=swordLayerAnchor(layer,0,bank);
            node.setScale(orientation.mirror*factor,factor,1);node.angle=orientation.angle;
            node.getComponent(UITransform).setAnchorPoint(anchor.x,anchor.y);
            node.addComponent(UIOpacity);
            const sprite=node.addComponent(Sprite);sprite.trim=false;
            sprite.spriteFrame=this.swordFrames[layer][swordTile(layer,0,bank)];sprite.sizeMode=Sprite.SizeMode.CUSTOM;
            if(ability==='kaitian'){
                // The catalog draws both Magic5 layers as additive light, including their overlap.
                const light=sprite as Sprite&{_srcBlendFactor:gfx.BlendFactor;_dstBlendFactor:gfx.BlendFactor;_updateBlendFunc:()=>void};
                light._srcBlendFactor=gfx.BlendFactor.SRC_ALPHA;light._dstBlendFactor=gfx.BlendFactor.ONE;light._updateBlendFunc();
            }
            node.getComponent(UITransform).setContentSize(cell,cell);node.active=startSlot===0;
            this.swordFx.push({node,sprite,layer,bank,groundY,age:0,duration:swordLayerSeconds(layer),frame:0});
        }
    }

    updateSwordFx(dt:number){
        this.swordFx=this.swordFx.filter(f=>{
            if(f.layer!=='kaitian-long-blade')f.age+=dt;
            if(this.host.hero().hp<=0||f.age+1e-9>=f.duration){f.node.destroy();return false;}
            if(f.layer==='kaitian-long-blade')return true;
            const sample=swordLayerSample(f.layer,f.age);
            f.node.active=sample.active;
            if(sample.frame!==f.frame){
                f.frame=sample.frame;
                f.sprite.spriteFrame=this.swordFrames[f.layer][swordTile(f.layer,f.frame,f.bank)];
                const anchor=swordLayerAnchor(f.layer,f.frame,f.bank);
                f.node.getComponent(UITransform).setAnchorPoint(anchor.x,anchor.y);
            }
            f.node.getComponent(UIOpacity).opacity=sample.opacity;return true;
        });
    }

    clearSwordFx(){for(const f of this.swordFx)f.node.destroy();this.swordFx=[];}
}
