// Temporary loopback-only test artifact receiver. Does not serve application data.
const http=require('http'),fs=require('fs'),path=require('path');
const report=path.resolve(__dirname,'../reports/equipment-drop-pillar-20261102');
fs.mkdirSync(report,{recursive:true});
http.createServer((req,res)=>{
 res.setHeader('Access-Control-Allow-Origin','http://127.0.0.1:9400');
 if(req.method==='GET'&&req.url==='/runtime-test.js'){res.setHeader('Content-Type','text/javascript');res.end(fs.readFileSync(path.join(__dirname,'equipment-drop-runtime-test.js')));return;}
 const name=req.url.slice(1);
 if(req.method!=='POST'||!/^[-a-zA-Z0-9]+\.(png|json)$/.test(name)){res.writeHead(404);res.end();return;}
 const chunks=[];let size=0;req.on('data',b=>{size+=b.length;if(size>20e6)req.destroy();else chunks.push(b);});req.on('end',()=>{fs.writeFileSync(path.join(report,name),Buffer.concat(chunks));res.end('saved');});
}).listen(9422,'127.0.0.1',()=>console.log('Project QA receiver on 9422'));
