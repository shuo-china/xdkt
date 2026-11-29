from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
import json,os,functools
r=Path(__file__).resolve().parent
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(SimpleHTTPRequestHandler,directory=str(r)))
(r/'qa/preview-server.json').write_text(json.dumps({'url':f'http://127.0.0.1:{server.server_port}/','port':server.server_port,'pid':os.getpid(),'directory':str(r)},indent=2),encoding='utf-8')
server.serve_forever()
