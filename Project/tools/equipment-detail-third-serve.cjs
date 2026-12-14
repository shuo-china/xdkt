const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const report=path.resolve(__dirname,'../reports/equipment-detail-third-installed-20261113/stable-build.json');
const root=process.argv[3]?path.resolve(process.argv[3]):fs.existsSync(report)?JSON.parse(fs.readFileSync(report,'utf8')).path:path.resolve(__dirname,'../build/web-desktop');
const port=Number(process.argv[2]||9538),mime={'.html':'text/html','.js':'text/javascript','.json':'application/json','.png':'image/png','.css':'text/css','.wasm':'application/wasm','.ttf':'font/ttf','.mp3':'audio/mpeg','.wav':'audio/wav'};
http.createServer((req,res)=>{
 let target;try{const p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);target=path.resolve(root,'.'+(p==='/'?'/index.html':p));}catch{res.writeHead(400);res.end();return;}
 if(!target.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}
 fs.readFile(target,(e,data)=>{res.writeHead(e?404:200,{'Content-Type':mime[path.extname(target)]||'application/octet-stream','Cache-Control':'no-cache'});res.end(e?'Not found':data);});
}).listen(port,'127.0.0.1',()=>console.log('Equipment detail QA '+root+' on '+port));
