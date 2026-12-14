import { resources, sp } from 'cc';

export interface MonsterLease { readonly ready:Promise<sp.SkeletonData>; release():void; }
interface Entry { path:string; users:number; asset?:sp.SkeletonData; ready:Promise<sp.SkeletonData>; resolve:(a:sp.SkeletonData)=>void; reject:(e:Error)=>void; state:'queued'|'loading'|'ready'|'failed'; }
/** Shared across game instances/scenes. One owning addRef per cached root, never force-release.
 * Consumers must detach Skeleton.skeletonData BEFORE releasing the last lease.
 * Cocos ref-counted dependency release preserves textures used by other skeleton roots.
 * Serial loading bounds rapid navigation to one in-flight decode; abandoned queue entries skip I/O.
 */
const entries=new Map<string,Entry>();
const queue:Entry[]=[];
let loading=false;
function retire(e:Entry){
    if(e.users||e.state!=='ready')return;
    if(entries.get(e.path)===e)entries.delete(e.path);
    const asset=e.asset;e.asset=undefined;
    // decRef uses Cocos' deferred, dependency-aware release (not releaseAsset(force)).
    asset?.decRef();
}
function pump(){
    if(loading)return;
    const e=queue.shift();if(!e)return;
    if(!e.users){if(entries.get(e.path)===e)entries.delete(e.path);e.state='failed';e.reject(new Error('Monster request cancelled'));pump();return;}
    loading=true;e.state='loading';
    resources.load(e.path,sp.SkeletonData,(error,asset)=>{
        loading=false;
        if(error||!asset){e.state='failed';if(entries.get(e.path)===e)entries.delete(e.path);e.reject(error||new Error('Missing monster asset: '+e.path));}
        else {asset.addRef();e.asset=asset;e.state='ready';e.resolve(asset);retire(e);}
        pump();
    });
}
export function acquireMonster(path:string):MonsterLease {
    let e=entries.get(path);
    if(!e){
        let resolve!:(a:sp.SkeletonData)=>void,reject!:(e:Error)=>void;
        const ready=new Promise<sp.SkeletonData>((yes,no)=>{resolve=yes;reject=no;});
        e={path,users:0,ready,resolve,reject,state:'queued'};entries.set(path,e);queue.push(e);
    }
    e.users++;
    const entry=e;let released=false;
    const lease={ready:entry.ready,release(){if(released)return;released=true;entry.users--;retire(entry);}};
    pump();return lease;
}
export function monsterLeaseSnapshot(){return Array.from(entries.values()).map(e=>({path:e.path,users:e.users,state:e.state,refCount:e.asset?.refCount}));}
