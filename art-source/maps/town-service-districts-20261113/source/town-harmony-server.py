"""Versioned editor save backend; never changes runtime game assets."""
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from datetime import datetime
import argparse,json,math,time,os

ROOT=Path(__file__).resolve().parent
def number(v):return type(v) in (int,float) and math.isfinite(v)
def position(row,scene):
    p=next(e for e in scene['entities'] if e['id']==row['id'])['placement'];g=scene['grid']
    dc=.5 if p['mode']=='cell-center' else p['width']/2 if p['mode']=='footprint-center' else p['width']
    dr=.5 if p['mode']=='cell-center' else p['depth']/2 if p['mode']=='footprint-center' else p['depth']
    c=row['col']+dc;r=row['row']+dr
    return (g['origin'][0]+g['u'][0]*c+g['v'][0]*r-p['groundAnchor'][0]*(-1 if row['flip'] else 1),g['origin'][1]+g['u'][1]*c+g['v'][1]*r-p['groundAnchor'][1])
def validate(data,scene):
    g=scene['grid'];by_id={e['id']:e for e in scene['entities']};blocked={(e['col'],e['row']):e['reason'] for e in g['blockedCells']};policy=data.get('gridPolicy',{})
    if data.get('schema')!='top-heroes-town-editor.v1' or type(policy.get('version')) is not int or policy['version']!=1 or policy.get('id')!=g['id']:raise ValueError('布局不属于当前场景')
    rows=data.get('entities')
    if not isinstance(rows,list) or len(rows)!=len(by_id) or any(not isinstance(e,dict) for e in rows) or {e.get('id') for e in rows}!=set(by_id):raise ValueError('物件数量或编号不匹配')
    clean=[];occupied={}
    for e in rows:
        if type(e.get('col')) is not int or type(e.get('row')) is not int:raise ValueError('位置必须是整数格，禁止半格或自由坐标')
        if type(e.get('flip')) is not bool or type(e.get('hidden')) is not bool or not number(e.get('scale')) or e['scale']!=1:raise ValueError('物件比例或状态无效')
        facing='v+' if e['flip'] else 'u+'
        if e.get('rotation',0)!=0 or e.get('facingAxis',facing)!=facing:raise ValueError('只能朝向贴片正交轴，禁止自由旋转')
        if not number(e.get('x')) or not number(e.get('y')):raise ValueError('地图坐标无效')
        x,y=position(e,scene)
        if abs(e['x']-x)>1e-6 or abs(e['y']-y)>1e-6:raise ValueError('地图坐标未对齐网格')
        p=by_id[e['id']]['placement']
        if e['col']<g['min'] or e['row']<g['min'] or e['col']+p['width']>g['max'] or e['row']+p['depth']>g['max']:raise ValueError('超出城墙内可摆放范围')
        if not e['hidden'] and not g.get('allowOccupiedPlacement',False):
            for c in range(e['col'],e['col']+p['width']):
                for r in range(e['row'],e['row']+p['depth']):
                    if (c,r) in blocked:raise ValueError(e['id']+'占地进入'+str(blocked[(c,r)]))
                    if (c,r) in occupied:raise ValueError('物件占地重叠：'+e['id']+' / '+occupied[(c,r)])
                    occupied[(c,r)]=e['id']
        q={k:e[k] for k in ['id','col','row','x','y','scale','flip','hidden']}|{k:by_id[e['id']][k] for k in ['label','kind','group']};q.update(facingAxis=facing,rotation=0);clean.append(q)
    result={k:data[k] for k in ['schema','savedAt','map','slots'] if k in data};result['gridPolicy']={'version':1,'id':g['id'],'unit':'ground-tile','movementStep':1,'people':'cell-center','buildings':'footprint-center','allowOccupiedPlacement':bool(g.get('allowOccupiedPlacement',False))};result['entities']=clean
    return result
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(args[2].public),**kwargs)
    def allowed(self):return not self.headers.get('Origin') or self.headers['Origin'] in {f'http://{host}:{port}' for host in ['localhost','127.0.0.1'] for port in [18768,self.server.server_port]}
    def end_headers(self):
        if self.headers.get('Origin') and self.allowed():self.send_header('Access-Control-Allow-Origin',self.headers['Origin']);self.send_header('Vary','Origin')
        self.send_header('Cache-Control','no-store');super().end_headers()
    def reply(self,code,data):
        raw=json.dumps(data,ensure_ascii=False).encode('utf8');self.send_response(code);self.send_header('Content-Type','application/json; charset=utf-8');self.send_header('Content-Length',str(len(raw)));self.end_headers();self.wfile.write(raw)
    def context(self):
        prefix='previous' if self.path.startswith('/previous/') else 'legacy' if self.path.startswith('/legacy/') else ''
        return json.loads((self.server.public/prefix/'scene.json').read_text(encoding='utf8'))
    def do_OPTIONS(self):
        if not self.allowed():return self.reply(403,{'error':'Local editor origin required'})
        self.send_response(204);self.send_header('Access-Control-Allow-Methods','GET, POST, OPTIONS');self.send_header('Access-Control-Allow-Headers','Content-Type');self.end_headers()
    def do_GET(self):
        path=self.path.split('?',1)[0]
        if path.endswith('/api/health'):return self.reply(200,{'revision':self.context()['sourceRevision'],'gridId':self.context()['grid']['id']})
        if path.endswith('/layouts/latest.json'):
            p=self.server.data_dir/self.context()['layoutNamespace']/'latest.json'
            if p.exists():return self.reply(200,json.loads(p.read_text(encoding='utf8')))
            self.send_response(204);self.end_headers();return
        super().do_GET()
    def do_POST(self):
        if self.path.split('?',1)[0] not in ['/api/save','/api/validate','/previous/api/save','/previous/api/validate','/legacy/api/save']:return self.reply(404,{'error':'Unknown endpoint'})
        if not self.allowed():return self.reply(403,{'error':'Local editor origin required'})
        try:
            size=int(self.headers.get('Content-Length','0'))
            if not 0<size<1024*1024:raise ValueError('布局文件大小无效')
            scene=self.context();data=validate(json.loads(self.rfile.read(size)),scene)
            if self.path.endswith('/api/validate'):return self.reply(200,{'ok':True,'count':len(data['entities'])})
            directory=self.server.data_dir/scene['layoutNamespace'];directory.mkdir(parents=True,exist_ok=True)
            name='town-grid-'+datetime.now().strftime('%Y%m%d-%H%M%S')+'-'+str(time.time_ns())[-9:]+'.json';raw=(json.dumps(data,ensure_ascii=False,indent=2)+'\n').encode('utf8')
            with (directory/name).open('xb') as f:f.write(raw)
            temp=directory/('latest-'+str(time.time_ns())+'.pending');temp.write_bytes(raw);os.replace(temp,directory/'latest.json');self.reply(200,{'ok':True,'file':str(directory/name)})
        except (ValueError,KeyError,TypeError,AttributeError) as e:self.reply(400,{'error':str(e)})
        except OSError as e:self.reply(500,{'error':str(e)})
if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--port',type=int,default=18771);parser.add_argument('--public',type=Path,default=ROOT/'town-map-editor/versions/town-editor-reference-axis-20261113/public');parser.add_argument('--data-dir',type=Path,default=ROOT/'town-map-editor/layouts');args=parser.parse_args()
    server=ThreadingHTTPServer(('127.0.0.1',args.port),Handler);server.public=args.public.resolve();server.data_dir=args.data_dir.resolve();print(f'Town harmony editor backend: http://127.0.0.1:{args.port}/',flush=True)
    try:server.serve_forever()
    except KeyboardInterrupt:pass
