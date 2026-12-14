"""Local-only town editor. Save new layouts here; never writes game files."""
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
from datetime import datetime
import argparse,json,math,os,time,webbrowser
from arrange_units import arrange

ROOT=Path(__file__).resolve().parent
SCHEMA='top-heroes-town-editor.v1'

class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(ROOT),**kwargs)
    def end_headers(self):
        self.send_header('Cache-Control','no-store')
        super().end_headers()
    def reply(self,code,data):
        raw=json.dumps(data,ensure_ascii=False).encode('utf8')
        self.send_response(code);self.send_header('Content-Type','application/json; charset=utf-8')
        self.send_header('Content-Length',str(len(raw)));self.end_headers();self.wfile.write(raw)
    def do_GET(self):
        if self.path=='/layouts/latest.json' and not (ROOT/'layouts/latest.json').exists():
            self.send_response(204);self.end_headers();return
        super().do_GET()
    def do_POST(self):
        if self.path not in {'/api/save','/api/arrange'}:return self.reply(404,{'error':'Unknown endpoint'})
        origin=self.headers.get('Origin','')
        if origin and origin not in {f'http://127.0.0.1:{self.server.server_port}',f'http://localhost:{self.server.server_port}'}:
            return self.reply(403,{'error':'Local editor origin required'})
        try:
            size=int(self.headers.get('Content-Length','0'))
            if not 0<size<1024*1024:raise ValueError('Invalid layout size')
            data=json.loads(self.rfile.read(size))
            if data.get('schema')!=SCHEMA:raise ValueError('Invalid layout schema')
            if self.path=='/api/arrange':return self.reply(200,arrange(data))
            scene=json.loads((ROOT/'scene.json').read_text(encoding='utf8'))
            ids={e['id'] for e in scene['entities']}
            rows=data.get('entities',[])
            if len(rows)!=len(ids) or {e['id'] for e in rows}!=ids:raise ValueError('Entity IDs do not match')
            for row in rows:
                for key in ['x','y']:
                    value=row.get(key)
                    if not isinstance(value,(int,float)) or not math.isfinite(value) or abs(value)>32768:raise ValueError('Invalid position')
            slots=data.get('slots',[])
            if len(slots)!=11 or {s['id'] for s in slots}!={s['id'] for s in scene['slots']}:raise ValueError('Invalid reference slots')
            for slot in slots:
                point=slot.get('full_xy')
                if not isinstance(point,list) or len(point)!=2 or any(not isinstance(v,(int,float)) or not math.isfinite(v) or abs(v)>32768 for v in point):raise ValueError('Invalid slot position')
            directory=ROOT/'layouts';directory.mkdir(exist_ok=True)
            name='town-layout-'+datetime.now().strftime('%Y%m%d-%H%M%S')+'-'+str(time.time_ns())[-6:]+'.json'
            raw=(json.dumps(data,ensure_ascii=False,indent=2)+'\n').encode('utf8')
            with (directory/name).open('xb') as f:f.write(raw)
            temp=directory/'latest.pending';temp.write_bytes(raw);os.replace(temp,directory/'latest.json')
            self.reply(200,{'ok':True,'file':'layouts/'+name})
        except (ValueError,KeyError,TypeError,json.JSONDecodeError) as error:self.reply(400,{'error':str(error)})
        except OSError as error:self.reply(500,{'error':str(error)})

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--port',type=int,default=18765);parser.add_argument('--open',action='store_true');args=parser.parse_args()
    server=ThreadingHTTPServer(('127.0.0.1',args.port),Handler)
    url=f'http://127.0.0.1:{args.port}/'
    print('Town editor: '+url,flush=True)
    if args.open:webbrowser.open(url)
    try:server.serve_forever()
    except KeyboardInterrupt:pass
