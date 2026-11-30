"""Local ComfyUI Wan 2.2 TI2V 5B client. No hosted nodes or credentials."""
import json, math, secrets, time, uuid
from pathlib import Path
from urllib.request import build_opener, ProxyHandler, HTTPRedirectHandler, Request
from urllib.parse import urlencode

BASE='http://127.0.0.1:8188'
MODELS={'UNETLoader':('unet_name','wan2.2_ti2v_5B_fp16.safetensors'),'CLIPLoader':('clip_name','umt5_xxl_fp8_e4m3fn_scaled.safetensors'),'VAELoader':('vae_name','wan2.2_vae.safetensors')}
DEFAULT_PROMPT='The same stylized female sports presenter, maintaining identity, clothing and colors. Natural expressive face, blinking, subtle head turns and confident hand gestures, steady camera, smooth natural movement, professional sports commercial.'
NEGATIVE='identity changes, distorted face, extra fingers, deformed hands, flicker, jitter, duplicate people, text, watermarks, blurry, static image'
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): raise RuntimeError('Redirection ComfyUI refusée.')

def request(path,data=None,content_type='application/json',limit=4*1024*1024):
    if isinstance(data,dict): data=json.dumps(data).encode()
    opener=build_opener(ProxyHandler({}),NoRedirect())
    with opener.open(Request(BASE+path,data=data,headers={'Content-Type':content_type}),timeout=30) as r:
        raw=r.read(limit+1)
    if len(raw)>limit: raise RuntimeError('Réponse ComfyUI trop volumineuse.')
    return raw

def get(path,data=None): return json.loads(request(path,data))

def graph(image,prompt,seconds,quality,seed,reference='portrait'):
    if not 1<=seconds<=5 or quality not in ('draft','quality'): raise ValueError('Wan : 1 à 5 s, draft ou quality.')
    size=512 if quality=='draft' else 768
    if reference not in ('portrait','stage'): raise ValueError('Référence inconnue.')
    w,h=(size,size) if reference=='portrait' else ((384,544) if quality=='draft' else (512,704))
    length=4*math.ceil(seconds*24/4)+1
    def n(cls,**inputs): return {'class_type':cls,'inputs':inputs}
    return {'1':n('UNETLoader',unet_name=MODELS['UNETLoader'][1],weight_dtype='default'),
        '2':n('CLIPLoader',clip_name=MODELS['CLIPLoader'][1],type='wan',device='default'),
        '3':n('VAELoader',vae_name=MODELS['VAELoader'][1]),
        '4':n('LoadImage',image=image),
        '5':n('CLIPTextEncode',clip=['2',0],text=prompt),
        '6':n('CLIPTextEncode',clip=['2',0],text=NEGATIVE),
        '7':n('Wan22ImageToVideoLatent',vae=['3',0],start_image=['4',0],width=w,height=h,length=length,batch_size=1),
        '8':n('ModelSamplingSD3',model=['1',0],shift=8),
        '9':n('KSampler',model=['8',0],positive=['5',0],negative=['6',0],latent_image=['7',0],seed=seed,steps=20 if quality=='draft' else 30,cfg=5,sampler_name='uni_pc',scheduler='simple',denoise=1),
        '10':n('VAEDecode',samples=['9',0],vae=['3',0]),
        '11':n('CreateVideo',images=['10',0],fps=24),
        '12':n('SaveVideo',video=['11',0],filename_prefix='MSS/wan',format='mp4',codec='h264')}

def diagnose():
    try:
        g=graph('placeholder.png',DEFAULT_PROMPT,2,'draft',0)
        for cls in {n['class_type'] for n in g.values()}:
            info=get('/object_info/'+cls).get(cls)
            if not info: raise RuntimeError('Nœud absent : '+cls)
            if cls in MODELS:
                field,model=MODELS[cls]; choices=info['input']['required'][field][0]
                if model not in choices: raise RuntimeError('Modèle absent : '+model)
        return {'ready':True,'message':'ComfyUI et modèles Wan détectés (GPU non testé).'}
    except Exception as e: return {'ready':False,'message':str(e)[:250]}

def generate(image,output,prompt,seconds,quality,progress=print,timeout=3600,reference='portrait'):
    # The only image sent is the selected local asset; no remote URL or user workflow.
    image=Path(image); output=Path(output); boundary=uuid.uuid4().hex; filename='mss-'+uuid.uuid4().hex+image.suffix.lower()
    body=(f'--{boundary}\r\nContent-Disposition: form-data; name="image"; filename="{filename}"\r\nContent-Type: application/octet-stream\r\n\r\n'.encode()+image.read_bytes()+f'\r\n--{boundary}--\r\n'.encode())
    uploaded=json.loads(request('/upload/image',body,'multipart/form-data; boundary='+boundary))
    name=uploaded['name']; sub=uploaded.get('subfolder',''); image_name=f'{sub}/{name}' if sub else name
    seed=secrets.randbelow(2**32); workflow=graph(image_name,prompt,seconds,quality,seed,reference)
    result=get('/prompt',{'prompt':workflow,'client_id':str(uuid.uuid4())})
    if result.get('node_errors'): raise RuntimeError('Workflow Wan refusé : '+str(result['node_errors'])[:300])
    pid=str(uuid.UUID(result['prompt_id'])); progress(f'Scène IA Wan — tâche {pid}, seed {seed}')
    output.with_suffix('.workflow.json').write_text(json.dumps({'prompt_id':pid,'workflow':workflow},indent=2),encoding='utf-8')
    deadline=time.monotonic()+timeout
    while time.monotonic()<deadline:
        record=get('/history/'+pid).get(pid)
        if record:
            if record.get('status',{}).get('status_str')=='error': raise RuntimeError('ComfyUI : génération échouée. Voir son journal (GPU, modèles).')
            outputs=record.get('outputs',{}).get('12',{})
            for entries in outputs.values():
                if not isinstance(entries,list): continue
                for item in entries:
                    if not isinstance(item,dict) or not item.get('filename','').lower().endswith('.mp4') or item.get('type')!='output': continue
                    q={k:item.get(k,'') for k in ('filename','subfolder','type')}
                    raw=request('/view?'+urlencode(q),limit=256*1024*1024)
                    if not raw: raise RuntimeError('Clip Wan vide.')
                    output.write_bytes(raw); return output
            if record.get('status',{}).get('completed'): raise RuntimeError('Wan terminé sans MP4 exploitable.')
        time.sleep(2)
    raise RuntimeError('Délai Wan dépassé : vérifier la tâche dans ComfyUI. Aucun remplacement par un zoom.')
