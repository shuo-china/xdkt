import {encodeV2} from '../core/ProtocolV2';

type Command='role.action'|'role.set_name'|'save.push';
interface Reply {type:string;reqId?:string;message?:string;errorCode?:string}
interface Waiting {
    family:string;
    resolve:(value:any)=>void;
    reject:(err:Error)=>void;
    timer:ReturnType<typeof setTimeout>;
}
const family={'role.action':'role.action','role.set_name':'role.name','save.push':'save'};
const timeout={'role.action':'WS_ACTION_TIMEOUT','role.set_name':'WS_NAME_TIMEOUT','save.push':'WS_SAVE_TIMEOUT'};

/** A reply can only complete the matching command family on the current socket. */
export class RequestQueue {
    private readonly pending=new Map<string,Waiting>();
    send<T>(ws:WebSocket|null,type:Command,reqId:string,params:Record<string,unknown>):Promise<T>{
        if(!ws||ws.readyState!==1)return Promise.reject(Error('WS_NOT_OPEN'));
        if(this.pending.has(reqId))return Promise.reject(Error('Duplicate pending operation'));
        return new Promise<T>((resolve,reject)=>{
            const timer=setTimeout(()=>{
                this.pending.delete(reqId);reject(Error(timeout[type]));
            },type==='save.push'?4500:5000);
            this.pending.set(reqId,{family:family[type],resolve,reject,timer});
            try{ws.send(encodeV2({...params,type,reqId}).buffer as ArrayBuffer);}
            catch(error){clearTimeout(timer);this.pending.delete(reqId);reject(error);}
        });
    }
    complete(m:Reply){
        const reqId=String(m.reqId??'');
        const task=this.pending.get(reqId);
        if(!task)return;
        const ok=m.type===task.family+'.ack';
        if(!ok&&m.type!==task.family+'.error')return;
        clearTimeout(task.timer);this.pending.delete(reqId);
        if(ok)task.resolve(m);
        else task.reject(Object.assign(Error(m.message||'操作未通过服务端校验'),{
            authoritativeRejection:task.family!=='save',errorCode:m.errorCode
        }));
    }
    close(reason:string){
        for(const task of this.pending.values()){clearTimeout(task.timer);task.reject(Error(reason));}
        this.pending.clear();
    }
}
export class ServerClock {
    private offset:number|null=null;
    time=0;
    get now(){return Date.now()-(this.offset??0);}
    reset(){this.offset=null;this.time=0;}
    accept(stamp:number){
        const d=Date.now()-stamp;
        this.offset=this.offset===null?d:Math.min(d,this.offset+.05);
        this.time=stamp;
    }
}
