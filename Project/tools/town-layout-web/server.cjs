const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const root=path.resolve(__dirname,'../..','assets/resources'),site=__dirname,port=Number(process.env.TOWN_EDITOR_PORT||18769);
const read=()=>JSON.parse(fs.readFileSync(path.join(root,'data/maps/mengzhong.json'),'utf8').replace(/^\uFEFF/,''));
const map=read(),s=map.scene;
const names={'subject-vip-npc':'VIP 升级使者','subject-bloodstone-npc':'血石升级师','plaza-recycler-npc':'装备回收商人','plaza-weapon-luck-npc':'图鉴使者','weapon-storefront':'武器店','subject-smith-building':'强化店','gemshop-building':'首饰店','tailor-building':'裁缝铺','town-inn':'客栈','town-home-wide':'三开间民居','town-home-balcony':'带阳台民居','subject-smith-npc':'强化铁匠','tailor-visitor':'服装商人','gemshop-npc':'首饰商人','weapon-seller-npc':'武器商人','town-laundry-rack':'晾衣架','pond-main':'池塘','plaza-dragon-inlay':'广场盘龙','mengzhong-center-teleport-stone':'传送石'};
const group={building:'building',npc:'npc',tree:'tree',pond:'decor','ground-detail':'decor','courtyard-detail':'decor'};
const paths=[],assets=new Map();function texture(key){if(!assets.has(key)){assets.set(key,paths.length);paths.push(path.join(root,...key.split('/'))+'.png');}return '/art/'+assets.get(key)+'.png?v='+encodeURIComponent(s.registrySha256||map.revision);}
const tiles=s.floorChunks.map(v=>({x:v.x,y:v.y,w:v.width,h:v.height,url:texture(v.texture)}));
const entities=s.props.map((p,i)=>{const a=s.assets[p.assetId],type=group[p.role]||'fixed';return {id:'p'+i,propIndex:i,editorId:p.editorId||null,assetId:p.assetId,n:names[p.assetId]||(type==='tree'?'树木 '+(i+1):type==='decor'?(/grass/.test(p.assetId)?'草丛 ':'摆件 ')+(i+1):p.assetId),type,x:p.x,y:p.y,depth:p.depth,w:p.width??a.width*p.scale,h:p.height??a.height*p.scale,pivot:p.pivot||[.5,1],angle:p.rotation||0,flip:!!p.flipX,rear:p.layer==='rear',visualBleed:a.visualBleed||[0,0],url:texture(a.texture)};});
for(const file of paths){if(!fs.existsSync(file))throw new Error('Missing visible art: '+file);}
const cg=map.collisionGrid, wx=s.sourceWidth/map.width, wy=s.sourceHeight/map.height;
if(!cg||![cg.cellWidth,cg.cellHeight].every(v=>Number.isFinite(v)&&v>0))throw new Error('Game collision grid not available');
const grid={originX:(cg.originX+map.width/2)*wx,originY:(map.height/2-cg.originY)*wy,stepX:cg.cellWidth*wx,stepY:cg.cellHeight*wy,cols:cg.columns,rows:cg.rows,anchor:'cell-center'};
const json=JSON.stringify({mapId:map.id,title:map.name,revision:map.revision,base:s.registrySha256||createHash('sha256').update(JSON.stringify(s)).digest('hex'),tiles,entities,grid,bounds:[2860,2900,6750,6650],limits:[3075,3210,6505,6288]});
const staticFiles={'/':['index.html','text/html; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8']};
http.createServer((req,res)=>{
const url=new URL(req.url,'http://127.0.0.1');if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405).end();return;}
if(!['localhost','127.0.0.1'].includes((req.headers.host||'').split(':')[0])){res.writeHead(403).end();return;}
const headers={'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; img-src 'self' blob: data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'",'Cache-Control':'no-store'};
let entry=staticFiles[url.pathname]; if(url.pathname==='/scene.json'){res.writeHead(200,{...headers,'Content-Type':'application/json; charset=utf-8'});return res.end(req.method==='HEAD'?null:json);}
let file,mime;
if(entry){file=path.join(site,entry[0]);mime=entry[1];}else{const m=url.pathname.match(/^\/art\/(\d+)\.png$/);if(m&&paths[Number(m[1])]){file=paths[Number(m[1])];mime='image/png';}}
if(!file)return res.writeHead(404,headers).end('Not found');
const st=fs.statSync(file);res.writeHead(200,{...headers,'Content-Type':mime,'Content-Length':st.size,...(mime==='image/png'?{'Cache-Control':'private,max-age=43200'}:{})});if(req.method==='HEAD')return res.end();fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res);
}).listen(port,'127.0.0.1',()=>console.log('Town layout editor http://127.0.0.1:'+port+'/ | '+map.revision));
