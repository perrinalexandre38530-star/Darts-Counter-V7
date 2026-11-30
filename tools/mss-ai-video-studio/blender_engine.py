"""Local Blender CLI adapter. Fixed templates, no user-provided executable code."""
import json, os, re, shutil, subprocess, tempfile
from pathlib import Path

PRESETS=('logo','darts','arena')
CAMERAS=('orbit','dolly','hero')
QUALITY={'draft':360,'quality':720}

def executable():
    value=os.environ.get('MSS_VIDEO_BLENDER')
    if value: return shutil.which(value)
    exe=shutil.which('blender')
    if exe: return exe
    if os.name=='nt':
        root=Path(os.environ.get('ProgramFiles',r'C:\Program Files'))/'Blender Foundation'
        for p in sorted(root.glob('Blender */blender.exe'),reverse=True):
            if p.is_file(): return str(p)
    return None

def diagnose():
    exe=executable()
    if not exe: return {'ready':False,'message':'Blender absent : installer Blender 4.5 LTS ou définir MSS_VIDEO_BLENDER.'}
    try:
        p=subprocess.run([exe,'--version'],capture_output=True,text=True,timeout=8)
        m=re.search(r'Blender (\d+)\.(\d+)(?:\.(\d+))?',p.stdout)
        ready=p.returncode==0 and bool(m) and tuple(map(int,m.groups()[:2]))>=(4,0)
        return {'ready':ready,'version':m.group(0) if m else '', 'message':'Exécutable détecté ; rendu à vérifier.' if ready else 'Blender 4.0+ requis.'}
    except (OSError,subprocess.TimeoutExpired): return {'ready':False,'message':'Blender inaccessible.'}

def generate(output, preset, camera, quality, frames, fmt, logo=None, progress=print):
    if preset not in PRESETS or camera not in CAMERAS or quality not in QUALITY or fmt not in ('9:16','16:9','1:1') or type(frames)!=int or not 30<=frames<=300:
        raise ValueError('Paramètres Blender invalides.')
    exe=executable()
    if not exe: raise RuntimeError('Blender absent : configurer MSS_VIDEO_BLENDER.')
    output=Path(output).resolve()
    if output.exists(): raise FileExistsError(output)
    if preset=='logo' and (not logo or not Path(logo).is_file()): raise ValueError('Logo MSS manquant.')
    short=QUALITY[quality]; long=short*16//9; w,h={'9:16':(short,long),'16:9':(long,short),'1:1':(short,short)}[fmt]
    with tempfile.TemporaryDirectory(prefix='mss-blender-') as td:
        t=Path(td); config=t/'render.json'; scene=output.with_suffix('.blend')
        if scene.exists(): raise FileExistsError(scene)
        config.write_text(json.dumps(dict(preset=preset,camera=camera,width=w,height=h,frames=frames,samples=8 if quality=='draft' else 24,logo=str(Path(logo).resolve()) if logo else None,folder=str(t),blend=str(scene))),encoding='utf-8')
        script=Path(__file__).with_name('blender_scene.py')
        log=output.with_suffix('.log')
        progress('Scène 3D — construction Blender et rendu des images (CPU).')
        with log.open('w',encoding='utf-8') as f:
            p=subprocess.run([exe,'--background','--factory-startup','--disable-autoexec','--python-exit-code','1','--python',str(script),'--',str(config)],stdout=f,stderr=subprocess.STDOUT,timeout=14400)
        if p.returncode: raise RuntimeError('Échec Blender : consulter '+log.name+' — '+log.read_text(errors='replace')[-350:])
        if not scene.is_file() or any(not (t/f'frame{i:04d}.png').is_file() for i in range(1,frames+1)): raise RuntimeError('Rendu Blender incomplet.')
        p=subprocess.run(['ffmpeg','-v','error','-nostdin','-n','-framerate','30','-start_number','1','-i',str(t/'frame%04d.png'),'-frames:v',str(frames),'-c:v','libx264','-threads','2','-pix_fmt','yuv420p','-movflags','+faststart',str(output)],capture_output=True,timeout=600)
        if p.returncode: raise RuntimeError('Encodage Blender : '+p.stderr.decode(errors='replace')[-350:])
    return output
