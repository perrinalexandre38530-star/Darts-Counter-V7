"""Local speech synthesis and bounded timeline mix (no cloud)."""
import importlib.util, math, os, shutil, subprocess, sys, wave
from pathlib import Path

def readiness():
    model=os.environ.get('MSS_VIDEO_PIPER_MODEL','')
    return {'piper':bool(model and Path(model).is_file() and Path(model+'.json').is_file() and importlib.util.find_spec('piper')),'espeak':bool(shutil.which('espeak-ng') or shutil.which('espeak')),'music':bool(os.environ.get('MSS_VIDEO_MUSIC') and Path(os.environ['MSS_VIDEO_MUSIC']).is_file())}

def synth(text,out,engine):
    if engine=='piper':
        if not readiness()['piper']: raise RuntimeError('Piper non configuré : définir MSS_VIDEO_PIPER_MODEL (ONNX + JSON).')
        cmd=[sys.executable,'-m','piper','-m',os.environ['MSS_VIDEO_PIPER_MODEL'],'-f',str(out),'--',text]
    elif engine=='espeak':
        exe=shutil.which('espeak-ng') or shutil.which('espeak')
        if not exe: raise RuntimeError('eSpeak indisponible.')
        cmd=[exe,'-v','fr','-s','155','-w',str(out),'--',text]
    else: raise ValueError('Moteur vocal inconnu.')
    p=subprocess.run(cmd,capture_output=True,timeout=120)
    if p.returncode or not out.is_file(): raise RuntimeError('Échec synthèse vocale : '+p.stderr.decode(errors='replace')[-300:])
    with wave.open(str(out),'rb') as f: return f.getnframes()/f.getframerate()

def mix_args(project,scenes,total,transition,temp,music,volume,progress):
    engine=project.get('voice','none')
    if engine not in ('none','piper','espeak'): raise ValueError('Voix inconnue.')
    args=[]; filters=[]; labels=[]; idx=1; offset=0; overlap=12 if transition=='dissolve' else 0
    for i,s in enumerate(scenes):
        frames=round(float(s.get('seconds',5))*30)
        if engine!='none' and s.get('kind')=='awena' and s.get('script'):
            start=offset+(overlap if i else 0); end=offset+frames-(overlap if i<len(scenes)-1 else 0); slot=(end-start)/30
            out=temp/f'voice{i:03d}.wav'; progress(f'Scène {i+1} — synthèse {engine}')
            duration=synth(s['script'],out,engine); speed=max(1,duration/slot*1.01)
            if speed>1.35: raise RuntimeError(f'Scène {i+1} : voix {duration:.1f} s pour {slot:.1f} s. Allonger la scène ou raccourcir le texte.')
            args+=['-i',out]; label=f'a{idx}'; filters.append(f'[{idx}:a]atempo={speed:.5f},aresample=48000,aformat=channel_layouts=stereo,adelay={round(start*1000/30)}:all=1,apad,atrim=duration={total}[{label}]'); labels.append(label); idx+=1
        if s.get('kind')=='clip' and s.get('keepAudio'):
            args+=['-ss',str(s.get('start',0)),'-i',s['image']];label=f'a{idx}';dur=frames/30
            fades=(f',afade=t=in:st=0:d={overlap/30}' if overlap and i else '')+(f',afade=t=out:st={dur-overlap/30}:d={overlap/30}' if overlap and i<len(scenes)-1 else '')
            filters.append(f'[{idx}:a]aresample=48000,aformat=channel_layouts=stereo,atrim=duration={dur},asetpts=PTS-STARTPTS{fades},adelay={round(offset*1000/30)}:all=1,apad,atrim=duration={total}[{label}]');labels.append(label);idx+=1
        offset+=frames-(overlap if i<len(scenes)-1 else 0)
    if music:
        args+=['-stream_loop','-1','-i',music]; label=f'a{idx}'; filters.append(f'[{idx}:a]aresample=48000,aformat=channel_layouts=stereo,volume={volume},atrim=duration={total},afade=t=out:st={max(0,total-.5)}:d={min(.5,total)}[{label}]'); labels.append(label)
    if not labels: return ['-map','0:v:0','-an']
    filters.append(''.join(f'[{x}]' for x in labels)+f'amix=inputs={len(labels)}:duration=longest:normalize=0,alimiter=limit=0.95,atrim=duration={total}[mix]')
    return [*args,'-filter_complex',';'.join(filters),'-map','0:v:0','-map','[mix]','-c:a','aac','-b:a','192k','-t',str(total)]
