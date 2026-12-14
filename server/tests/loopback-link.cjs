// User-mode downlink for loopback QA. TCP byte order is preserved, including on retransmission stalls.
const net = require('node:net');
exports.link = async ({port, rate=0, latency=0, jitter=0, stall=0, seed=739})=>{
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    let clock=0, bytes=0, delivered=0, peak=0, discarded=0;
    const peers=new Set();
    const server=net.createServer(client=>{
        const game=net.connect({host:'127.0.0.1', port});
        peers.add(client);
        let pending=0, ending=false, paused=false;
        const close=()=>{client.destroy();game.destroy();peers.delete(client);};
        for(const socket of [client,game]){socket.setNoDelay(true);socket.on('error',close);}
        client.on('close',close);
        client.pipe(game);
        game.on('end',()=>{ending=true;if(!pending)client.end();});
        let tail=0;
        const queue=[];
        function drain(){
            const now=performance.now();
            while(queue.length && queue[0].at<=now){
                const {data}=queue.shift();
                pending-=data.length;
                if(client.destroyed)discarded+=data.length;
                else {client.write(data); delivered+=data.length;}
            }
            if(paused&&pending<65536){paused=false;game.resume();}
            if(queue.length)setTimeout(drain,Math.max(1,queue[0].at-now));
            else if(ending)client.end();
        }
        game.on('data',data=>{
            const now=performance.now();
            const size=data.length+Math.ceil(data.length/1420)*66;
            bytes+=size;
            clock=Math.max(now,clock)+(rate?size*.008/rate:0);
            tail=Math.max(tail,clock+Math.max(0,latency+jitter*(2*random()-1)))+(random()<stall?120:0);
            peak=Math.max(peak,tail-now);
            pending+=data.length;
            if(pending>262144){game.pause();paused=true;}
            queue.push({at:tail,data});
            if(queue.length===1)setTimeout(drain,Math.max(1,tail-now));
        });
    });
    await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
    return {port:server.address().port, stats(){const out={offered:bytes,delivered,discarded,peakDelayMs:Math.round(peak),backlogMs:Math.round(Math.max(0,clock-performance.now()))};peak=0;return out;},
        close(){for(const s of peers)s.destroy();server.close();}};
};
