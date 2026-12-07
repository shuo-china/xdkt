import { packPlayerSave, PlayerSaveError, SaveStorage, unpackPlayerSave } from './PlayerSaveStorage';
import { saveId } from './TapArchive';
import { formatCurrencyAmount } from './CurrencyFormat';
import { restoredWalletExperience, WarriorProgression, wholeWalletExperience } from './WarriorProgression';

const META='project.cloud.role.v1';
export const ECONOMY_RECORD='project.economy.v1';
export interface Lineage { role:string; clock:Record<string,number>; time:number; accepted?:string[]; }
export interface RoleChoice { raw:string; label:string; savedAt?:number; legacyCloud?:true; }
export interface RestoreComparison { choices:RoleChoice[]; confirm:string; tableLabel?:string; }
export type ChooseRole=(heading:string,message:string,options:string[],comparison?:RestoreComparison,code?:{value:string})=>Promise<number>;

/** Older cloud saves can lack lineage altogether. Never reinterpret a present but invalid lineage. */
export function lacksCloudLineage(raw:string):boolean {
    const snapshot=unpackPlayerSave(raw);
    return snapshot?.version===1&&!Object.prototype.hasOwnProperty.call(snapshot.records,META);
}

export function lineage(raw:string):Lineage {
    const s=unpackPlayerSave(raw);
    const meta=s&&JSON.parse(s.records[META]||'null');
    if(s?.version!==1||!meta||!(/^[a-f0-9]{24}$/).test(meta.role)||!Number.isSafeInteger(meta.time)
        ||(meta.accepted!==undefined&&(!Array.isArray(meta.accepted)||meta.accepted.some(id=>typeof id!=='string'||!(/^[a-f0-9]{24}$/).test(id))))
        ||!meta.clock||typeof meta.clock!=='object'||Array.isArray(meta.clock)||!Object.keys(meta.clock).length
        ||Object.entries(meta.clock).some(([k,v])=>!(/^[a-f0-9]{24}$/).test(k)||!Number.isSafeInteger(v)||Number(v)<1))
        throw new PlayerSaveError('云端角色记录无法校验，请保留原进度。');
    return meta;
}

export function stampRole(records:Record<string,string>,writer:string,others:Lineage[]=[]):void {
    const old:Lineage=JSON.parse(records[META]||'null')||{role:saveId(),clock:{},time:0};
    const clock={...old.clock};
    for(const other of others)for(const [key,n] of Object.entries(other.clock))clock[key]=Math.max(clock[key]||0,n);
    clock[writer]=(clock[writer]||0)+1;
    const accepted=Array.from(new Set([...(old.accepted||[]),...others.flatMap(x=>[x.role,...(x.accepted||[])])])).filter(id=>id!==old.role);
    records[META]=JSON.stringify({role:old.role,clock,time:Date.now(),...(accepted.length?{accepted}:{})});
}

/** Clocks belong to this account. A deliberate choice across two roles acknowledges both branches. */
export function contains(a:Lineage,b:Lineage):boolean {
    return (a.role===b.role||!!a.accepted?.includes(b.role))&&Object.entries(b.clock).every(([id,n])=>(a.clock[id]||0)>=n);
}

export function heads(options:RoleChoice[]):RoleChoice[]{
    const unique=options.filter((v,i)=>options.findIndex(x=>sameVersion(x.raw,v.raw))===i);
    const metas=unique.map(v=>v.legacyCloud?null:lineage(v.raw));
    return unique.filter((_,i)=>!metas[i]||!metas.some((m,j)=>i!==j&&m&&contains(m,metas[i])&&!contains(metas[i],m)));
}
export function sameVersion(a:string,b:string):boolean{
    if(a===b)return true;
    if(!a||!b)return false;
    const x=unpackPlayerSave(a),y=unpackPlayerSave(b);
    return !!x&&!!y&&JSON.stringify(x.records)===JSON.stringify(y.records);
}

