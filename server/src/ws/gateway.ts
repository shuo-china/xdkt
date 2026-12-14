import {transactionHealth} from '../db';
import type {WebSocket, RawData} from 'ws';
import {monitorEventLoopDelay} from 'node:perf_hooks';
import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import os from 'node:os';
import {decodeV2,PROTOCOL,RULESET} from '../../../Project/assets/scripts/core/ProtocolV2';

export function readFrame(raw:RawData):unknown {
    const data=Buffer.isBuffer(raw)?raw:Array.isArray(raw)?Buffer.concat(raw):new Uint8Array(raw);
    const envelope=decodeV2(data);
    if(envelope.time) throw new Error('Unexpected client timestamp');
    return envelope.message;
}
interface Hello {type:string;token:string;clientVersion:string;platform:string;protocol:number;rules:string}
let handshakes=0;
export function authenticateSocket(ws:WebSocket):Promise<Hello|null>{
    if(handshakes>=128){ws.close(1013,'BUSY');return Promise.resolve(null);}
    handshakes++;
    return new Promise(resolve=>{
        const timer=setTimeout(()=>finish(null),5000);
        const closed=()=>finish(null);
        function finish(data:Hello|null){
            clearTimeout(timer);ws.off('close',closed);ws.off('message',receive);
            handshakes--;resolve(data);
        }
        function receive(raw:RawData,isBinary:boolean) {
            try{
                if(!isBinary||!(raw instanceof Uint8Array)||raw.length>4096)return finish(null);
                const m=readFrame(raw) as Hello;
                if(m?.type!=='auth'||m.protocol!==PROTOCOL||typeof m.token!=='string'||typeof m.clientVersion!=='string')return finish(null);
                finish(m);
            }catch {finish(null);}
        }
        ws.once('close',closed);ws.once('message',receive);
    });
}
export {RULESET};
const delay=monitorEventLoopDelay({resolution:5});
let lastNetworkAt=0,networkBps=0;
let previous=os.cpus();
const tickets=new Map<string,number>();
let queueAge=0;
export function recordQueue(age:number){queueAge=Math.max(queueAge,age);}
let pendingBytes=0,high=0,low=0,congested=false,permits=0;
export const systemMetrics={wireBps:0,source:'estimated',sendWaitMs:0,dbWaitMs:0,dbWaiting:0,dbRetries:0,cpuPercent:0,freeMiB:0,p95Ms:0,rssMiB:0,queued:0,overloaded:false};
export function recordWire(bytes:number){pendingBytes+=bytes;}
export function admit(ticket?:string){
    if(!congested&&!tickets.size)return null;
    if(!ticket||!tickets.has(ticket)){
        if(tickets.size>=2048)return {retryMs:4000,ticket:''};
        ticket=randomUUID();
    }
    tickets.set(ticket,Date.now()+12000);
    if(!congested && permits>0 && [...tickets.keys()].slice(0,permits).includes(ticket)){
        permits--;tickets.delete(ticket);return null;
    }
    return {ticket,retryMs:2200+Math.floor(Math.random()*500)};
}
export function monitor(){
    pendingBytes=0;lastNetworkAt=0;networkBps=0;
    delay.enable();
    const nic=process.env.GAME_EGRESS_INTERFACE;
    const child=process.platform==='win32'&&nic?spawn('powershell.exe',['-NoProfile','-NonInteractive','-Command',
        '$last=$null;while($true){$n=(Get-NetAdapterStatistics -Name $env:GAME_EGRESS_INTERFACE -ErrorAction Stop).SentBytes;$t=[DateTime]::UtcNow;if($last -ne $null){[long](($n-$last)*8/($t-$prev).TotalSeconds)};$last=$n;$prev=$t;Start-Sleep -Seconds 1}'],
        {windowsHide:true,stdio:['ignore','pipe','ignore']}):undefined;
    child?.on('error',()=>{lastNetworkAt=0;});
    let line='';
    child?.stdout?.on('data',data=>{
        line+=String(data);
        let i;
        while((i=line.indexOf('\n'))>=0){const n=Number(line.slice(0,i));line=line.slice(i+1);if(n>=0){networkBps=n;lastNetworkAt=Date.now();}}
    });
    let then=Date.now();
    const timer=setInterval(()=>{
        const now=Date.now(),actual=now-lastNetworkAt<3500;
        const wireBps=actual?networkBps:Math.round(pendingBytes*8000/Math.max(1,now-then));
        then=now;pendingBytes=0;
        const cpus=os.cpus();let all=0,idle=0;
        cpus.forEach(({times},i)=>{
            const old=previous[i]?.times??times;
            idle+=times.idle-old.idle;
            for(const k of Object.keys(times) as (keyof typeof times)[])all+=times[k]-old[k];
        });previous=cpus;
        const p95Ms=Number((delay.percentile(95)/1e6).toFixed(2));delay.reset();
        for(const [k,expires] of tickets)if(expires<now)tickets.delete(k);
        const cpuPercent=Math.round((1-idle/Math.max(all,1))*100);
        const freeMiB=Math.round(os.freemem()/1048576);
        const dbWaitMs=now-transactionHealth.at<3000?Math.round(transactionHealth.sampleMs):0;
        const sendWaitMs=queueAge;queueAge=0;
        const pressure=sendWaitMs>310||transactionHealth.waiting>24||dbWaitMs>100||p95Ms>45||cpuPercent>90||freeMiB<750;
        // A burst of completed logins alone must not keep admissions closed on an idle server.
        const stressed=pressure||wireBps>1950000;
        high=stressed?high+1:0;
        low=!stressed&&wireBps<1700000&&p95Ms<32&&freeMiB>950?low+1:0;
        if(high>=6)congested=true;
        if(low>=3)congested=false;
        permits=congested?0:Math.min(20,permits+5);
        Object.assign(systemMetrics,{wireBps,source:actual?'nic':'estimated',cpuPercent,sendWaitMs,dbWaitMs,dbWaiting:transactionHealth.waiting,dbRetries:transactionHealth.retries,
            freeMiB:Math.round(os.freemem()/1048576),rssMiB:Math.round(process.memoryUsage().rss/1048576),
            p95Ms,queued:tickets.size,overloaded:congested});
    },1000);
    timer.unref();
    return ()=>{clearInterval(timer);child?.kill();delay.disable();tickets.clear();congested=false;high=low=0;};
}
