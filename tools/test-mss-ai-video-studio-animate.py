"""Local protocol + real montage test, NOT neural generation. Mock returns existing KILLER footage."""
import json, tempfile, threading, uuid, sys, subprocess
from pathlib import Path
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
root=Path(__file__).resolve().parent.parent
sys.path.insert(0,str(root/'tools/mss-ai-video-studio'))
import wan, animate
from studio import render
pid=str(uuid.uuid4()); video=(root/'src/assets/videos/killer_awena_rules.mp4').read_bytes(); uploads=[]; fail=False; missing=False
sample=animate.graph('reference.webp','motion.mp4','test',2,'draft',0)
class Mock(BaseHTTPRequestHandler):
    def respond(self,obj):
        data=obj if isinstance(obj,bytes) else json.dumps(obj).encode();self.send_response(200);self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
    def do_GET(self):
        if self.path.startswith('/object_info/'):
            cls=self.path.split('/')[-1]; nodes=[x for x in sample.values() if x['class_type']==cls]
            required={k:['ANY',{}] for k in nodes[0]['inputs']} if nodes else {}
            if cls in animate.MODELS:
                field,model=animate.MODELS[cls];required[field]=[[] if missing else [model],{}]
            self.respond({cls:{'input':{'required':required}}} if nodes else {})
        elif self.path.startswith('/history/'):
            self.respond({pid:{'status':{'status_str':'error' if fail else 'success','completed':True},'outputs':{'20':{'images':[{'filename':'mock.mp4','subfolder':'MSS','type':'output'}]}}}})
        elif self.path.startswith('/view?'):self.respond(video)
        else:self.send_error(404)
    def do_POST(self):
        data=self.rfile.read(int(self.headers['Content-Length']))
        if self.path=='/upload/image':
            if b'.mp4"' in data: uploads.append('video');name='driver.mp4'
            else:uploads.append('image');name='reference.webp'
            self.respond({'name':name,'subfolder':''})
        elif self.path=='/prompt':
            g=json.loads(data)['prompt']; assert g['7']['inputs']['file']=='driver.mp4';assert g['4']['inputs']['image']=='reference.webp';assert g['13']['inputs']['length']==33;assert g['13']['inputs']['pose_video']==['9',0];assert g['13']['inputs']['face_video']==['10',0];assert g['16']['inputs']['trim_amount']==['13',3];assert g['20']['class_type']=='SaveVideo';self.respond({'prompt_id':pid,'node_errors':{}})
        else:self.send_error(404)
    def log_message(self,*args):pass
with ThreadingHTTPServer(('127.0.0.1',0),Mock) as server:
    wan.BASE=f'http://127.0.0.1:{server.server_port}';threading.Thread(target=server.serve_forever,daemon=True).start()
    try:
        assert animate.diagnose()['ready'];missing=True;assert not animate.diagnose()['ready'];missing=False
        for seconds,quality in [(6,'draft'),(0,'draft'),(2,'bad')]:
            try:animate.settings(seconds,quality);raise AssertionError('Durée/qualité non validée')
            except ValueError:pass
        with tempfile.TemporaryDirectory() as d:
            p=Path(d);image=root/'public/awena/awena-video-stage.webp';driver=root/'src/assets/videos/killer_awena_rules.mp4';out=p/'clip.mp4'
            animate.generate(image,driver,out,'test',2,'draft',3.5);assert uploads==['image','video'];assert out.read_bytes()==video
            assert json.loads(out.with_suffix('.workflow.json').read_text())['prompt_id']==pid
            render({'format':'9:16','scenes':[{'image':str(image),'kind':'awena','title':'TEST PROTOCOLE','seconds':2,'engine':'animate','reference':'stage','driver':str(driver),'driverStart':3.5,'motion':'static'}]},p/'montage.mp4',p)
            probe=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=nb_frames,width,height','-of','json',str(p/'montage.mp4')]))['streams'][0];assert probe=={'width':1080,'height':1920,'nb_frames':'60'},probe
            fail=True
            try:animate.generate(image,driver,p/'failed.mp4','test',2,'draft');raise AssertionError('Échec ignoré')
            except RuntimeError as e:assert 'échouée' in str(e)
            assert not (p/'failed.mp4').exists()
        print('PASS diagnostic, modèle absent, préparation 33 images, double upload, graphe pose/visage, montage 60 images, échec explicite — serveur simulé uniquement')
    finally:server.shutdown()
