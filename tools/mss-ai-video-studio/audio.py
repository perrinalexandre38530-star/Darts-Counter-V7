"""Local speech synthesis and bounded timeline mix (no cloud)."""
import importlib.util, math, os, shutil, subprocess, sys, wave
from pathlib import Path

LOCALES=('ar','cs','da','de','en','es','fr','hi','hr','is','it','ja','nl','no','pl','pt','ro','ru','sr','sv','tr','zh')

def espeak_voices():
    exe=shutil.which('espeak-ng') or shutil.which('espeak')
    if not exe: return {}
    try:
        p=subprocess.run([exe,'--voices'],capture_output=True,timeout=4)
        if p.returncode: return {}
        codes={line.split()[1] for line in p.stdout.decode(errors='replace').splitlines() if len(line.split())>=2 and line.split()[0].isdigit()}
        aliases={'fr':('fr','fr-fr'),'pt':('pt-pt','pt'),'no':('nb','no'),'zh':('cmn','zh'),'en':('en','en-gb','en-us')}
        return {l:next(c for c in aliases.get(l,(l,)) if c in codes) for l in LOCALES if any(c in codes for c in aliases.get(l,(l,)))}
    except (OSError,subprocess.TimeoutExpired): return {}

def readiness():
    model=os.environ.get('MSS_VIDEO_PIPER_MODEL','')
    return {'piper':bool(model and Path(model).is_file() and Path(model+'.json').is_file() and importlib.util.find_spec('piper')),'espeak':bool(shutil.which('espeak-ng') or shutil.which('espeak')),'espeakLocales':list(espeak_voices()),'music':bool(os.environ.get('MSS_VIDEO_MUSIC') and Path(os.environ['MSS_VIDEO_MUSIC']).is_file())}

def synth(text,out,engine,locale="fr"):
    if engine=='piper':
        if not readiness()['piper']: raise RuntimeError('Piper non configuré : définir MSS_VIDEO_PIPER_MODEL (ONNX + JSON).')
        cmd=[sys.executable,'-m','piper','-m',os.environ['MSS_VIDEO_PIPER_MODEL'],'-f',str(out),'--',text]
    elif engine=='espeak':
        exe=shutil.which('espeak-ng') or shutil.which('espeak')
        if not exe: raise RuntimeError('eSpeak indisponible.')
        voice=espeak_voices().get(locale)
        if not voice: raise RuntimeError('Voix eSpeak indisponible pour '+locale)
        cmd=[exe,'-v',voice,'-s','155','-b','1','-w',str(out),'--stdin']
    else: raise ValueError('Moteur vocal inconnu.')
    p=subprocess.run(cmd,input=text.encode("utf-8") if engine=="espeak" else None,capture_output=True,timeout=120)
    if p.returncode or not out.is_file(): raise RuntimeError('Échec synthèse vocale : '+p.stderr.decode(errors='replace')[-300:])
    with wave.open(str(out),'rb') as f: return f.getnframes()/f.getframerate()

def mix_args(project,scenes,total,transition,temp,music,volume,progress,lip_tracks=None):
    lip_tracks={} if lip_tracks is None else lip_tracks
    engine=project.get('voice','none')
    if engine not in ('none','piper','espeak'): raise ValueError('Voix inconnue.')
    args=[]; filters=[]; labels=[]; idx=1; offset=0; overlap=12 if transition=='dissolve' else 0
    for i,s in enumerate(scenes):
        frames=round(float(s.get('seconds',5))*30)
        if engine!='none' and s.get('kind') in ('awena','poster') and s.get('script'):
            start=offset+(overlap if i else 0); end=offset+frames-(overlap if i<len(scenes)-1 else 0); slot=(end-start)/30
            out=temp/f'voice{i:03d}.wav'; progress(f'Scène {i+1} — synthèse {engine}')
            duration=synth(s['script'],out,engine,project.get('locale','fr')); speed=max(1,duration/slot*1.01)
            if speed>1.35: raise RuntimeError(f'Scène {i+1} : voix {duration:.1f} s pour {slot:.1f} s. Allonger la scène ou raccourcir le texte.')
            if s.get('lipSync'):
                # A full-scene track including silent transition handles. Same PCM drives lips and final mix.
                aligned=temp/f'lip{i:03d}.wav'; pre=(start-offset)*1600
                p=subprocess.run(['ffmpeg','-v','error','-nostdin','-n','-i',str(out),'-af',f'atempo={speed:.5f},aresample=48000,adelay={pre}S:all=1,apad=whole_len={frames*1600},atrim=end_sample={frames*1600},asetpts=N/SR/TB', '-ac','1','-c:a','pcm_s16le',str(aligned)],capture_output=True,timeout=120)
                if p.returncode: raise RuntimeError('Préparation voix lip-sync : '+p.stderr.decode(errors='replace')[-300:])
                lip_tracks[i]=aligned; out=aligned; speed=1; start=offset
            tempo='anull' if s.get('lipSync') else f'atempo={speed:.5f}'
            args+=['-i',out]; label=f'a{idx}'; filters.append(f'[{idx}:a]{tempo},aresample=48000,aformat=channel_layouts=stereo,adelay={start*1600}S:all=1,apad,atrim=duration={total}[{label}]'); labels.append(label); idx+=1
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
