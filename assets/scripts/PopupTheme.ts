export const POPUP_THEME = {
    paper: '#efe3d5', title: '#643011', ink: '#613718', warning: '#b02719', shadeAlpha: 140,
    card: 'art/npc-modal-reference-card-20261115/card-corners/spriteFrame',
    close: 'art/membership-first-faithful-20261115/reference-atlas/spriteFrame',
    buttons: { primary: 'art/equipment-detail-actions-20261105/button-blue/spriteFrame',
        danger: 'art/equipment-detail-actions-20261105/button-red/spriteFrame' },
    caption: '#fff6da', outlines: {primary:'#17435f', secondary:'#664324', danger:'#642616'},
    resourceFrame: 92, resourceIcon: 58, resourceGap: 16, groupGap: 32,
    shopPurchaseScale: .90,
    shopPurchaseCaptionY: 3, // Center the lettering on the blue face above its bottom shadow.
};
export type ActionRole = keyof typeof POPUP_THEME.outlines;
export type ResourceDisplay = {kind:'cost'; amount:number|null; owned:number|null} | {kind:'reward'; amount:number|null};
export function resourceDisplay(value:ResourceDisplay, grouped=false){
    const number=(amount:number|null)=>amount==null?'—':grouped?amount.toLocaleString('en-US'):String(amount);
    return {text:value.kind==='cost'?number(value.amount)+'/'+number(value.owned):number(value.amount),
        insufficient:value.kind==='cost'&&value.amount!=null&&value.owned!=null&&value.owned<value.amount};
}

export const MAP_DIALOG_STYLE=`
            #project-map-dialog::backdrop{background:rgba(25,18,12,${POPUP_THEME.shadeAlpha/255})}
            #project-map-dialog .modal-map-panel{position:relative;box-sizing:border-box;border:solid transparent;border-width:72px 30px 36px;border-image:var(--modal-panel) 234 298 284 298 fill / 72px 30px 36px / 0 stretch;background:transparent;background-clip:padding-box;border-radius:24px}
            #project-map-dialog .modal-map-title{position:absolute;left:0;right:0;top:-51px;text-align:center;font-size:22px;color:${POPUP_THEME.ink};line-height:32px}
            #project-map-dialog .modal-map-list{max-height:calc(100dvh - 270px);min-height:100px;overflow:auto;overscroll-behavior:contain;scrollbar-color:#efc268 #735032;padding:2px 5px 8px}
            #project-map-dialog .modal-map-close{position:absolute;bottom:-102px;left:50%;transform:translateX(-50%);width:52px;height:52px;cursor:pointer;padding:0;border:0;border-radius:50%;background:var(--modal-close) -179.59px -719.33px / 410.22px 888.81px no-repeat;color:transparent;font-size:0;transition:transform .08s}
            #project-map-dialog .modal-map-close:active{transform:translateX(-50%) scale(.9)}
            #project-map-dialog .modal-map-close:focus-visible{outline:3px solid #fff1a5;outline-offset:-6px}
        `;
