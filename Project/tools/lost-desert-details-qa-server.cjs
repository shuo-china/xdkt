const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(process.argv[2]||path.join(__dirname,'../reports/lost-desert-ground-details-20261104/build-snapshot'));
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.json':'application/json','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.gif':'image/gif','.wasm':'application/wasm','.wav':'audio/wav','.mp3':'audio/mpeg','.ttf':'font/ttf','.ico':'image/x-icon','.svg':'image/svg+xml'};
http.createServer((req,res)=>{let pathname;try{pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname)}catch{res.writeHead(400);res.end();return}
const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));if(!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return}
fs.readFile(file,(err,data)=>{if(err){res.writeHead(404);res.end('Not found');return}res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-cache'});res.end(data)});
}).listen(Number(process.argv[3]||9466),'127.0.0.1',()=>console.log('Fixed Project empty desert QA build: http://127.0.0.1:9466'));
