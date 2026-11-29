import { MapCatalogData, MapDefinition, mapUrl } from './MapCatalog';
import { PauseController } from './ProjectUIState';
import { SpriteFrame, Texture2D } from 'cc';
import { loadUI } from './PopupSkin';
import { MODAL_TEMPLATE_REVISION, MODAL_PAPER_COLOR } from './ModalTemplate';

/** A single map chooser for field maps, safe towns, and the retained test arena. */
export class MapSelection {
    private root:HTMLDivElement; private button:HTMLButtonElement; private dialog:HTMLDialogElement;
    private timer:ReturnType<typeof setInterval>;
    private disposed=false;
    constructor(private game:any,private catalog:MapCatalogData,private current:MapDefinition,private pause:PauseController){
        this.root=document.createElement('div');this.root.id='project-map-selection';
        this.root.style.cssText=`position:fixed;left:max(10px,calc(50vw - 28.125vh + 10px));top:${current.mode==='safe'?142:96}px;z-index:79;font:14px sans-serif`;
        this.button=document.createElement('button');this.button.textContent='地图 · '+current.name;this.button.setAttribute('aria-haspopup','dialog');
        this.button.style.cssText='background:#263c2eed;border:1px solid #8a9a66;border-radius:7px;color:#f5e8bc;padding:9px 12px';
        this.button.onclick=()=>this.open();this.root.append(this.button);document.body.append(this.root);
        this.dialog=document.createElement('dialog');this.dialog.id='project-map-dialog';this.dialog.setAttribute('aria-label','选择地图');
        this.dialog.style.cssText='box-sizing:border-box;width:min(430px,calc(100vw - 28px));max-height:calc(100dvh - 96px);overflow:visible;padding:0;background:transparent;border:0;color:#5b3113;font:bold 16px/1.6 Microsoft YaHei,sans-serif;outline:none';
        this.dialog.dataset.modalTemplate=MODAL_TEMPLATE_REVISION;
        const style=document.createElement('style');style.textContent=`
            #project-map-dialog::backdrop{background:#19120ca6}
            #project-map-dialog .modal-map-panel{position:relative;isolation:isolate;box-sizing:border-box;border:solid transparent;border-width:72px 30px 36px;border-image:var(--modal-panel) 198 83 118 83 fill / 72px 30px 36px / 0 stretch;background:${MODAL_PAPER_COLOR};background-clip:padding-box;border-radius:24px}
            #project-map-dialog .modal-map-panel::before{content:'';position:absolute;inset:-52px -16px -19px;border-radius:10px;background:${MODAL_PAPER_COLOR};z-index:-1;pointer-events:none}
            #project-map-dialog .modal-map-title{position:absolute;left:0;right:0;top:-51px;text-align:center;font-size:22px;color:#5b3113;line-height:32px}
            #project-map-dialog .modal-map-list{max-height:calc(100dvh - 230px);min-height:100px;overflow:auto;overscroll-behavior:contain;scrollbar-color:#efc268 #735032;padding:2px 5px 8px}
            #project-map-dialog .modal-map-close{position:absolute;bottom:-72px;left:50%;transform:translateX(-50%);width:72px;height:72px;cursor:pointer;padding:0;border:0;border-radius:50%;background:var(--modal-close) center/contain no-repeat;color:transparent;font-size:0}
            #project-map-dialog .modal-map-close:focus-visible{outline:3px solid #fff1a5;outline-offset:-6px}
        `;this.dialog.append(style);
        const panel=document.createElement('div');panel.className='modal-map-panel';this.dialog.append(panel);
        const head=document.createElement('div');head.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:12px';
        const title=document.createElement('strong');title.textContent='选择地图';title.className='modal-map-title';head.append(title);panel.append(head);
        const close=document.createElement('button');close.textContent='关闭';close.setAttribute('aria-label','关闭地图选择');close.className='modal-map-close';close.onclick=()=>this.close();panel.append(close);
        const list=document.createElement('div');list.className='modal-map-list';panel.append(list);
        void Promise.all(['panel','close'].map(key=>loadUI('art/'+MODAL_TEMPLATE_REVISION+'/'+key+'/spriteFrame',SpriteFrame))).then(frames=>{
            if(this.disposed)return;
            frames.forEach((frame,i)=>{const image=(frame.texture as Texture2D).image,url=image.nativeUrl||(image.data as HTMLImageElement)?.src;
                if(url)this.dialog.style.setProperty(i?'--modal-close':'--modal-panel','url("'+url+'")');});
        }).catch(()=>{if(!this.disposed){close.style.background='#e44736';close.style.color='#fff2dc';close.style.fontSize='32px';close.textContent='×';}});
        for(const map of catalog.maps){
            const link=document.createElement('a');link.href=mapUrl(catalog,map.id,window.location.href);link.dataset.mapId=map.id;
            link.style.cssText='display:block;color:#5b3113;text-decoration:none;padding:12px;margin-top:10px;border:1px solid #c18c3a;border-radius:9px;background:transparent;min-height:44px;box-sizing:border-box';
            const name=document.createElement('strong');name.textContent=map.name+(map.id===current.id?' · 当前':'');
            const description=document.createElement('span');description.textContent=map.description;description.style.cssText='display:block;color:#805229;font-size:14px;font-weight:normal';
            link.append(name,description);
            if(map.id===current.id){link.setAttribute('aria-current','page');link.onclick=e=>{e.preventDefault();this.close();};}
            list.append(link);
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
    destroy(){this.disposed=true;clearInterval(this.timer);this.dialog.remove();this.root.remove();this.pause.set('map-selection',false);}
}
