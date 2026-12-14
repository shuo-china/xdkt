const http=require('http'),fs=require('fs'),path=require('path');
const revision='scene-modal-template-topheroes-20261113',reg=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../reports',revision,'stable-build.json'),'utf8'));
const root=path.resolve(reg.path),port=Number(process.argv[2]||reg.port);
const mime={'.html':'text/html','.js':'text/javascript','.json':'application/json','.png':'image/png','.css':'text/css','.wasm':'application/wasm','.ttf':'font/ttf','.mp3':'audio/mpeg','.wav':'audio/wav'};
http.createServer((req,res)=>{let target;try{const p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);target=path.resolve(root,'.'+(p==='/'?'/index.html':p));}catch{res.writeHead(400);res.end();return;}
 if(!target.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}fs.readFile(target,(e,data)=>{res.writeHead(e?404:200,{'Content-Type':mime[path.extname(target)]||'application/octet-stream','Cache-Control':'no-cache'});res.end(e?'Not found':data);});
}).listen(port,'127.0.0.1',()=>console.log('Frozen modal QA: http://127.0.0.1:'+port));
