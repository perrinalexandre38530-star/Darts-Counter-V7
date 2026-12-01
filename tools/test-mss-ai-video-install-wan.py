import hashlib, io, tempfile, sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent/'mss-ai-video-studio'))
from install_wan import download,destination
class Response(io.BytesIO):
    def geturl(self): return 'https://example.invalid/file'
with tempfile.TemporaryDirectory() as t:
    d=Path(t); data=b'fake test weights'; h=hashlib.sha256(data).hexdigest(); p=d/'model.safetensors'
    download('https://example.invalid',p,h,100,lambda *a,**k:Response(data)); assert p.read_bytes()==data
    download('https://example.invalid',p,h,100,lambda *a,**k: (_ for _ in ()).throw(AssertionError('network')))
    for path, digest, limit in [(p,'0'*64,100),(d/'bad.safetensors','0'*64,100),(d/'big.safetensors',h,2)]:
        try: download('https://example.invalid',path,digest,limit,lambda *a,**k:Response(data))
        except ValueError: pass
        else: raise AssertionError('must fail')
    assert p.read_bytes()==data and not (d/'bad.safetensors').exists() and not (d/'big.safetensors').exists()
    assert not list(d.glob('*.mss-part'))
    try: destination(d,'../../bad')
    except ValueError: pass
    else: raise AssertionError('must reject outside path')
print('PASS téléchargement simulé, SHA-256, taille, nettoyage, aucun écrasement')
