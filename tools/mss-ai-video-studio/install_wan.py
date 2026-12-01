"""Explicit, local Wan 5B weight installer. No executable/model code execution."""
import argparse
import hashlib
import os
from pathlib import Path
import shutil
import sys
import urllib.request

BASE = 'https://huggingface.co/Comfy-Org/Wan-2.2/resolve/'
# Publisher SHA-256, independently copied from the model file pages.
FILES = (
    ('diffusion_models/wan2.2_ti2v_5B_fp16.safetensors', 'bcd839189de217703be0450c4f3736062a4a4873', '456f901338bd9eadbded3828b819109a9b68e8a525ca5cf8d0049a69fcfeca1e', 10_100_000_000),
    ('text_encoders/umt5_xxl_fp8_e4m3fn_scaled.safetensors', 'f97505f0d38bea4897c970db66cb5f97f73676de', 'c3355d30191f1f066b26d93fba017ae9809dce6c627dda5f6a66eaa651204f68', 6_800_000_000),
    ('vae/wan2.2_vae.safetensors', 'main', 'e40321bd36b9709991dae2530eb4ac303dd168276980d3e9bc4b6e2b75fed156', 1_500_000_000),
)
CHUNK = 4 * 1024 * 1024

def sha(path):
    h = hashlib.sha256()
    with path.open('rb') as f:
        for b in iter(lambda: f.read(CHUNK), b''): h.update(b)
    return h.hexdigest()

def destination(root, name):
    p = root / 'models' / name
    if not p.resolve().is_relative_to(root):
        raise ValueError('Le dossier des modèles pointe hors de ComfyUI.')
    return p

def download(url, dest, expected, limit, opener=urllib.request.urlopen):
    if dest.exists():
        if sha(dest) != expected: raise ValueError(f'Fichier existant différent : {dest}. Aucun écrasement.')
        print('Déjà vérifié :', dest.name, flush=True)
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    part = dest.with_name(dest.name + '.mss-part')
    # Exclusive creation; no silent overwrite, including concurrent installers.
    with part.open('xb') as f:
        try:
            h = hashlib.sha256(); size = 0; last = 0
            req = urllib.request.Request(url, headers={'User-Agent':'MSS-Video-Studio/6.8'})
            with opener(req, timeout=60) as response:
                if not response.geturl().startswith('https://'): raise ValueError('Redirection non HTTPS.')
                for block in iter(lambda: response.read(CHUNK), b''):
                    size += len(block)
                    if size > limit: raise ValueError('Taille supérieure à la limite du modèle.')
                    f.write(block); h.update(block)
                    if size-last >= 128*1024*1024:
                        print(f'{dest.name} : {size/1e9:.2f} Go', flush=True); last=size
            if h.hexdigest()!=expected: raise ValueError('SHA-256 incorrect : fichier refusé.')
            f.flush(); os.fsync(f.fileno())
        except BaseException:
            f.close(); part.unlink(missing_ok=True); raise
    try:
        # Atomic no-overwrite publication on the same filesystem; Windows rename refuses existing.
        if os.name == 'nt': part.rename(dest)
        else: os.link(part, dest); part.unlink()
    except BaseException:
        part.unlink(missing_ok=True); raise
    print('Installé et vérifié :', dest, flush=True)

def main():
    p=argparse.ArgumentParser(description='Installation assistée des poids Wan 2.2 5B (environ 18,2 Go).')
    p.add_argument('--root',help='Dossier ComfyUI contenant main.py'); p.add_argument('--check',action='store_true',help='Vérifier uniquement, sans réseau')
    a=p.parse_args(); root=Path((a.root or input('Dossier ComfyUI (contenant main.py) : ')).strip().strip('"')).expanduser().resolve()
    if not (root/'main.py').is_file() or not (root/'models').is_dir(): raise ValueError('Choisir le dossier ComfyUI existant, pas son dossier parent.')
    todo=[]
    for name,rev,expected,limit in FILES:
        dest=destination(root,name)
        if dest.exists():
            print('Vérification :',dest.name,flush=True)
            if sha(dest)!=expected: raise ValueError(f'Poids différent : {dest}. Vérifier ou déplacer manuellement.')
            print('OK',flush=True)
        else: todo.append((name,rev,expected,limit,dest)); print('Absent :',name,flush=True)
    if not todo: print('Tous les poids Wan 5B sont vérifiés. Démarrer ComfyUI, puis Diagnostic MSS.'); return 0
    if a.check: return 1
    if shutil.disk_usage(root).free < sum(x[3] for x in todo)+2_000_000_000: raise ValueError('Espace libre insuffisant (poids restants + 2 Go de marge).')
    print('Source : https://huggingface.co/Comfy-Org/Wan-2.2 — poids uniquement. Aucun installateur exécuté.')
    if input('Télécharger les poids manquants ? Saisir OUI : ').strip()!='OUI': print('Annulé.'); return 1
    for name,rev,expected,limit,dest in todo: download(BASE+rev+'/split_files/'+name,dest,expected,limit)
    print('Terminé. Redémarrer ComfyUI sur 127.0.0.1:8188, puis Diagnostic MSS et Essai Wan.'); return 0

if __name__=='__main__':
    try: sys.exit(main())
    except (Exception, KeyboardInterrupt) as e: print('Installation arrêtée :',str(e),file=sys.stderr); sys.exit(1)
