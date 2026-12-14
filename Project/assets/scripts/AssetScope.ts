import { Asset, AssetManager, resources } from 'cc';

/** Own the dynamic references used by one scene, window or panel. */
export class AssetScope {
    private entries=new Map<string,{ready:Promise<Asset>;asset?:Asset}>();
    private closed=false;
    get isClosed(){return this.closed;}

    load<T extends Asset>(path:string,type:new(...args:any[])=>T,bundle:AssetManager.Bundle=resources):Promise<T>{
        if(this.closed)return Promise.reject(new Error('Resource owner closed'));
        const existing=this.entries.get(path);
        if(existing)return existing.ready as Promise<T>;
        const entry:{ready:Promise<T>;asset?:T}={ready:null};
        this.entries.set(path,entry);
        entry.ready=new Promise<T>((resolve,reject)=>bundle.load(path,type,(error,asset)=>{
            if(error||!asset){
                if(this.entries.get(path)===entry)this.entries.delete(path);
                reject(error||new Error('Missing resource '+path));return;
            }
            asset.addRef();
            if(this.entries.get(path)===entry)entry.asset=asset;
            else asset.decRef();
            resolve(asset);
        }));
        return entry.ready;
    }
    retain(paths:ReadonlySet<string>){
        for(const [path,entry] of this.entries)if(!paths.has(path)){
            this.entries.delete(path);entry.asset?.decRef();
        }
    }
    close(){
        this.closed=true;
        for(const entry of this.entries.values())entry.asset?.decRef();
        this.entries.clear();
    }
}
