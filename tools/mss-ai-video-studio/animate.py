"""Wan 2.2 Animate MOVE mode, local ComfyUI. No cloud fallback."""
import json, math, secrets, subprocess, time, uuid
from pathlib import Path
from urllib.parse import urlencode
import wan

MODEL='Wan2_2-Animate-14B_fp8_e4m3fn_scaled_KJ.safetensors'
MODELS={'UNETLoader':('unet_name',MODEL),'CLIPLoader':('clip_name','umt5_xxl_fp8_e4m3fn_scaled.safetensors'),'VAELoader':('vae_name','wan_2.1_vae.safetensors'),'CLIPVisionLoader':('clip_name','clip_vision_h.safetensors')}
DEFAULT_PROMPT='The same stylized female sports presenter from the reference image, faithfully following the driving body pose and facial expression, stable outfit, consistent identity, steady sports studio lighting.'
FPS=16

def settings(seconds,quality):
    if not math.isfinite(seconds) or not 1<=seconds<=5 or quality not in ('draft','quality','studio'): raise ValueError('Animate : 1 à 5 s, draft, quality ou studio.')
    w,h={'draft':(384,640),'quality':(432,768),'studio':(720,1280)}[quality]
    return w,h,4*math.ceil(seconds*FPS/4)+1

def graph(image,video,prompt,seconds,quality,seed):
    w,h,length=settings(seconds,quality)
    def n(cls,**inputs):return {'class_type':cls,'inputs':inputs}
    dw=dict(resolution=512,bbox_detector='yolox_l.onnx',pose_estimator='dw-ll_ucoco_384_bs5.torchscript.pt',scale_stick_for_xinsr_cn='disable')
    return {
      '1':n('UNETLoader',unet_name=MODEL,weight_dtype='default'),
      '2':n('CLIPLoader',clip_name=MODELS['CLIPLoader'][1],type='wan',device='default'),
      '3':n('VAELoader',vae_name=MODELS['VAELoader'][1]),
      '4':n('LoadImage',image=image),
      '5':n('CLIPTextEncode',clip=['2',0],text=prompt),
      '6':n('CLIPTextEncode',clip=['2',0],text=wan.NEGATIVE),
      '7':n('LoadVideo',file=video),
      '8':n('GetVideoComponents',video=['7',0]),
      '9':n('DWPreprocessor',image=['8',0],detect_body='enable',detect_hand='enable',detect_face='disable',**dw),
      '10':n('DWPreprocessor',image=['8',0],detect_body='disable',detect_hand='disable',detect_face='enable',**dw),
      '11':n('CLIPVisionLoader',clip_name=MODELS['CLIPVisionLoader'][1]),
      '12':n('CLIPVisionEncode',clip_vision=['11',0],image=['4',0],crop='center'),
      '13':n('WanAnimateToVideo',positive=['5',0],negative=['6',0],vae=['3',0],reference_image=['4',0],clip_vision_output=['12',0],pose_video=['9',0],face_video=['10',0],width=w,height=h,length=length,batch_size=1,continue_motion_max_frames=5,video_frame_offset=0),
      '14':n('ModelSamplingSD3',model=['1',0],shift=8),
      '15':n('KSampler',model=['14',0],positive=['13',0],negative=['13',1],latent_image=['13',2],seed=seed,steps=20 if quality=='draft' else 30,cfg=5,sampler_name='uni_pc',scheduler='simple',denoise=1),
      '16':n('TrimVideoLatent',samples=['15',0],trim_amount=['13',3]),
      '17':n('VAEDecode',samples=['16',0],vae=['3',0]),
      '18':n('ImageFromBatch',image=['17',0],batch_index=['13',4],length=length),
      '19':n('CreateVideo',images=['18',0],fps=FPS),
      '20':n('SaveVideo',video=['19',0],filename_prefix='MSS/animate',format='mp4',codec='h264')}

def diagnose():
    try:
        g=graph('placeholder.png','placeholder.mp4',DEFAULT_PROMPT,2,'draft',0)
        checked={}
        for node in g.values():
            cls=node['class_type']
            if cls not in checked: checked[cls]=wan.get('/object_info/'+cls).get(cls)
            info=checked[cls]
            if not info:raise RuntimeError('Nœud absent : '+cls)
            required=info['input'].get('required',{}); optional=info['input'].get('optional',{})
            for field,value in node['inputs'].items():
                spec=required.get(field,optional.get(field))
                if spec is None:raise RuntimeError(f'Nœud incompatible : {cls}.{field}')
                if isinstance(value,str) and isinstance(spec[0],list) and cls not in ('LoadImage','LoadVideo') and value not in spec[0]:raise RuntimeError(f'Option/modèle absent : {cls}.{field} = {value}')
            missing=set(required)-set(node['inputs'])
            if missing:raise RuntimeError(f'Nœud incompatible : {cls} nécessite {sorted(missing)}')
        return {'ready':True,'message':'Nœuds et modèles déclarés détectés. GPU et pose non testés.'}
    except Exception as e:return {'ready':False,'message':str(e)[:250]}

