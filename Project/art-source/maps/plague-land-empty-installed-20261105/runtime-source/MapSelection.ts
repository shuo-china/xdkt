import { MapCatalogData, MapDefinition, mapUrl } from './MapCatalog';
import { PauseController } from './ProjectUIState';

/** A single map chooser for field maps, safe towns, and the retained test arena. */
export class MapSelection {
    private root:HTMLDivElement; private button:HTMLButtonElement; private dialog:HTMLDialogElement;
    private timer:ReturnType<typeof setInterval>;
    constructor(private game:any,private catalog:MapCatalogData,private current:MapDefinition,private pause:PauseController){
        this.root=document.createElement('div');this.root.id='project-map-selection';
        this.root.style.cssText=`position:fixed;left:max(10px,calc(50vw - 28.125vh + 10px));top:${current.mode==='safe'?142:96}px;z-index:79;font:14px sans-serif`;
        this.button=document.createElement('button');this.button.textContent='地图 · '+current.name;this.button.setAttribute('aria-haspopup','dialog');
        this.button.style.cssText='background:#263c2eed;border:1px solid #8a9a66;border-radius:7px;color:#f5e8bc;padding:9px 12px';
        this.button.onclick=()=>this.open();this.root.append(this.button);document.body.append(this.root);
        this.dialog=document.createElement('dialog');this.dialog.id='project-map-dialog';this.dialog.setAttribute('aria-label','选择地图');
        this.dialog.style.cssText='box-sizing:border-box;width:min(430px,calc(100vw - 28px));max-height:85dvh;overflow:auto;padding:20px;background:#20362e;border:1px solid #a2ad7d;border-radius:12px;color:#f5edcf;font:16px/1.6 sans-serif';
        const head=document.createElement('div');head.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:12px';
        const title=document.createElement('strong');title.textContent='选择地图';head.append(title);
        const close=document.createElement('button');close.textContent='返回';close.onclick=()=>this.close();head.append(close);this.dialog.append(head);
        for(const map of catalog.maps){
            const link=document.createElement('a');link.href=mapUrl(catalog,map.id,window.location.href);link.dataset.mapId=map.id;
            link.style.cssText='display:block;color:#f5e8bc;text-decoration:none;padding:12px;margin-top:12px;border:1px solid #65785a;border-radius:8px;background:#2b4334';
            const name=document.createElement('strong');name.textContent=map.name+(map.id===current.id?' · 当前':'');
            const description=document.createElement('span');description.textContent=map.description;description.style.cssText='display:block;color:#bdcbb2;font-size:14px';
            link.append(name,description);
            if(map.id===current.id){link.setAttribute('aria-current','page');link.onclick=e=>{e.preventDefault();this.close();};}
            this.dialog.append(link);
        }
        this.dialog.addEventListener('cancel',e=>{e.preventDefault();this.close();});
        for(const node of [this.root,this.dialog])for(const event of ['pointerdown','pointerup','pointermove','touchstart','touchmove','touchend'])node.addEventListener(event,e=>e.stopPropagation());
        for(const event of ['keydown','keyup'])this.dialog.addEventListener(event,e=>e.stopPropagation());
        document.body.append(this.dialog);
        this.timer=setInterval(()=>{this.root.hidden=this.pause.active&&!this.dialog.open;},100);
    }
    open(){
        if(this.dialog.open||this.pause.active)return;
        this.pause.set('map-selection',true);this.dialog.showModal();
    }
    close(){
        this.dialog.close();this.pause.set('map-selection',false);
        document.getElementById('GameCanvas')?.focus();
    }
    destroy(){clearInterval(this.timer);this.dialog.remove();this.root.remove();this.pause.set('map-selection',false);}
}
