import { unpackPlayerSave } from './core/PlayerSaveStorage';
import { formatCurrencyAmount } from './core/CurrencyFormat';
import { restoredWalletExperience, WarriorProgression, wholeWalletExperience } from './core/WarriorProgression';

export const ECONOMY_RECORD='project.economy.v1';
export type ChooseRole=(heading:string,message:string,options:string[])=>Promise<number>;

export function roleFields(raw:string):[string,string,string,string]{
    const data=JSON.parse(unpackPlayerSave(raw).records[ECONOMY_RECORD]);
    const progress=new WarriorProgression();progress.setTotal(wholeWalletExperience(restoredWalletExperience(data)));
    return ['Lv.'+progress.level, String(data.vip), formatCurrencyAmount(data.gold), formatCurrencyAmount(data.yuanbao)];
}
export function prettyTime(ms:number):string{
    return ms?new Date(ms).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}):'—';
}

function element<K extends keyof HTMLElementTagNameMap>(tag:K,text=''){
    const node=document.createElement(tag);node.textContent=text;return node;
}

/** The same gold frame is available before Creator starts and inside the settings overlay. */
export const chooseRole:ChooseRole=(title,message,options)=>new Promise(resolve=>{
    const oldFocus=document.activeElement as HTMLElement;
    const shade=element('div');shade.className='cloud-role-shade';
    const panel=element('section');panel.className='cloud-role-panel';
    panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');
    const heading=element('h2',title);heading.id='cloud-role-heading';
    panel.setAttribute('aria-labelledby',heading.id);
    const body=element('div');body.className='receipt-body';
    const actions=element('div');actions.className='receipt-actions';
    const back=options.length-1;
    function finish(i:number){
        window.removeEventListener('keydown',key,true);shade.remove();oldFocus?.focus?.();resolve(i);
    }
    function key(e:KeyboardEvent){
        e.stopImmediatePropagation();
        if(e.key==='Escape'){e.preventDefault();finish(back);return;}
        if(e.key!=='Tab')return;
        const focusable=Array.from(panel.querySelectorAll<HTMLElement>('button:not(:disabled),input'));
        const first=focusable[0],last=focusable[focusable.length-1];
        if(!first)return;
        if(e.shiftKey&&(document.activeElement===first||document.activeElement===panel)){e.preventDefault();last.focus();}
        else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
    }
    function action(text:string,run:()=>void,secondary=false){
        const btn=element('button',text);btn.type='button';btn.className=secondary?'receipt-secondary':'receipt-primary';
        btn.onclick=run;actions.append(btn);return btn;
    }
    options.forEach((caption,i)=>action(caption,()=>finish(i),i>0));
    if(message)body.append(element('p',message));
    const close=element('button');close.type='button';close.className='receipt-close';close.setAttribute('aria-label','关闭');close.onclick=()=>finish(back);
    panel.append(heading,body,actions,close);shade.append(panel);document.body.append(shade);
    panel.tabIndex=-1;window.addEventListener('keydown',key,true);panel.focus();
});

/** Non-dismissable notice that the owner closes once the condition clears. */
export function showConnectionNotice(title:string,message:string,retryCaption:string,retry:()=>Promise<unknown>):{close():void}{
    const oldFocus=document.activeElement as HTMLElement;
    const shade=element('div');shade.className='cloud-role-shade';shade.dataset.notice='connection';
    const panel=element('section');panel.className='cloud-role-panel';
    panel.setAttribute('role','alertdialog');panel.setAttribute('aria-modal','true');
    const heading=element('h2',title);heading.id='cloud-connection-heading';
    panel.setAttribute('aria-labelledby',heading.id);
    const body=element('div');body.className='receipt-body';body.append(element('p',message));
    const actions=element('div');actions.className='receipt-actions';
    const btn=element('button',retryCaption);btn.type='button';btn.className='receipt-primary';
    btn.onclick=()=>{
        if(btn.disabled)return;
        btn.disabled=true;btn.textContent='正在重连…';
        void retry().catch(()=>{}).finally(()=>{btn.disabled=false;btn.textContent=retryCaption;});
    };
    actions.append(btn);
    // Swallow keys so play stays paused; Escape must not dismiss.
    const key=(e:KeyboardEvent)=>{if(e.key!=='Tab'&&e.key!=='Enter'&&e.key!==' '){e.stopImmediatePropagation();e.preventDefault();}};
    panel.append(heading,body,actions);shade.append(panel);document.body.append(shade);
    panel.tabIndex=-1;window.addEventListener('keydown',key,true);panel.focus();
    let closed=false;
    return {close(){
        if(closed)return;closed=true;
        window.removeEventListener('keydown',key,true);shade.remove();oldFocus?.focus?.();
    }};
}