def upload(path):
    path=Path(path); boundary=uuid.uuid4().hex; filename='mss-'+uuid.uuid4().hex+path.suffix.lower()
    body=(f'--{boundary}\r\nContent-Disposition: form-data; name="image"; filename="{filename}"\r\nContent-Type: application/octet-stream\r\n\r\n'.encode()+path.read_bytes()+f'\r\n--{boundary}--\r\n'.encode())
    u=json.loads(wan.request('/upload/image',body,'multipart/form-data; boundary='+boundary))
    return '/'.join(filter(None,[u.get('subfolder',''),u['name']]))

def generate(image,driver,output,prompt,seconds,quality,start=0,progress=print,timeout=7200):
    w,h,length=settings(seconds,quality); output=Path(output); driver=Path(driver)
    if not math.isfinite(start) or start<0:raise ValueError('Début mouvement invalide.')
    if output.exists():raise FileExistsError(output)
    # Normalize the driving sequence to exact conditioning FPS and aspect; keep it private in the job folder.
    normalized=output.with_suffix('.driver.mp4')
    vf=f'fps={FPS},scale={w}:{h}:force_original_aspect_ratio=decrease,pad={w}:{h}:(ow-iw)/2:(oh-ih)/2,setsar=1,tpad=stop_mode=clone:stop_duration=0.25'
    p=subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-nostdin','-n','-ss',str(start),'-i',str(driver),'-an','-vf',vf,'-frames:v',str(length),'-c:v','libx264','-threads','2','-pix_fmt','yuv420p',str(normalized)],capture_output=True,text=True,timeout=120)
    if p.returncode:raise RuntimeError('Préparation mouvement : '+p.stderr[-500:])
    check=subprocess.run(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=nb_frames','-of','csv=p=0',str(normalized)],capture_output=True,text=True,timeout=20)
    if check.returncode or check.stdout.strip()!=str(length):raise RuntimeError('Vidéo de mouvement trop courte ou incomplète.')
    reference=output.with_suffix('.reference.png')
    p=subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-nostdin','-n','-i',str(image),'-vf',f'scale={w}:{h}:force_original_aspect_ratio=decrease,pad={w}:{h}:(ow-iw)/2:(oh-ih)/2,setsar=1','-frames:v','1','-threads','2',str(reference)],capture_output=True,text=True,timeout=60)
    if p.returncode:raise RuntimeError('Préparation identité : '+p.stderr[-500:])
    seed=secrets.randbelow(2**32); g=graph(upload(reference),upload(normalized),prompt,seconds,quality,seed)
    result=wan.get('/prompt',{'prompt':g,'client_id':str(uuid.uuid4())})
    if result.get('node_errors'):raise RuntimeError('Workflow Animate refusé : '+str(result['node_errors'])[:300])
    pid=str(uuid.UUID(result['prompt_id'])); progress(f'Scène IA Animate — tâche {pid}, seed {seed}')
    output.with_suffix('.workflow.json').write_text(json.dumps({'prompt_id':pid,'workflow':g,'driver_start':start,'fps':FPS},indent=2),encoding='utf-8')
    deadline=time.monotonic()+timeout
    while time.monotonic()<deadline:
        record=wan.get('/history/'+pid).get(pid)
        if record:
            if record.get('status',{}).get('status_str')=='error':raise RuntimeError('ComfyUI Animate : génération échouée. Voir journal GPU / pose.')
            for entries in record.get('outputs',{}).get('20',{}).values():
                if not isinstance(entries,list):continue
                for item in entries:
                    if not isinstance(item,dict) or item.get('type')!='output' or not item.get('filename','').lower().endswith('.mp4'):continue
                    raw=wan.request('/view?'+urlencode({k:item.get(k,'') for k in ('filename','subfolder','type')}),limit=256*1024*1024)
                    if not raw:raise RuntimeError('Clip Animate vide.')
                    with output.open('xb') as f:f.write(raw)
                    return output
            if record.get('status',{}).get('completed'):raise RuntimeError('Animate terminé sans MP4 exploitable.')
        time.sleep(2)
    raise RuntimeError('Délai Animate dépassé : vérifier la tâche ComfyUI avant de relancer. Aucun fallback 2D.')
