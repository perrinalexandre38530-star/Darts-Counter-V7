"""Simulate Blender CLI only. Actual PNG sequence encoding and MSS montage via FFmpeg."""
import sys, tempfile, subprocess, json, shutil
from pathlib import Path
from unittest.mock import patch
root=Path(__file__).resolve().parents[1];sys.path.insert(0,str(root/'tools/mss-ai-video-studio'))
import blender_engine as b
from studio import render
real=subprocess.run
with tempfile.TemporaryDirectory() as d:
    p=Path(d); logo=root/'tools/mss-social-content/graphic-designer/art/mss.jpg'; configs=[]
    def fake(args,*a,**kw):
        if args[0]=='fake-blender':
            c=json.loads(Path(args[-1]).read_text());configs.append(c)
            assert '--disable-autoexec' in args and '--python-exit-code' in args
            Path(c['blend']).write_bytes(b'SIMULATED TEST ONLY')
            real(['ffmpeg','-v','error','-f','lavfi','-i',f"testsrc2=size={c['width']}x{c['height']}:rate=30",'-frames:v',str(c['frames']),'-threads','1',str(Path(c['folder'])/'frame%04d.png')],check=True)
            return subprocess.CompletedProcess(args,0)
        return real(args,*a,**kw)
    with patch.object(b,'executable',return_value='fake-blender'),patch.object(b.subprocess,'run',side_effect=fake):
        render({'format':'9:16','transition':'dissolve','scenes':[{'image':str(logo),'seconds':1},{'kind':'cinema','engine':'blender','preset':'logo','camera':'hero','seconds':1,'quality':'draft','logo':str(logo)}]},p/'final.mp4',p)
        assert (p/'blender-2.blend').is_file() and configs[0]['frames']==30 and configs[0]['width']==360 and configs[0]['height']==640
        assert (p/'blender-2.mp4').is_file()
        for fmt,wh in [('16:9',(640,360)),('1:1',(360,360))]:
            b.generate(p/f'{fmt.replace(":","-")}.mp4','darts','orbit','draft',30,fmt)
            assert (configs[-1]['width'],configs[-1]['height'])==wh
        try:b.generate(p/'bad.mp4','invalid','hero','draft',30,'9:16');raise AssertionError('invalid preset')
        except ValueError:pass
    with patch.object(b,'executable',return_value=None):
        assert not b.diagnose()['ready']
        try:b.generate(p/'missing.mp4','arena','hero','draft',30,'9:16');raise AssertionError('missing engine accepted')
        except RuntimeError:pass
    m=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=width,height,nb_frames,codec_name','-of','json',str(p/'final.mp4')]))['streams'][0]
    assert (m['width'],m['height'],m['nb_frames'],m['codec_name'])==(1080,1920,'48','h264'),m
print('PASS Blender CLI simulée, formats natifs, absence moteur, montage réel H264 48 images')
