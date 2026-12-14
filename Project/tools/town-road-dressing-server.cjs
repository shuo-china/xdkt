const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../../outputs/town-road-ground-dressing-20261115/build-review'),port=0;
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.map':'application/json','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.css':'text/css','.wasm':'application/wasm','.ttf':'font/ttf','.mp3':'audio/mpeg','.wav':'audio/wav','.ico':'image/x-icon'};
const server=http.createServer((req,res)=>{let pathname;try{pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname)}catch{res.writeHead(400);res.end();return}
 const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));if(!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return}
 fs.readFile(file,(error,data)=>{if(error){res.writeHead(404);res.end('Not found');return}res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-cache'});res.end(data)})
});server.listen(port,'127.0.0.1',()=>{const base='http://127.0.0.1:'+server.address().port+'/';fs.writeFileSync(path.join(root,'../server-address.json'),JSON.stringify({base,port:server.address().port,pid:process.pid}));console.log('Town independent review '+base)});
