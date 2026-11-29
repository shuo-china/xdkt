// Task-local read-only server; an OS-selected port keeps QA storage separate.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(process.argv[2]),record=process.argv[3];
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.css':'text/css','.wasm':'application/wasm','.ttf':'font/ttf','.otf':'font/otf','.mp3':'audio/mpeg','.wav':'audio/wav'};
const server=http.createServer((req,res)=>{
 let file;try{const u=decodeURIComponent(new URL(req.url,'http://localhost').pathname);file=path.resolve(root,'.'+(u==='/'?'/index.html':u));}catch{res.writeHead(400);res.end();return;}
 if(!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}
 fs.readFile(file,(err,data)=>{res.writeHead(err?404:200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-cache'});res.end(err?'Not found':data);});
});
server.listen(0,'127.0.0.1',()=>{const origin='http://127.0.0.1:'+server.address().port;if(record)fs.writeFileSync(record,origin);console.log(origin);});
