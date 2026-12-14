interface ActorRoot {
    position:{x:number;y:number};
    setPosition(x:number,y:number):void;
    depth?:number;
}

// Both nodes stay centered on their own avatar, even when other players stand nearby.
export const REMOTE_NAME_GAP = 18;
export function remoteNameY(anchor:number, ratio:number, field:boolean) {
    return field ? anchor + 8 * ratio + REMOTE_NAME_GAP : anchor + 10 * ratio;
}

export class RemoteActorManager {
    depthChanged=false;
    position(root:ActorRoot,x:number,y:number){
        if(x===root.position.x&&y===root.position.y&&root.depth===y)return;
        if(root.depth!==y)this.depthChanged=true;
        root.setPosition(x,y);
        root.depth=y;
    }
    clear(){this.depthChanged=true;}
}
