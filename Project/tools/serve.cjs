const http=require('node:http');
const net=require('node:net');
const fs=require('node:fs');
const path=require('node:path');
const zlib=require('node:zlib');
const {pipeline}=require('node:stream');
const build=path.resolve(__dirname,'../build');
const releases=path.resolve(process.env.DEMO_RELEASES_ROOT||path.join(build,'mobile-web'));
const testBuild=process.argv.includes('--test');
const buildRoot=testBuild?path.join(build,'web-desktop'):process.env.DEMO_BUILD_ROOT;
const port=Number(process.env.PORT??(testBuild?9401:9400)),host=process.env.HOST||'127.0.0.1';
const gameServerOrigin=new URL(process.env.GAME_SERVER_ORIGIN||'http://127.0.0.1:9500');
function proxyApiRequest(req,res){
    const upstream=http.request({
        hostname:gameServerOrigin.hostname,
        port:Number(gameServerOrigin.port||80),
        path:req.url,
        method:req.method,
        headers:{...req.headers,host:gameServerOrigin.host,'x-forwarded-for':req.socket.remoteAddress||'127.0.0.1'}
    },upRes=>{
        res.writeHead(upRes.statusCode||502,upRes.headers);
        pipeline(upRes,res,()=>{});
    });
    upstream.on('error',()=>{
        if(!res.headersSent)res.writeHead(502,{'Content-Type':'application/json; charset=utf-8'});
        res.end(JSON.stringify({ok:false,errorCode:'BAD_GATEWAY',message:'游戏后端服务未启动 (127.0.0.1:9500)'}));
    });
    pipeline(req,upstream,()=>{});
}
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.json':'application/json','.css':'text/css',
    '.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.gif':'image/gif','.wasm':'application/wasm','.wav':'audio/wav',
    '.mp3':'audio/mpeg','.ttf':'font/ttf','.ico':'image/x-icon','.svg':'image/svg+xml'};
