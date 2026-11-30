"""CLI mock + real FFmpeg montage. No neural inference is claimed."""
import json, os, sys, tempfile, subprocess, wave, shutil
from pathlib import Path
root=Path(__file__).resolve().parents[1];sys.path.insert(0,str(root/'tools/mss-ai-video-studio'))
import face
from studio import render
from audio import mix_args

def probe(p):
    return json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_type,codec_name,nb_frames,width,height:format=duration','-of','json',str(p)]))

with tempfile.TemporaryDirectory(prefix='mss test ') as d:
    p=Path(d)
    for engine,files in face.FILES.items():
        repo=p/engine;repo.mkdir()
        for f in files:
            x=repo/f;x.parent.mkdir(parents=True,exist_ok=True);x.touch()
        os.environ['MSS_VIDEO_'+engine.upper()+'_ROOT']=str(repo)
        os.environ['MSS_VIDEO_'+engine.upper()+'_PYTHON']=sys.executable
    lp=p/'liveportrait';mt=p/'musetalk'
    (lp/'inference.py').write_text('''import sys, shutil
from pathlib import Path
args=sys.argv; out=Path(args[args.index('-o')+1]);out.mkdir();assert args[args.index('--animation_region')+1]=='eyes';shutil.copyfile(args[args.index('-d')+1],out/'identity--driver.mp4')
''')
    (mt/'scripts/inference.py').write_text('''import sys,json,shutil,wave
from pathlib import Path
args=sys.argv;task=json.loads(Path(args[args.index('--inference_config')+1]).read_text())['mss'];out=Path(args[args.index('--result_dir')+1])/'v15';out.mkdir(parents=True)
with wave.open(task['audio_path'],'rb') as f: assert f.getframerate()==48000 and f.getnframes()==96000
shutil.copyfile(task['video_path'],out/task['result_name'])
''')
    assert all(x['ready'] for x in face.diagnose().values())
    image=root/'public/awena/awena-voice-face.webp'; driver=root/'src/assets/videos/killer_awena_rules.mp4'
    s={'image':str(image),'kind':'awena','title':'TEST CLI SIMULÉ','seconds':2,'script':'Bonjour !','engine':'liveportrait','driver':str(driver),'driverStart':3.5,'faceRegion':'eyes','lipSync':True,'motion':'static'}
    assert shutil.which('espeak') or shutil.which('espeak-ng'), 'eSpeak requis pour ce test'
    render({'format':'9:16','scenes':[s,{'image':str(image),'seconds':1}], 'voice':'espeak','transition':'dissolve'},p/'final.mp4',p)
    m=probe(p/'final.mp4'); v=next(x for x in m['streams'] if x['codec_type']=='video');assert (v['width'],v['height'],v['nb_frames'])==(1080,1920,'78'),v
    assert any(x['codec_name']=='aac' for x in m['streams']);assert abs(float(m['format']['duration'])-2.6)<.06
    assert (p/'lip-voice-1.wav').is_file() and (p/'liveportrait-1.mp4').is_file() and (p/'musetalk-1.mp4').is_file()
    # Transition handles: middle scene has exactly 0.4 s of silence at the start.
    tracks={};args=mix_args({'voice':'espeak'},[{'seconds':1},s,{'seconds':1}],3.2,'dissolve',p,None,.25,lambda x:None,tracks)
    with wave.open(str(tracks[1]),'rb') as f:
        assert f.getnframes()==96000;assert f.readframes(19200)==bytes(38400)
    assert tracks[1] in args and any('adelay=28800S:all=1' in str(x) for x in args)
    # Fail closed on upstream exit zero without output.
    (mt/'scripts/inference.py').write_text('print("Error occurred during processing: mock")')
    try:face.musetalk(p/'liveportrait-1.mp4',p/'lip-voice-1.wav',p/'bad.mp4',60);raise AssertionError('Échec ignoré')
    except RuntimeError as e:assert 'échouée' in str(e)
    assert not (p/'bad.mp4').exists()
    (lp/'inference.py').unlink();assert not face.diagnose()['liveportrait']['ready']
    print('PASS CLI simulées, voix alignée, export réel 78 images + AAC, transition et échec explicite')
