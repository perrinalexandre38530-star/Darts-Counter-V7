"""Local LivePortrait and MuseTalk CLI adapters. No remote inference or fallback."""
import json, os, shutil, subprocess, tempfile
from pathlib import Path

FILES={
 'liveportrait':['inference.py', *['pretrained_weights/liveportrait/base_models/'+x+'.pth' for x in ('appearance_feature_extractor','motion_extractor','spade_generator','warping_module')], 'pretrained_weights/liveportrait/landmark.onnx','pretrained_weights/liveportrait/retargeting_models/stitching_retargeting_module.pth','pretrained_weights/insightface/models/buffalo_l/2d106det.onnx','pretrained_weights/insightface/models/buffalo_l/det_10g.onnx'],
 'musetalk':['scripts/inference.py','models/musetalkV15/unet.pth','models/musetalkV15/musetalk.json','models/whisper/config.json']}

def configuration(engine):
    prefix='MSS_VIDEO_'+engine.upper()
    root=os.environ.get(prefix+'_ROOT'); python=os.environ.get(prefix+'_PYTHON')
    if not root or not python: raise RuntimeError(f'Définir {prefix}_ROOT et {prefix}_PYTHON.')
    repo=Path(root).resolve(); exe=Path(python).resolve()
    if not Path(python).is_absolute() or not exe.is_file() or not repo.is_dir(): raise RuntimeError('Dossier ou Python dédié introuvable (chemin absolu).')
    missing=[x for x in FILES[engine] if not (repo/x).is_file()]
    if missing: raise RuntimeError('Fichiers manquants : '+', '.join(missing))
    return repo,exe

def diagnose():
    result={}
    for engine in FILES:
        try:
            repo,exe=configuration(engine)
            result[engine]={'ready':True,'message':'Fichiers principaux détectés ; dépendances, GPU et détection du visage à valider.'}
        except Exception as e: result[engine]={'ready':False,'message':str(e)[:250]}
    return result

def run(cmd,cwd=None,timeout=120):
    env={**os.environ,'HF_HUB_OFFLINE':'1','TRANSFORMERS_OFFLINE':'1'}
    p=subprocess.run(list(map(str,cmd)),cwd=cwd,env=env,capture_output=True,text=True,encoding='utf-8',errors='replace',timeout=timeout)
    if p.returncode: raise RuntimeError((p.stderr or p.stdout)[-800:] or f'Code {p.returncode}')
    return p

def probe(path):
    p=run(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=duration,width,height','-of','json',path])
    try:
        s=json.loads(p.stdout)['streams'][0]; return float(s['duration']),int(s['width']),int(s['height'])
    except (ValueError,KeyError,IndexError) as e: raise RuntimeError('Clip vidéo illisible ou durée inconnue.') from e

def normalize(source,output,frames,start=0,allow_short=0):
    duration,_,_=probe(source)
    if duration-start+allow_short+0.001<frames/30: raise RuntimeError('Clip de mouvement trop court ou incomplet.')
    run(['ffmpeg','-hide_banner','-loglevel','error','-nostdin','-n','-ss',str(start),'-i',source,'-an','-vf','fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2,setsar=1,tpad=stop_mode=clone:stop_duration=0.1','-frames:v',str(frames),'-c:v','libx264','-threads','2','-pix_fmt','yuv420p',output])
    count=run(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=nb_frames','-of','csv=p=0',output]).stdout.strip()
    if count!=str(frames): raise RuntimeError('Clip normalisé incomplet.')
    return output

def liveportrait(image,driver,output,frames,start=0,region='all',progress=print):
    if region not in ('all','exp','pose','eyes') or not 30<=frames<=150: raise ValueError('LivePortrait : région ou durée invalide.')
    repo,exe=configuration('liveportrait'); output=Path(output).resolve()
    with tempfile.TemporaryDirectory(prefix='mss_face_',dir=repo) as tmp:
        work=Path(tmp); rel=work.relative_to(repo)
        run(['ffmpeg','-hide_banner','-loglevel','error','-nostdin','-n','-i',image,'-frames:v','1','-threads','2',work/'identity.png'])
        normalize(driver,work/'driver.mp4',frames,start)
        progress('Scène IA LivePortrait — transfert des expressions')
        r=run([exe,'inference.py','-s',rel/'identity.png','-d',rel/'driver.mp4','-o',rel/'out','--animation_region',region,'--flag_crop_driving_video'],repo,7200)
        (output.with_suffix('.log')).write_text(r.stdout+'\n'+r.stderr,encoding='utf-8')
        raw=work/'out'/'identity--driver.mp4'
        if not raw.is_file(): raise RuntimeError('LivePortrait : aucun résultat final (visage non détecté ?).')
        normalize(raw,output,frames,allow_short=2/30)
    return output

def musetalk(video,voice,output,frames,progress=print):
    if not 30<=frames<=150: raise ValueError('MuseTalk : durée de 1 à 5 s.')
    repo,exe=configuration('musetalk'); output=Path(output).resolve()
    with tempfile.TemporaryDirectory(prefix='mss_face_',dir=repo) as tmp:
        work=Path(tmp); rel=work.relative_to(repo)
        normalize(video,work/'source.mp4',frames,allow_short=2/30)
        shutil.copyfile(voice,work/'voice.wav')
        # JSON is a valid YAML subset; use only safe relative filenames for upstream shell calls.
        (work/'task.yaml').write_text(json.dumps({'mss':{'video_path':(rel/'source.mp4').as_posix(),'audio_path':(rel/'voice.wav').as_posix(),'result_name':'synced.mp4'}}),encoding='utf-8')
        progress('Scène IA MuseTalk — synchronisation des lèvres')
        r=run([exe,'-m','scripts.inference','--inference_config',rel/'task.yaml','--result_dir',rel/'out','--version','v15','--unet_model_path','models/musetalkV15/unet.pth','--unet_config','models/musetalkV15/musetalk.json','--fps','30','--batch_size','2','--use_float16'],repo,7200)
        (output.with_suffix('.log')).write_text(r.stdout+'\n'+r.stderr,encoding='utf-8')
        raw=work/'out'/'v15'/'synced.mp4'
        if not raw.is_file() or 'Error occurred during processing:' in r.stdout: raise RuntimeError('MuseTalk : génération échouée. Voir journal du moteur.')
        normalize(raw,output,frames,allow_short=2/30)
    return output
