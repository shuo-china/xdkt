const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(process.argv[2]),port=Number(process.argv[3]||9546);
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.json':'application/json','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.wasm':'application/wasm','.ttf':'font/ttf','.otf':'font/otf','.ico':'image/x-icon','.map':'application/json'};
http.createServer((req,res)=>{let target;try{const p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);target=path.resolve(root,'.'+(p==='/'?'/index.html':p));}catch{res.writeHead(400);res.end();return;}
 if(!target.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}fs.readFile(target,(e,data)=>{res.writeHead(e?404:200,{'Content-Type':mime[path.extname(target)]||'application/octet-stream','Cache-Control':'no-cache'});res.end(e?'Not found':data);});
}).listen(port,'127.0.0.1',()=>console.log('Frozen Zuma QA http://127.0.0.1:'+port));
