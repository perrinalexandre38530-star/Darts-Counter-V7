"""Protocol test only: mock ComfyUI returns an EXISTING video, not AI output."""
import json, tempfile, threading, uuid, sys
from pathlib import Path
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
root=Path(__file__).resolve().parent.parent
sys.path.insert(0,str(root/'tools/mss-ai-video-studio'))
import wan
from studio import render
pid=str(uuid.uuid4()); video=(root/'src/assets/videos/killer_awena_rules.mp4').read_bytes(); requests=[]; fail=False
class Mock(BaseHTTPRequestHandler):
    def respond(self,obj):
        data=obj if isinstance(obj,bytes) else json.dumps(obj).encode();self.send_response(200);self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
    def do_GET(self):
        requests.append(self.path)
        if self.path.startswith('/object_info/'):
            cls=self.path.split('/')[-1]; required={}
            if cls in wan.MODELS:
                field,model=wan.MODELS[cls];required[field]=[[model],{}]
            self.respond({cls:{'input':{'required':required}}})
        elif self.path.startswith('/history/'):
            self.respond({pid:{'status':{'status_str':'error' if fail else 'success','completed':True},'outputs':{'12':{'images':[{'filename':'mock.mp4','subfolder':'MSS','type':'output'}]}}}})
        elif self.path.startswith('/view?'):self.respond(video)
        else:self.send_error(404)
    def do_POST(self):
        data=self.rfile.read(int(self.headers['Content-Length'])); requests.append(self.path)
        if self.path=='/upload/image':
            assert b'filename="mss-' in data;self.respond({'name':'test.webp','subfolder':''})
        elif self.path=='/prompt':
            g=json.loads(data)['prompt']; assert g['7']['inputs']['start_image']==['4',0];assert g['4']['inputs']['image']=='test.webp';assert g['7']['inputs']['length']==49;assert g['12']['class_type']=='SaveVideo';self.respond({'prompt_id':pid,'node_errors':{}})
        else:self.send_error(404)
    def log_message(self,*args):pass
with ThreadingHTTPServer(('127.0.0.1',0),Mock) as server:
    wan.BASE=f'http://127.0.0.1:{server.server_port}';threading.Thread(target=server.serve_forever,daemon=True).start()
    try:
        assert wan.diagnose()['ready']
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);image=root/'public/awena/awena-voice-face.webp';out=p/'clip.mp4'
            wan.generate(image,out,'test',2,'draft');assert out.read_bytes()==video
            assert json.loads(out.with_suffix('.workflow.json').read_text())['prompt_id']==pid
            render({'format':'1:1','scenes':[{'image':str(image),'kind':'awena','title':'TEST PROTOCOLE','seconds':2,'engine':'wan','motion':'zoom_in'}]},p/'montage.mp4',p);assert (p/'montage.mp4').stat().st_size>0
            fail=True
            try:wan.generate(image,p/'failed.mp4','test',2,'draft');raise AssertionError('Échec ignoré')
            except RuntimeError as e:assert 'échouée' in str(e)
            assert not (p/'failed.mp4').exists()
        print('PASS diagnostic, upload, workflow, polling, MP4, montage, échec explicite — serveur simulé uniquement')
    finally:server.shutdown()