const aliasCache=new Map();
function readAlias(root,relPath){
    let cached=aliasCache.get(root);
    if(cached===undefined){
        const manifest=path.join(root,'content-routes.json');
        cached=fs.existsSync(manifest)?(JSON.parse(fs.readFileSync(manifest,'utf8')).aliases||null):null;
        aliasCache.set(root,cached);
    }
    return cached?cached[relPath]:null;
}
function current(){
    if(process.env.DEMO_RELEASE)return process.env.DEMO_RELEASE;
    try{return JSON.parse(fs.readFileSync(path.join(releases,'current.json'),'utf8')).release;}
    catch(error){if(error.code==='ENOENT')return null;throw error;}
}
function accepted(value){
    const weights=new Map();
    for(const entry of (value||'').split(',')){
        const [name,q]=entry.trim().toLowerCase().split(/\s*;\s*q=/);
        weights.set(name,q===undefined?1:Number(q));
    }
    const q=name=>weights.get(name)??weights.get('*')??0;
    return q('br')>0&&q('br')>=q('gzip')?'br':q('gzip')>0?'gzip':null;
}
const server=http.createServer((req,res)=>{
    if(req.url==='/__demo_health'){res.writeHead(200,{'Content-Type':'text/plain'});res.end('top-heroes-demo');return;}
    if(req.url&&/^\/api\/v1\/internal(?:\/|\?|$)/i.test(req.url)){
        res.writeHead(403,{'Content-Type':'application/json; charset=utf-8'});
        res.end(JSON.stringify({ok:false,errorCode:'FORBIDDEN',message:'内部管理接口禁止通过公网网关访问'}));
        return;
    }
    if(req.url&&req.url.startsWith('/api/')){proxyApiRequest(req,res);return;}
    if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{Allow:'GET, HEAD'});res.end();return;}
    let url,pathname;
    try{url=new URL(req.url,'http://localhost');pathname=decodeURIComponent(url.pathname);}catch{res.writeHead(400);res.end();return;}
    // Legacy review pages expose unapproved monsters; keep their files but route the 9400 entry to the approved game roster.
    const legacyReviews=new Set(['demon-dragon-bladesman-preview.html','fire-dragon-god-preview.html','magic-dragon-lord-preview.html','monster-actions-preview.html','monster-hurt-preview.html','red-snake-appearance-compare.html','zuma-leader-preview.html','zuma-statue-preview.html']);
    if((port===9400||process.env.MONSTER_REVIEW_ONLY==='1')&&legacyReviews.has(pathname.slice(1).toLowerCase())){
        res.writeHead(302,{'Location':'/?test=1&review=approved-monsters','Cache-Control':'no-cache'});res.end();return;
    }
    let root=buildRoot,versioned=false;
    if(!root){
        const version=pathname.match(/^\/v\/([0-9a-f]{16})(\/.*)$/);
        const entry=version?version[2]:pathname;
        const isEntry=entry==='/'||entry==='/index.html';
        const latest=(!version||isEntry)?current():null;
        const id=version?version[1]:latest;
        if(!id){res.writeHead(503,{'Cache-Control':'no-store'});res.end('Build the production player with npm run build');return;}
        if(!/^[0-9a-f]{16}$/.test(id)){res.writeHead(503);res.end();return;}
        root=path.join(releases,id);
        if(isEntry&&latest&&(!version||id!==latest)){
            res.writeHead(302,{Location:'/v/'+latest+'/'+url.search,'Cache-Control':'no-store'});res.end();return;
        }
        if(version){pathname=version[2];versioned=true;}
    }
    root=path.resolve(root);
    let file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
    if(!file.startsWith(root+path.sep)||file.includes('\0')){res.writeHead(403);res.end();return;}
    // Alternate native paths are still valid for clients reading a Cocos bundle directly.
    if(/^\/assets\/resources\/native\/[^/]+\/[^/]+\.bin$/.test(pathname)&&!fs.existsSync(file)){
        const alias=readAlias(root,pathname.slice(1));
        if(alias&&/^assets\/resources\/native\/[a-f0-9]{2}\/[a-f0-9.-]+\.bin$/.test(alias))file=path.join(root,alias);
    }
    fs.stat(file,(error,stat)=>{
        if(error||!stat.isFile()){res.writeHead(404);res.end('Not found');return;}
        const ext=path.extname(file),compress=versioned&&stat.size>=512&&['.js','.json','.html','.css','.atlas','.wasm','.bin','.ttf','.svg'].includes(ext);
        const encoding=compress?accepted(req.headers['accept-encoding']):null;
        const tag='W/"'+stat.size.toString(16)+'-'+Math.trunc(stat.mtimeMs).toString(16)+'"';
        const headers={'Content-Type':types[ext]||'application/octet-stream','Cache-Control':versioned&&ext!=='.html'?'public, max-age=31536000, immutable':'no-store, no-cache, must-revalidate','ETag':tag};
        if(compress)headers.Vary='Accept-Encoding';
        if(req.headers['if-none-match']===tag){res.writeHead(304,headers);res.end();return;}
        if(encoding){
            const precompressed=file+(encoding==='br'?'.br':'.gz');
            fs.stat(precompressed,(preErr,preStat)=>{
                if(!preErr&&preStat.isFile()){
                    headers['Content-Encoding']=encoding;
                    headers['Content-Length']=preStat.size;
                    res.writeHead(200,headers);if(req.method==='HEAD'){res.end();return;}
                    pipeline(fs.createReadStream(precompressed),res,()=>{});
                    return;
                }
                headers['Content-Encoding']=encoding;
                res.writeHead(200,headers);if(req.method==='HEAD'){res.end();return;}
                const streams=[fs.createReadStream(file)];
                if(encoding==='br')streams.push(zlib.createBrotliCompress({params:{[zlib.constants.BROTLI_PARAM_QUALITY]:4}}));
                if(encoding==='gzip')streams.push(zlib.createGzip());
                pipeline(...streams,res,()=>{});
            });
            return;
        }
        headers['Content-Length']=stat.size;
        res.writeHead(200,headers);if(req.method==='HEAD'){res.end();return;}
        pipeline(fs.createReadStream(file),res,()=>{});
    });
});
server.on('upgrade',(req,socket,head)=>{
    if(!req.url||!req.url.startsWith('/ws')){socket.destroy();return;}
    socket.setNoDelay?.(true);
    const upstream=net.connect(Number(gameServerOrigin.port||80),gameServerOrigin.hostname,()=>{
        upstream.setNoDelay(true);
        let rawReq=`${req.method} ${req.url} HTTP/${req.httpVersion}\r\n`;
        for(let i=0;i<req.rawHeaders.length;i+=2){
            const k=req.rawHeaders[i],v=req.rawHeaders[i+1],lower=k.toLowerCase();
            if(lower==='x-forwarded-for')continue;
            rawReq+=`${k}: ${lower==='host'?gameServerOrigin.host:v}\r\n`;
        }
        rawReq+=`X-Forwarded-For: ${req.socket.remoteAddress||'127.0.0.1'}\r\n\r\n`;
        upstream.write(rawReq);
        if(head&&head.length)upstream.write(head);
        socket.pipe(upstream).pipe(socket);
    });
    upstream.on('error',()=>socket.destroy());
    socket.on('error',()=>upstream.destroy());
});
server.listen(port,host,()=>console.log('Top Heroes Demo: http://'+host+':'+server.address().port));
