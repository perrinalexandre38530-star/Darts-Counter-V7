"""Optional, local post-production of individual generated shots, before titles.
No network calls. Intermediate PNGs are disposable; original clips are retained.
"""
import json, os, shutil, subprocess, tempfile
from fractions import Fraction
from pathlib import Path

GRADES={'none':None,'cinema':'eq=contrast=1.06:saturation=1.08:brightness=-0.015','soft':'eq=contrast=0.96:saturation=0.96:brightness=0.012'}
ENGINES=('wan','animate','liveportrait','ltx','blender')

def options(p):
    p=p.get('post',{})
    if not isinstance(p,dict): raise ValueError('Post-production invalide.')
    out={k:p.get(k,False) for k in ('rife','upscale')}
    out['grade']=p.get('grade','none')
    if any(type(out[k]) is not bool for k in ('rife','upscale')) or not isinstance(out['grade'],str) or out['grade'] not in GRADES: raise ValueError('Post-production invalide.')
    return out

def executable(env,name):
    v=os.environ.get(env) or shutil.which(name)
    if not v: return None
    p=Path(v).expanduser().resolve()
    return p if p.is_file() else None

def config(kind):
    if kind=='rife':
        exe=executable('MSS_RIFE_EXE','rife-ncnn-vulkan')
        folder=Path(os.environ.get('MSS_RIFE_MODEL',str(exe.parent/'rife-v4.6') if exe else '')).expanduser().resolve()
        required=['flownet.param','flownet.bin']
        valid='rife-v4' in folder.name
    else:
        exe=executable('MSS_ESRGAN_EXE','realesrgan-ncnn-vulkan')
        folder=Path(os.environ.get('MSS_ESRGAN_MODELS',str(exe.parent/'models') if exe else '')).expanduser().resolve()
        required=['realesr-animevideov3-x2.param','realesr-animevideov3-x2.bin']
        valid=True
    ready=bool(exe and valid and all((folder/n).is_file() and (folder/n).stat().st_size>0 for n in required))
    return exe,folder,ready

def diagnose():
    return {k:{'ready':config(k)[2],'message':'Exécutable et modèles détectés — calcul GPU non testé' if config(k)[2] else 'Exécutable ou modèles absents (README_P6_6.md)'} for k in ('rife','upscale')}

def run(args, cwd=None, timeout=3600):
    p=subprocess.run(list(map(str,args)),cwd=cwd,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=timeout)
    if p.returncode: raise RuntimeError(f'{Path(str(args[0])).name} : '+p.stderr.decode('utf-8','replace')[-1200:])
    return p.stdout

def probe(path):
    data=json.loads(run(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=avg_frame_rate,width,height,duration,nb_frames','-of','json',path],timeout=30))['streams'][0]
    return data,Fraction(data['avg_frame_rate'])

def pngs(folder,n=None):
    files=sorted(folder.glob('*.png'),key=lambda p:int(p.stem) if p.stem.isdigit() else -1)
    if not files or any(not p.stem.isdigit() or p.stat().st_size==0 for p in files) or (n is not None and len(files)!=n): raise RuntimeError('Post-production : séquence PNG incomplète.')
    if len({int(p.stem) for p in files})!=len(files): raise RuntimeError('Images dupliquées.')
    return files

def render(source, dest, frames, opts, progress=print):
    """Produce exactly frames at 30 fps. No interpolation across scene cuts."""
    source,dest=Path(source).resolve(),Path(dest).resolve()
    if dest.exists(): raise FileExistsError(dest)
    if not 30<=frames<=300: raise ValueError('Post-production : 1 à 10 s par plan généré.')
    info,fps=probe(source)
    if not 1<=fps<=120: raise ValueError('Cadence source invalide.')
    duration=info.get('duration'); expected=frames/30
    if duration and duration!='N/A' and float(duration)+max(1/float(fps),.10)<expected: raise RuntimeError('Post-production : source trop courte.')
    ff=['ffmpeg','-hide_banner','-loglevel','error','-nostdin','-y','-filter_threads','2']
    grade=GRADES[opts['grade']]
    with tempfile.TemporaryDirectory(prefix='mss-post-',dir=dest.parent) as tmp:
        t=Path(tmp); inp=t/'input'; inp.mkdir()
        use_rife=opts['rife'] and fps<30
        if opts['rife'] and not use_rife: progress('Post-production : RIFE inutile (source ≥30 FPS).')
        for k,on in [('rife',use_rife),('upscale',opts['upscale'])]:
            if on and not config(k)[2]: raise RuntimeError(f'{k} indisponible : installer le moteur et ses modèles.')
        if use_rife or opts['upscale']:
            # Cap source sizes for safe scratch storage; 2x upscale max 2560 long edge.
            if max(info['width'],info['height'])>1920: raise ValueError('Plan natif trop grand pour cette version du traitement.')
            if opts['upscale'] and max(info['width'],info['height'])>1280: raise ValueError('Upscale 2x réservé aux sources ≤1280 px côté long.')
            rate=fps if use_rife else Fraction(30)
            count=round(Fraction(frames,30)*rate)
            if count<2: raise ValueError('Deux images source minimum.')
            pixel_bytes=info['width']*info['height']*4
            reserve=pixel_bytes*(count+(4*count if opts['upscale'] else 0)+(frames*(4 if opts['upscale'] else 1) if use_rife else 0))+256*1024**2
            if shutil.disk_usage(t).free<reserve: raise RuntimeError('Espace libre insuffisant pour les images temporaires de post-production.')
            # Allow at most one source-frame of tail padding; validate full decoded sequence.
            run([*ff,'-i',source,'-an','-vf',f'fps={rate},tpad=stop_mode=clone:stop_duration={1/float(rate):.8f}','-frames:v',count,'-threads','2',inp/'%06d.png'])
            pngs(inp,count)
            if opts['upscale']:
                progress('Post-production : Real-ESRGAN 2× (images du plan)…')
                exe,model,_=config('upscale'); out=t/'upscale';out.mkdir()
                run([exe,'-i',inp,'-o',out,'-m',model,'-n','realesr-animevideov3','-s','2','-f','png','-j','1:1:1'],cwd=exe.parent)
                pngs(out,count);inp=out
            if use_rife:
                progress('Post-production : RIFE, interpolation vers 30 FPS…')
                exe,model,_=config('rife');out=t/'rife';out.mkdir()
                run([exe,'-i',inp,'-o',out,'-m',model,'-n',frames,'-f','%06d.png','-j','1:1:1'],cwd=exe.parent)
                pngs(out,frames);inp=out
            files=pngs(inp,frames); seq=t/'sequence';seq.mkdir()
            for i,p in enumerate(files,1): p.rename(seq/f'{i:06d}.png')
            args=['-framerate','30','-i',seq/'%06d.png']
            vf=[]
        else:
            args=['-i',source];vf=['fps=30','tpad=stop_mode=clone:stop_duration=0.1']
        if grade: vf.append(grade)
        vf+=['scale=trunc(iw/2)*2:trunc(ih/2)*2','setsar=1','format=yuv420p']
        result=t/'result.mp4'
        run([*ff,*args,'-an','-vf',','.join(vf),'-frames:v',frames,'-c:v','libx264','-threads','2','-crf','17','-preset','fast',result])
        final,rate=probe(result)
        if rate!=30 or final.get('nb_frames')!=str(frames): raise RuntimeError('Post-production : cadence ou durée incorrecte.')
        if opts['upscale'] and (final['width'],final['height'])!=(2*info['width'],2*info['height']): raise RuntimeError('Real-ESRGAN : résolution 2× non confirmée.')
        result.replace(dest)
    return dest
