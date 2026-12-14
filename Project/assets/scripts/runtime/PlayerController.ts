import type { DemoGame } from '../DemoGame';
import { isPkHealthState, setPkHealthFrame } from '../PkHealthFrame';
import { canAttackPlayer, PK_MODE_HINT, sanitizePkMode, PkNameColor } from '../core/PkRules';
import { OnlineSaveSession } from '../OnlineSaveSession';
import { PkMode } from '../TopHud';
import { view } from 'cc';
import { MapConfig } from '../core/Battle';

export async function renamePlayer(this: DemoGame, name:string){
    if(!(this.cloudSession instanceof OnlineSaveSession))throw new Error('请联网登录后再改名');
    return this.cloudSession.renameRole(name);
}

export function readPkMode(this: DemoGame): PkMode {
    try { return sanitizePkMode(globalThis.localStorage?.getItem('project.pkMode')); } catch { return 'peace'; }
}

export function writePkMode(this: DemoGame, mode: PkMode) {
    if (this.testing) return;
    try { globalThis.localStorage?.setItem('project.pkMode', mode); } catch { /* ignore storage errors */ }
}

export function handlePkModeChanged(this: DemoGame, mode: PkMode) {
    this.writePkMode(mode);
    this.fieldMultiplayer?.setPkMode(mode);
    const locked = this.battle?.lockedRemotePlayer;
    if (locked) {
        const view = this.fieldMultiplayer?.getRemoteView(locked.userId);
        const engage = !!view && !view.dead && view.hp > 0 && canAttackPlayer(mode, view.nameColor);
        if (engage) {
            this.battle.syncRemotePlayerTarget({
                x: view.renderX, y: view.renderY, hp: view.hp, maxHp: view.maxHp, dead: view.dead,
            });
            this.battle.setRemoteEngageEnabled(true);
        } else if (locked.engageEnabled) {
            this.battle.releaseRemoteTargetLock();
        }
    }
    this.messages?.show(this, PK_MODE_HINT[mode]);
    this.updateTargetRing();
}

export function applyLocalPkPoints(this: DemoGame, points: number) {
    const clean = Number.isFinite(points) ? Math.max(0, Math.floor(points)) : 0;
    this.localPkPoints = clean;
    this.refreshPkStatus();
}

export function isTownNpcVisible(this: DemoGame, map:MapConfig,assetId:string){
    return map.scene?.hideTownNpcs!==true||map.scene.visibleTownNpcAssetIds?.includes(assetId)===true;
}

export function applyLocalPkNameColor(this: DemoGame, color:PkNameColor){
    if(this.localPkNameColor!==color){
        this.localPkNameColor=color;
        this.refreshPkStatus();
    }
    if(this.cleanedUp||!this.battle?.hero)return;
    const hv=this.actors.get(this.battle.hero.id);
    if(!hv)return;
    if(hv.health)setPkHealthFrame(hv.health,isPkHealthState(color)?color:null,this.sprites);
}
