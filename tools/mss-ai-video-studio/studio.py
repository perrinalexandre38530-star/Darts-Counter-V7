"""MSS AI VIDEO STUDIO P1 — local image-to-video renderer, Python 3.10+."""
import argparse
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import textwrap
from audio import mix_args
from wan import generate, DEFAULT_PROMPT
import animate
import face
import ltx
import blender_engine
import postproduction
from effects import MOTIONS, TRANSITIONS, motion_filter, fade_filter, total_frames, dissolve_graph, awena_filter

FORMATS = {'16:9': (1920,1080), '9:16': (1080,1920), '1:1': (1080,1080)}

def render(project, output, base=Path.cwd(), progress=print):
    ffmpeg = shutil.which('ffmpeg')
    if not ffmpeg: raise RuntimeError('FFmpeg introuvable dans PATH. Voir README.md.')
    base = Path(base).resolve()
    output = Path(output).expanduser().resolve()
    if output.suffix.lower() != '.mp4': raise ValueError('La sortie doit être un fichier .mp4.')
    if output.exists(): raise FileExistsError(f'La sortie existe déjà : {output}')
    if not output.parent.is_dir(): raise ValueError('Le dossier de sortie doit exister.')
    fmt = project.get('format', '9:16')
    if fmt not in FORMATS: raise ValueError('Format non pris en charge.')
    w,h = FORMATS[fmt]
    scenes = project.get('scenes', [])
    if not isinstance(scenes,list) or not 1 <= len(scenes) <= 100: raise ValueError('Choisir entre 1 et 100 scènes.')
    def asset(path):
        p = (base / path).expanduser().resolve()
        if not p.is_file(): raise FileNotFoundError(p)
        return p
    post=postproduction.options(project)
    if (post["rife"] or post["upscale"] or post["grade"]!="none") and not any(s.get("engine") in postproduction.ENGINES for s in scenes): raise ValueError("Post-production IA : ajouter au moins un plan généré.")
    prepared=[]
    for s in scenes:
        d=float(s.get('seconds',5))
        if not math.isfinite(d) or not 1 <= d <= 60: raise ValueError('Durée par scène : 1 à 60 secondes.')
        frames=round(d*30)
        motion=s.get('motion','static')
        if motion not in MOTIONS: raise ValueError('Animation inconnue.')
        kind=s.get('kind','poster')
        if kind not in ('poster','awena','clip','cinema'): raise ValueError('Type de scène inconnu.')
        title=s.get('title','')
        caption=str(s.get('caption',''))
        if kind=='awena' and (not isinstance(title,str) or not title.strip() or len(title)>32 or len(caption)>100 or any(ord(c)<32 for c in title+caption)): raise ValueError('Texte Awena invalide.')
        if kind=='cinema' and s.get('engine') not in ('ltx','blender'): raise ValueError('Scène cinéma : LTX ou Blender requis.')
        prepared.append((None if kind=='cinema' else asset(s['image']),frames,caption,motion,kind,title))
    music=asset(project['music']) if project.get('music') else None
    if project.get('local_music'):
        if not os.environ.get('MSS_VIDEO_MUSIC'): raise ValueError('Musique locale non configurée.')
        music=asset(os.environ['MSS_VIDEO_MUSIC'])
    transition=project.get('transition','cut')
    if transition not in TRANSITIONS: raise ValueError('Transition inconnue.')
    frame_counts=[x[1] for x in prepared]
    total=total_frames(frame_counts,transition)/30
    volume=float(project.get('music_volume',0.3))
    if not math.isfinite(volume) or not 0<=volume<=1: raise ValueError('Volume : entre 0 et 1.')
    def run(args,cwd):
        p=subprocess.run([ffmpeg,'-hide_banner','-loglevel','error','-nostdin','-y',*map(str,args)],cwd=cwd,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,encoding='utf-8',errors='replace')
        if p.returncode: raise RuntimeError(p.stderr.strip() or f'FFmpeg : erreur {p.returncode}')
    with tempfile.TemporaryDirectory(prefix='mss-video-') as t:
        t=Path(t)
        if any(x[2] or x[4]=='awena' for x in prepared):
            fonts=[project.get('font'), str(Path(os.environ.get('WINDIR','C:/Windows'))/'Fonts'/'arial.ttf'), '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf','/System/Library/Fonts/Supplemental/Arial.ttf']
            font=next((p for p in fonts if p and (base/p).is_file()),None)
            if not font: raise RuntimeError('Police introuvable. Indiquer font dans le JSON.')
            shutil.copyfile(base/font,t/'font.ttf')
        lip_tracks={}
        for s in scenes:
            if s.get("lipSync") and (s.get("kind")!="awena" or s.get("engine","2d")=="2d" or not s.get("script","").strip() or project.get("voice","none")=="none" or float(s.get("seconds",5))>5): raise ValueError("Lip-sync : scène IA Awena, voix et script requis (1 à 5 s).")
        audio_args=mix_args(project,[{**s,'image':str(prepared[i][0])} for i,s in enumerate(scenes)],total,transition,t,music,volume,progress,lip_tracks)
        names=[]
        for i,(img,frames,caption,motion,kind,title) in enumerate(prepared):
            progress(f"Scène {i+1}/{len(prepared)} — {img.name if img else scenes[i].get('engine','cinéma')}")
            name=f'scene{i:03d}.mp4'; names.append(name)
            source=scenes[i]; ai=source.get('engine','2d')
            if kind=='clip':
                start=float(source.get('start',0))
                if not math.isfinite(start) or start<0: raise ValueError('Début du clip invalide.')
            if ai not in ('2d','wan','animate','liveportrait','ltx','blender'): raise ValueError('Moteur inconnu.')
            if ai=='wan':
                if kind!='awena': raise ValueError('Wan réservé au portrait Awena dans cette version.')
                clip=base/f'wan-{i+1}.mp4'
                generate(img,clip,source.get('prompt') or DEFAULT_PROMPT,frames/30,source.get('quality','draft'),progress,reference=source.get('reference','portrait'))
                img=clip
            if ai=='animate':
                if kind!='awena' or source.get('reference')!='stage': raise ValueError('Animate nécessite Awena sur le plateau.')
                clip=base/f'animate-{i+1}.mp4'
                animate.generate(img,asset(source['driver']),clip,source.get('prompt') or animate.DEFAULT_PROMPT,frames/30,source.get('quality','draft'),float(source.get('driverStart',0)),progress)
                img=clip
            if ai=='liveportrait':
                if kind!='awena': raise ValueError('LivePortrait réservé à Awena.')
                img=face.liveportrait(img,asset(source['driver']),base/f'liveportrait-{i+1}.mp4',frames,float(source.get('driverStart',0)),source.get('faceRegion','all'),progress)
            if ai=='ltx':
                if kind not in ('awena','cinema'): raise ValueError('LTX réservé aux scènes cinéma et Awena.')
                clip=base/f'ltx-{i+1}.mp4'
                ltx.generate(img,clip,source.get('prompt') or ltx.DEFAULT_PROMPT,frames/30,source.get('quality','draft'),fmt,progress)
                img=clip
            if ai=='blender':
                if kind!='cinema': raise ValueError('Blender réservé aux scènes 3D.')
                img=blender_engine.generate(base/f'blender-{i+1}.mp4',source.get('preset','logo'),source.get('camera','hero'),source.get('quality','draft'),frames,fmt,asset(source['logo']) if source.get('logo') else None,progress)
            if source.get('lipSync'):
                if i not in lip_tracks: raise RuntimeError('Piste de synchronisation absente.')
                voice=base/f'lip-voice-{i+1}.wav'; shutil.copyfile(lip_tracks[i],voice)
                img=face.musetalk(img,voice,base/f'musetalk-{i+1}.mp4',frames,progress)
            if ai in postproduction.ENGINES and (post["rife"] or post["upscale"] or post["grade"]!="none"):
                img=postproduction.render(img,base/f"post-{i+1}.mp4",frames,post,progress)
            vf=motion_filter(w,h,frames,'static' if kind in ('clip','cinema') else motion)
            if kind in ('clip','cinema'): vf+=',fps=30,tpad=stop_mode=clone:stop_duration=0.1'
            if kind=='awena':
                title_file=f'title{i:03d}.txt'; (t/title_file).write_text('\n'.join(textwrap.wrap(title,width=20)),encoding='utf-8')
                caption_file=None
                if caption.strip():
                    caption_file=f'awena{i:03d}.txt'; (t/caption_file).write_text('\n'.join(textwrap.wrap(caption,width=33 if w<=h else 49)),encoding='utf-8')
                vf=awena_filter(w,h,frames,motion,title_file,caption_file,video=ai in ('wan','animate','liveportrait','ltx'),stage_video=ai=='ltx' or ai in ('wan','animate','liveportrait') and source.get('reference')=='stage')
            elif caption.strip():
                size=round(w*.042)
                lines=[]
                for line in caption.splitlines(): lines.extend(textwrap.wrap(line,width=32,break_long_words=True) or [''])
                if len(lines)>4: raise ValueError(f'Scène {i+1} : légende trop longue (4 lignes maximum).')
                file=f'caption{i:03d}.txt'; (t/file).write_text('\n'.join(lines),encoding='utf-8')
                vf+=f',drawtext=fontfile=font.ttf:textfile={file}:expansion=none:fontsize={size}:fontcolor=white:box=1:boxcolor=black@0.78:boxborderw=16:line_spacing=8:x=(w-tw)/2:y=h-th-h*0.09'
            vf+=fade_filter(transition,frames,i,len(prepared))+',format=yuv420p'
            run([*(['-ss',str(start),'-i',img] if kind=='clip' else ['-i',img] if ai in ('wan','animate','liveportrait','ltx','blender') else [*(['-loop','1'] if motion=='static' else []),'-framerate','30','-i',img]),'-an','-filter_threads','2','-vf',vf,'-frames:v',frames,'-c:v','libx264','-threads','2','-preset','fast','-crf','21','-movflags','+faststart',name],t)
            if ai in ('wan','animate','liveportrait','ltx','blender') or kind=='clip':
                probe=subprocess.run(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=nb_frames','-of','csv=p=0',name],cwd=t,capture_output=True,text=True,timeout=20)
                if probe.returncode or probe.stdout.strip()!=str(frames): raise RuntimeError(f'Scène {i+1} : clip trop court ou incomplet.')
        (t/'concat.txt').write_text(''.join(f"file '{n}'\n" for n in names),encoding='ascii')
        progress('Assemblage MP4…')
        if transition=='dissolve' and len(names)>1:
            # Bound decoder/filter threads; audio is added only after the video timeline.
            args=[]
            for name in names: args+=['-threads','1','-i',name]
            graph,label=dissolve_graph(frame_counts)
            run([*args,'-filter_complex_threads','2','-filter_complex',graph,'-map',f'[{label}]','-an','-frames:v',total_frames(frame_counts,transition),'-c:v','libx264','-threads','2','-preset','fast','-crf','21','-pix_fmt','yuv420p','joined.mp4'],t)
            args=['-i','joined.mp4']
        else: args=['-f','concat','-safe','1','-i','concat.txt']
        args+=audio_args
        run([*args,'-c:v','copy','-movflags','+faststart','final.mp4'],t)
        # Exclusive publication avoids silently overwriting an existing output.
        created=False
        try:
            with output.open('xb') as dst:
                created=True
                with (t/'final.mp4').open('rb') as src: shutil.copyfileobj(src,dst)
        except Exception:
            if created: output.unlink(missing_ok=True)
            raise
    progress(f'Terminé : {output}')
    return output

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('project',type=Path); p.add_argument('output',type=Path)
    a=p.parse_args()
    try: render(json.loads(a.project.read_text(encoding='utf-8-sig')),a.output,a.project.resolve().parent)
    except Exception as e: p.exit(1,f'Erreur : {e}\n')

if __name__=='__main__': main()
