"""Local LTX-Video 0.9.5 ComfyUI core graph; no API nodes or cloud fallback."""
import json, math, os, secrets, time, uuid, subprocess
from pathlib import Path
from urllib.parse import urlencode
import wan
from animate import upload
FPS=24
DEFAULT_PROMPT='A cinematic sports commercial, dynamic natural movement, dramatic stadium lighting, smooth tracking camera, clean composition, no lettering or watermarks.'

def settings(seconds,quality,fmt):
    if not math.isfinite(seconds) or not 1<=seconds<=5 or quality not in ('draft','quality') or fmt not in ('9:16','16:9','1:1'):
        raise ValueError('LTX : 1 à 5 s, draft/quality, format MSS.')
    short,long=(384,672) if quality=='draft' else (576,1024)
    w,h={'9:16':(short,long),'16:9':(long,short),'1:1':(short,short)}[fmt]
    return w,h,8*math.ceil(seconds*FPS/8)+1

def graph(image,prompt,seconds,quality,fmt,seed):
    w,h,length=settings(seconds,quality,fmt)
    def n(cls,**inputs):return {'class_type':cls,'inputs':inputs}
    model=os.environ.get('MSS_LTX_CHECKPOINT','ltx-video-2b-v0.9.5.safetensors')
    encoder=os.environ.get('MSS_LTX_ENCODER','t5xxl_fp16.safetensors')
    g={'1':n('CheckpointLoaderSimple',ckpt_name=model),'2':n('CLIPLoader',clip_name=encoder,type='ltxv',device='default'),
       '3':n('CLIPTextEncode',clip=['2',0],text=prompt),'4':n('CLIPTextEncode',clip=['2',0],text=wan.NEGATIVE)}
    if image:
        g['5']=n('LoadImage',image=image)
        g['6']=n('LTXVImgToVideo',positive=['3',0],negative=['4',0],vae=['1',2],image=['5',0],width=w,height=h,length=length,batch_size=1,strength=0.85)
        pos,neg,latent=['6',0],['6',1],['6',2]
    else:
        g['6']=n('EmptyLTXVLatentVideo',width=w,height=h,length=length,batch_size=1)
        pos,neg,latent=['3',0],['4',0],['6',0]
    g.update({'7':n('LTXVConditioning',positive=pos,negative=neg,frame_rate=FPS),
              '8':n('KSamplerSelect',sampler_name='euler'),
              '9':n('LTXVScheduler',steps=20 if quality=='draft' else 35,max_shift=2.05,base_shift=0.95,stretch=True,terminal=0.1,latent=latent),
              '10':n('SamplerCustom',model=['1',0],positive=['7',0],negative=['7',1],sampler=['8',0],sigmas=['9',0],latent_image=latent,add_noise=True,noise_seed=seed,cfg=3),
              '11':n('VAEDecode',samples=['10',0],vae=['1',2]),'12':n('CreateVideo',images=['11',0],fps=FPS),
              '13':n('SaveVideo',video=['12',0],filename_prefix='MSS/ltx',format='mp4',codec='h264')})
    return g

def diagnose():
    try:
        # Per-node bounded local requests, shared schema cache.
        info={}
        for image in (None,'placeholder.png'):
            for node in graph(image,DEFAULT_PROMPT,2,'draft','9:16',0).values():
                cls=node['class_type']
                if cls not in info:info[cls]=wan.get('/object_info/'+cls).get(cls)
                schema=info[cls]
                if not schema:raise RuntimeError('Nœud absent : '+cls)
                required=schema['input'].get('required',{}); optional=schema['input'].get('optional',{})
                for field,value in node['inputs'].items():
                    spec=required.get(field,optional.get(field))
                    if spec is None:raise RuntimeError(f'Nœud incompatible : {cls}.{field}')
                    if isinstance(value,str) and isinstance(spec[0],list) and cls!='LoadImage' and value not in spec[0]:raise RuntimeError(f'Option/modèle absent : {cls}.{field} = {value}')
                if set(required)-set(node['inputs']):raise RuntimeError(f'Nœud incompatible : {cls} nécessite {sorted(set(required)-set(node["inputs"]))}')
        return {'ready':True,'message':'Nœuds et modèles LTX 0.9.x détectés ; GPU non testé.'}
    except Exception as e:return {'ready':False,'message':str(e)[:250]}

def generate(image,output,prompt,seconds,quality,fmt,progress=print,timeout=7200):
    w,h,length=settings(seconds,quality,fmt); output=Path(output)
    if output.exists():raise FileExistsError(output)
    if not isinstance(prompt,str) or not prompt.strip() or len(prompt)>1000:raise ValueError('Prompt LTX invalide.')
    name=None
    if image:
        reference=output.with_suffix('.reference.png')
        p=subprocess.run(['ffmpeg','-v','error','-nostdin','-n','-i',str(image),'-vf',f'scale={w}:{h}:force_original_aspect_ratio=decrease,pad={w}:{h}:(ow-iw)/2:(oh-ih)/2,setsar=1','-frames:v','1','-threads','2',str(reference)],capture_output=True,timeout=60)
        if p.returncode:raise RuntimeError('Préparation référence LTX : '+p.stderr.decode(errors='replace')[-300:])
        name=upload(reference)
    seed=secrets.randbelow(2**32); g=graph(name,prompt,seconds,quality,fmt,seed)
    result=wan.get('/prompt',{'prompt':g,'client_id':str(uuid.uuid4())})
    if result.get('node_errors'):raise RuntimeError('Workflow LTX refusé : '+str(result['node_errors'])[:300])
    pid=str(uuid.UUID(result['prompt_id'])); progress(f'Scène IA LTX — tâche {pid}, seed {seed}')
    output.with_suffix('.workflow.json').write_text(json.dumps({'prompt_id':pid,'workflow':g,'fps':FPS},indent=2),encoding='utf-8')
    deadline=time.monotonic()+timeout
    while time.monotonic()<deadline:
        record=wan.get('/history/'+pid).get(pid)
        if record:
            if record.get('status',{}).get('status_str')=='error':raise RuntimeError('ComfyUI LTX : génération échouée. Voir journal GPU / modèles.')
            for entries in record.get('outputs',{}).get('13',{}).values():
                if not isinstance(entries,list):continue
                for item in entries:
                    if not isinstance(item,dict) or item.get('type')!='output' or not item.get('filename','').lower().endswith('.mp4'):continue
                    raw=wan.request('/view?'+urlencode({k:item.get(k,'') for k in ('filename','subfolder','type')}),limit=256*1024*1024)
                    if not raw:raise RuntimeError('Clip LTX vide.')
                    with output.open('xb') as f:f.write(raw)
                    return output
            if record.get('status',{}).get('completed'):raise RuntimeError('LTX terminé sans MP4 exploitable.')
        time.sleep(2)
    raise RuntimeError('Délai LTX dépassé : vérifier la tâche ComfyUI. Aucun fallback 2D.')
