const http = require('node:http');
const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const { execFile } = require('node:child_process');
const source = path.resolve(__dirname, '../build/web-desktop');
const storage = path.resolve(__dirname, '../../outputs/lan-preview-9470');
const host = '0.0.0.0', port = 9470;
const types = {'.html':'text/html; charset=utf-8','.js':'application/javascript','.json':'application/json','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.gif':'image/gif','.wasm':'application/wasm','.wav':'audio/wav','.mp3':'audio/mpeg','.ttf':'font/ttf','.ico':'image/x-icon','.svg':'image/svg+xml'};
let active = null, publishedStamp = '', busy = false;
async function building() {
  return new Promise((resolve, reject) => execFile('powershell.exe', ['-NoProfile','-Command', "$p=Get-CimInstance Win32_Process -Filter \"Name='CocosCreator.exe'\"; @($p | Where-Object { $_.CommandLine -like '*--build*' -and $_.CommandLine -like '*E:\\game\\Project*' }).Count"], {timeout:15000}, (e,out) => e ? reject(e) : resolve(Number(out.trim()) > 0)));
}
async function stamp() { const s = await fsp.stat(path.join(source,'index.html')); return `${s.size}:${s.mtimeMs}`; }
async function update() {
  if (busy) return; busy = true; let candidate;
  try {
    if (await building()) return;
    const before = await stamp(); if (active && before === publishedStamp) return;
    candidate = path.join(storage, `snapshot-${Date.now()}`);
    await fsp.mkdir(storage, {recursive:true});
    await fsp.cp(source,candidate,{recursive:true,errorOnExist:true,force:false});
    if (await building() || await stamp() !== before) throw Error('Build changed while copying; retrying.');
    await fsp.access(path.join(candidate,'index.html'));
    const previous = active; active = candidate; publishedStamp = before; candidate = null;
    console.log(new Date().toISOString(), 'Published', active);
    if(previous) setTimeout(() => fsp.rm(previous,{recursive:true,force:true}).catch(console.error), 120000);
  } catch(e) { console.error(new Date().toISOString(), e.message); }
  finally { if(candidate) await fsp.rm(candidate,{recursive:true,force:true}).catch(console.error); busy = false; }
}
http.createServer((req,res) => {
  if(req.url === '/__lan_health') {res.writeHead(active?200:503,{'Content-Type':'text/plain','Cache-Control':'no-store'});return res.end(active?'ready':'waiting for a complete build');}
  if(!active) {res.writeHead(503,{'Content-Type':'text/plain; charset=utf-8','Retry-After':'10','Cache-Control':'no-store'});return res.end('Building game preview. Please refresh shortly.');}
  let pathname; try {pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);} catch {res.writeHead(400);return res.end();}
  const file=path.resolve(active,'.'+(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(active+path.sep)) {res.writeHead(403);return res.end();}
  fs.readFile(file,(err,data)=>{if(err){res.writeHead(404);return res.end('Not found');}res.writeHead(200,{'Content-Type':types[path.extname(file).toLowerCase()]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);});
}).listen(port,host,()=>console.log(`LAN preview listening on ${host}:${port}`));
update(); setInterval(update, 10000);
