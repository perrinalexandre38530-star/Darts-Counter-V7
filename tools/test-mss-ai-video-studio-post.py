"""Real FFmpeg, simulated NCNN engines; no GPU or network required."""
import sys, tempfile, subprocess, shutil
from pathlib import Path
from unittest.mock import patch
root=Path(__file__).resolve().parents[1];sys.path.insert(0,str(root/'tools/mss-ai-video-studio'))
import postproduction as pp
import studio
real=pp.run
with tempfile.TemporaryDirectory() as d:
    p=Path(d); src=p/'source.mp4'
    real(['ffmpeg','-v','error','-f','lavfi','-i','testsrc2=size=128x72:rate=16','-t','1','-c:v','libx264','-threads','1',src])
    grade=pp.render(src,p/'graded.mp4',30,pp.options({'post':{'grade':'cinema'}}))
    info,fps=pp.probe(grade);assert (info['nb_frames'],fps)==('30',30)
    opts=pp.options({'post':{'rife':True,'upscale':True,'grade':'soft'}})
    with patch.object(pp,'config',return_value=(None,None,False)):
        try: pp.render(src,p/'absent.mp4',30,opts);raise AssertionError('missing engine accepted')
        except RuntimeError: pass
    calls=[]
    def fake(args,*a,**kw):
        if Path(str(args[0])).name not in ('rife','upscale'):return real(args,*a,**kw)
        k=Path(str(args[0])).name;calls.append(k); get=lambda flag:args[args.index(flag)+1]
        inf,out=Path(get('-i')),Path(get('-o'));files=sorted(inf.glob('*.png'))
        if k=='upscale':
            assert get('-s')=='2'
            real(['ffmpeg','-v','error','-framerate','16','-i',inf/'%06d.png','-vf','scale=iw*2:ih*2','-threads','1',out/'%06d.png'])
        else:
            count=int(get('-n'));assert count==30
            for i in range(count): shutil.copyfile(files[min(len(files)-1,i*len(files)//count)],out/f'{i+1:06d}.png')
    with patch.object(pp,'config',side_effect=lambda k:(p/k,p,True)),patch.object(pp,'run',side_effect=fake):
        out=pp.render(src,p/'post.mp4',30,opts)
        info,fps=pp.probe(out);assert (info['width'],info['height'],info['nb_frames'],fps)==(256,144,'30',30);assert calls==['upscale','rife']
        # Feed a simulated generated cinema shot into the real full studio.
        def gen(img,clip,*a,**kw):shutil.copyfile(src,clip)
        with patch.object(studio.ltx,'generate',side_effect=gen):
            studio.render({'format':'9:16','post':opts,'scenes':[{'kind':'cinema','engine':'ltx','seconds':1,'prompt':'test'}]},p/'final.mp4',p)
        info,fps=pp.probe(p/'final.mp4');assert (info['width'],info['height'],info['nb_frames'],fps)==(1080,1920,'30',30)
        assert (p/'ltx-1.mp4').is_file() and (p/'post-1.mp4').is_file()
    assert src.is_file() and not list(p.glob('mss-post-*'))
print('PASS grade réel, NCNN simulé, durée/cadence, absence moteur, montage réel et conservation original')
