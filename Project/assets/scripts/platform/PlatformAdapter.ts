export type PlatformId='taptap_mini'|'wechat_mini'|'douyin_mini'|'dev';
interface Host {
    login?:Function; connectSocket?:(params:{url:string;complete:()=>void})=>any;
    getStorageSync?:(key:string)=>unknown;setStorageSync?:(key:string,value:string)=>void;
    getSystemInfoSync?:()=>Record<string,unknown>;
    [method:string]:any;
}
export interface PlatformLifecycle {
    show: (container: boolean) => void;
    hide: () => void;
    online: () => void;
    offline?: () => void;
    memoryWarning?:()=>void;
}
export interface PlatformAdapter {
    subscribe(handlers: PlatformLifecycle): () => void;
    isOnline(): boolean;
    isHidden(): boolean;
    readonly id:PlatformId;
    readonly api:Host|undefined;
    readonly mini:boolean;
    connect(url:string):WebSocket;
    read(key:string):string|null;
    write(key:string,value:string):void;
    info():Record<string,unknown>;
}
const registry:Array<[PlatformId,string]>=[['taptap_mini','tap'],['douyin_mini','tt'],['wechat_mini','wx']];
export function platformAdapter():PlatformAdapter {
    const env=globalThis as unknown as Record<string,Host>;
    const found=registry.find(([,name])=>typeof env[name]?.login==='function');
    const id=found?.[0]??'dev';
    const api=found?env[found[1]]:undefined;
    const mini=id==='wechat_mini'||id==='douyin_mini';
    return {
        id, api, mini,
        isOnline: () => mini || typeof navigator === 'undefined' || navigator.onLine !== false,
        isHidden: () => !mini && typeof document !== 'undefined' && document.visibilityState === 'hidden',
        subscribe(handlers) {
            const detach: Array<() => void> = [];
            let active = true;
            const listen = (target: EventTarget, name: string, fn: () => void) => {
                if (!target?.addEventListener) return;
                target.addEventListener(name, fn);
                detach.push(() => target.removeEventListener(name, fn));
            };
            if (!mini && typeof window !== 'undefined') {
                listen(window, 'online', handlers.online);
                if (handlers.offline) listen(window, 'offline', handlers.offline);
                listen(window, 'pagehide', handlers.hide);
                listen(window, 'pageshow', () => handlers.show(false));
                listen(window, 'focus', () => handlers.show(false));
                if (typeof document !== 'undefined') listen(document, 'visibilitychange', () => {
                    if (document.visibilityState === 'hidden') handlers.hide();
                    else if (document.visibilityState === 'visible') handlers.show(false);
                });
            }
            const hook = (name: string, fn: (data: any) => void) => {
                if (!api || typeof api['on' + name] !== 'function') return;
                const callback = (data: unknown) => { if (active) fn(data); };
                try {
                    api['on' + name](callback);
                    detach.push(() => api['off' + name]?.(callback));
                } catch { /* Host may not expose a functional lifecycle API in its simulator. */ }
            };
            if(handlers.memoryWarning)hook('MemoryWarning',handlers.memoryWarning);
            hook('Show', () => handlers.show(true));
            hook('Hide', handlers.hide);
            hook('NetworkStatusChange', status => {
                if (status?.isConnected) handlers.online();
                else if (status?.isConnected === false) handlers.offline?.();
            });
            return () => {
                active = false;
                for (const unsubscribe of detach.splice(0)) {
                    try { unsubscribe(); } catch { /* Ignore hooks retired by the host. */ }
                }
            };
        },
        connect(url){
            if(!mini||!api?.connectSocket)return new WebSocket(url);
            // Providing a callback keeps hosts that also implement Promise overloads in SocketTask mode.
            const task=api.connectSocket({url,complete:()=>{}});
            if(!task?.onOpen||!task?.send)throw Error('SocketTask unavailable');
            const closed=(e:unknown)=>{if(socket.readyState!==3){socket.readyState=3;socket.onclose?.(e);}};
            const socket:any={readyState:0,binaryType:'arraybuffer',
                send(data:ArrayBuffer|string){if(socket.readyState!==1)throw new Error('Socket closed');
                    task.send({data,fail:(error:unknown)=>{
                        if(socket.readyState!==1)return;
                        socket.onerror?.(error);
                        if(socket.readyState===1)socket.close();
                        closed(error);
                    }});},
                close(code=1000,reason=''){if(socket.readyState>=2)return;socket.readyState=2;
                    try{task.close({code,reason,fail:closed});}catch(e){closed(e);}}};
            task.onOpen(()=>{if(socket.readyState===0){socket.readyState=1;socket.onopen?.({});}});
            task.onMessage((event:unknown)=>socket.onmessage?.(event));
            task.onClose(closed);
            task.onError((e:unknown)=>{socket.onerror?.(e);if(socket.readyState<2)socket.close();closed(e);});
            return socket;
        },
        read(key){const v=mini&&api?.getStorageSync?api.getStorageSync(key):globalThis.localStorage?.getItem(key);return typeof v==='string'&&v!==''?v:null;},
        write(key,value){if(mini&&api?.setStorageSync)api.setStorageSync(key,value);else globalThis.localStorage.setItem(key,value);},
        info(){try{return api?.getSystemInfoSync?.()??{};}catch{return {};}}
    };
}
