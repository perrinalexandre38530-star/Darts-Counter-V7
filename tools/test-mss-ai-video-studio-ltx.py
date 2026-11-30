"""Simulate ComfyUI transport; perform a real FFmpeg montage, not neural inference."""
import json, sys, tempfile, subprocess, uuid
from pathlib import Path
from unittest.mock import patch
root=Path(__file__).resolve().parents[1];sys.path.insert(0,str(root/'tools/mss-ai-video-studio'))
import ltx, wan
from studio import render
for fmt in ('9:16','16:9','1:1'):
    for quality in ('draft','quality'):
        w,h,n=ltx.settings(2,quality,fmt);assert w%32==0 and h%32==0 and (n-1)%8==0 and n>=48
        assert (w<h if fmt=='9:16' else w>h if fmt=='16:9' else w==h)
assert ltx.graph(None,'x',2,'draft','9:16',1)['6']['class_type']=='EmptyLTXVLatentVideo'
assert ltx.graph('image.png','x',2,'draft','9:16',1)['6']['class_type']=='LTXVImgToVideo'
# Synthetic schema tests the client's strict preflight; it is not a real ComfyUI schema.
schema={}
for image in (None,'image.png'):
    for node in ltx.graph(image,'x',2,'draft','9:16',1).values():
        schema[node['class_type']]={'input':{'required':{k:[([v] if isinstance(v,str) else 'ANY')] for k,v in node['inputs'].items()},'optional':{}}}
for k in ('CLIPTextEncode',):schema[k]['input']['required']['text']=['STRING']
with patch.object(wan,'get',side_effect=lambda path:{path.split('/')[-1]:schema.get(path.split('/')[-1])}):
    assert ltx.diagnose()['ready'],ltx.diagnose()
    schema.pop('VAEDecode');assert not ltx.diagnose()['ready']
with tempfile.TemporaryDirectory() as d:
    p=Path(d); raw=p/'mock.mp4';subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','testsrc2=size=384x672:rate=24','-t','2.1','-c:v','libx264','-threads','2','-pix_fmt','yuv420p',str(raw)],check=True)
    pid=str(uuid.uuid4()); submitted=[]
    def fake_get(path,data=None):
        if path=='/prompt': submitted.append(data['prompt']);return {'prompt_id':pid}
        if path=='/history/'+pid:return {pid:{'outputs':{'13':{'videos':[{'filename':'mock.mp4','type':'output'}]}}}}
        raise AssertionError(path)
    image=root/'public/awena/awena-voice-face.webp'
    with patch.object(wan,'get',side_effect=fake_get),patch.object(wan,'request',return_value=raw.read_bytes()),patch.object(ltx,'upload',return_value='ref.png') as upload:
        render({'format':'9:16','scenes':[{'kind':'cinema','engine':'ltx','prompt':'moving camera','seconds':1,'quality':'draft'},{'kind':'awena','image':str(image),'title':'AWENA','engine':'ltx','prompt':'natural motion','seconds':1,'quality':'draft'}],'transition':'dissolve'},p/'final.mp4',p)
        assert len(submitted)==2 and upload.call_count==1
        assert submitted[0]['6']['class_type']=='EmptyLTXVLatentVideo' and submitted[1]['6']['class_type']=='LTXVImgToVideo'
        assert (p/'ltx-1.workflow.json').exists() and (p/'ltx-2.reference.png').exists()
    m=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=width,height,nb_frames,codec_name','-of','json',str(p/'final.mp4')]))['streams'][0];assert (m['width'],m['height'],m['nb_frames'],m['codec_name'])==(1080,1920,'48','h264'),m
    with patch.object(wan,'get',side_effect=lambda path,data=None:{'prompt_id':pid} if path=='/prompt' else {pid:{'status':{'completed':True}}}):
        try:ltx.generate(None,p/'bad.mp4','x',1,'draft','9:16');raise AssertionError('missing output accepted')
        except RuntimeError as e:assert 'sans MP4' in str(e)
        assert not (p/'bad.mp4').exists()
print('PASS LTX transport simulé, deux types de plans, contrôle échec, montage H264 réel 48 images')
