const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const reg=require('../reports/membership-first-faithful-20261115/frozen-build.json'),root=path.resolve(reg.path),port=9606;
const mime={'.html':'text/html','.js':'text/javascript','.json':'application/json','.png':'image/png','.css':'text/css','.wasm':'application/wasm','.ttf':'font/ttf','.otf':'font/otf','.mp3':'audio/mpeg','.wav':'audio/wav'};
http.createServer((req,res)=>{let file;try{const p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);file=path.resolve(root,'.'+(p==='/'?'/index.html':p));}catch{res.writeHead(400);res.end();return;}
 if(!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}fs.readFile(file,(e,data)=>{res.writeHead(e?404:200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-cache'});res.end(e?'Not found':data);});
}).listen(port,'127.0.0.1',()=>console.log('Membership immutable QA http://127.0.0.1:'+port));