export function roleFields(raw:string):[string,string,string,string]{
    const data=JSON.parse(unpackPlayerSave(raw).records[ECONOMY_RECORD]);
    const progress=new WarriorProgression();progress.setTotal(wholeWalletExperience(restoredWalletExperience(data)));
    return ['Lv.'+progress.level, String(data.vip), formatCurrencyAmount(data.gold), formatCurrencyAmount(data.yuanbao)];
}
export function summary(raw:string):string{
    const [level,vip,gold,diamonds]=roleFields(raw);
    return level+' · VIP '+vip+' · 金币 '+gold+' · 钻石 '+diamonds;
}
export function prettyTime(ms:number):string{
    return ms?new Date(ms).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}):'尚无云备份';
}

/** Read only known pre-envelope release keys. Debug/trial keys and preview grants are separate. */
export function legacyRole(storage:SaveStorage,validate:(raw:string)=>void):string|null{
    const economy=storage.getItem(ECONOMY_RECORD);
    if(!economy)return null;
    const records={[ECONOMY_RECORD]:economy};
    for(const key of ['project.inventory.v1','project.combat']){
        const value=storage.getItem(key);if(value!==null)records[key]=value;
    }
    const raw=packPlayerSave(records);
    try{validate(raw);return raw;}catch{return null;}
}

function element<K extends keyof HTMLElementTagNameMap>(tag:K,text=''){
    const node=document.createElement(tag);node.textContent=text;return node;
}

/** The same gold frame is available before Creator starts and inside the settings overlay. */
export const chooseRole:ChooseRole=(title,message,options,comparison,code)=>new Promise(resolve=>{
    const oldFocus=document.activeElement as HTMLElement;
    const shade=element('div');shade.className='cloud-role-shade';
    const panel=element('section');panel.className='cloud-role-panel';
    panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');
    const heading=element('h2',title);heading.id='cloud-role-heading';
    panel.setAttribute('aria-labelledby',heading.id);
    const body=element('div');body.className='receipt-body';
    const actions=element('div');actions.className='receipt-actions';
    const back=comparison?comparison.choices.length:options.length-1;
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
    if(code){
        const input=element('input');
        input.type='text';input.maxLength=100;input.placeholder='原云档编号末六位';
        input.setAttribute('aria-label',input.placeholder);body.append(input);
        const submit=action(options[0],()=>{code.value=input.value.trim();finish(0);});
        submit.disabled=true;input.oninput=()=>{submit.disabled=input.value.trim().length<6;};
        action(options[1],()=>finish(back),true);
    }else if(comparison){
        const {choices}=comparison;
        const multiple=choices.length>1;
        let selected=multiple?-1:0;
        const submit=action(comparison.confirm,()=>{if(selected>=0)finish(selected);});
        submit.disabled=selected<0;
        const scroll=element('div');scroll.className='receipt-compare';
        const table=element('table');
        table.setAttribute('aria-label',comparison.tableLabel||(multiple?'可选云备份':'云端备份详情'));
        if(multiple){
            const header=table.createTHead().insertRow();header.append(element('th','备份'));
            choices.forEach((choice,i)=>{
                const th=element('th'),label=element('label'),radio=element('input');
                radio.type='radio';radio.name='save-candidate';
                radio.setAttribute('aria-label',choice.label+'，'+summary(choice.raw));
                radio.onchange=()=>{selected=i;submit.disabled=false;};
                label.append(radio,element('span',choice.label));th.append(label);header.append(th);
            });
        }
        const fields=choices.map(choice=>[...roleFields(choice.raw),choice.savedAt?prettyTime(choice.savedAt):'—']);
        const rows=table.createTBody();
        ['等级','VIP','金币','钻石','备份时间'].forEach((name,i)=>{
            const row=rows.insertRow();row.append(element('th',name));
            if(new Set(fields.map(column=>column[i])).size>1)row.className='receipt-difference';
            fields.forEach(column=>row.append(element('td',column[i])));
        });
        scroll.append(table);body.append(scroll);
        action(options[back],()=>finish(back),true);
    }else options.forEach((caption,i)=>action(caption,()=>finish(i),i>0));
    if(message)body.append(element('p',message));
    const close=element('button');close.type='button';close.className='receipt-close';close.setAttribute('aria-label','关闭');close.onclick=()=>finish(back);
    panel.append(heading,body,actions,close);shade.append(panel);document.body.append(shade);
    panel.tabIndex=-1;window.addEventListener('keydown',key,true);panel.focus();
});
