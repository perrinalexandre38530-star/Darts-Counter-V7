#!/usr/bin/env python3
"""Stage and, only with explicit rights confirmation, publish AWENA PDF guides."""
import argparse, hashlib, json, os, pathlib, shutil, subprocess, tempfile, urllib.request, zipfile

COUNTS={"exercices":167,"materiel":60,"installation":12,"steel-soft":12,"entretien":12,"corps":12,"doubles":10,"defis":10,"suivi":10,"programme":10}
PREFIX="mss-awena-guides/v1"
LIMIT=120*1024*1024
BASE="https://mss-content-packs.perrin-alexandre38530.workers.dev/"+PREFIX
MIME={".json":"application/json",".pdf":"application/pdf",".webp":"image/webp",".zip":"application/zip"}

def sha256(p):
    with p.open("rb") as f:return hashlib.file_digest(f,"sha256").hexdigest()

def stage(source, out):
    guides=[]
    for ident,pages in COUNTS.items():
        archive=source/("MSS_GUIDE_"+ident+".zip")
        if not archive.is_file() or archive.stat().st_size>LIMIT:raise ValueError(f"Archive absente ou trop volumineuse: {archive.name}")
        digest=sha256(archive);version="v-"+digest[:24]
        dest=out/ident/version;dest.mkdir(parents=True)
        expected={"manifest.json","guide.pdf",*(f"pages/{n}.webp" for n in range(1,pages+1))}
        with zipfile.ZipFile(archive) as z:
            infos=z.infolist()
            if len(infos)!=len(expected) or set(z.namelist())!=expected or sum(i.file_size for i in infos)>LIMIT:raise ValueError(f"Archive invalide: {ident}")
            if z.getinfo("manifest.json").file_size>8192:raise ValueError("Manifeste trop volumineux")
            meta=json.loads(z.read("manifest.json"))
            if meta.get("format")!="mss-private-guide-v1" or meta.get("id")!=ident or meta.get("pages")!=pages:raise ValueError(f"Manifeste incorrect: {ident}")
            for name in sorted(expected-{"manifest.json"}):
                data=z.read(name)
                if name=="guide.pdf" and not data.startswith(b"%PDF-"):raise ValueError("PDF invalide")
                if name.endswith(".webp") and (len(data)>8*1024*1024 or data[:4]!=b"RIFF" or data[8:12]!=b"WEBP"):raise ValueError("Page invalide")
                target=dest/name;target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes(data)
        shutil.copyfile(archive,dest/"pack.zip")
        guides.append({"id":ident,"version":version,"pages":pages,"bytes":archive.stat().st_size,"sha256":digest})
    (out/"catalog.json").write_text(json.dumps({"format":"mss-awena-guides-v1","guides":guides},indent=2),encoding="utf-8")
    return guides

def wrangler_put(bucket, file, key, root):
    candidates=[root/"node_modules/wrangler/bin/wrangler.js",root/"node_modules/wrangler/bin/wrangler.mjs"]
    exe=next((x for x in candidates if x.is_file()),None)
    if not exe:raise RuntimeError("Wrangler absent. Installer les dépendances npm du projet.")
    subprocess.run(["node",str(exe),"r2","object","put",f"{bucket}/{key}","--file",str(file),"--content-type",MIME[file.suffix],"--cache-control","no-store","--remote","--config",str(root/"wrangler.content-packs.toml"),"--force"],cwd=root,check=True)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source",required=True,type=pathlib.Path,help="Dossier contenant les 10 archives individuelles, décompressées du pack privé")
    parser.add_argument("--publish",action="store_true",help="Publier sur R2 (sinon validation locale sans accès réseau)")
    parser.add_argument("--rights-confirmed",action="store_true",help="Atteste l'autorisation de diffuser publiquement les contenus exacts de ces archives")
    parser.add_argument("--bucket",default=os.getenv("MSS_CONTENT_PACK_BUCKET","dart-scans"))
    parser.add_argument("--public-base",default=BASE)
    args=parser.parse_args()
    if args.publish:parser.error("Publication des archives historiques désactivée : utiliser les futures éditions originales MSS.")
    root=pathlib.Path(__file__).resolve().parents[1]
    with tempfile.TemporaryDirectory(prefix="mss-awena-guides-") as tmp:
        out=pathlib.Path(tmp)
        guides=stage(args.source.resolve(),out)
        files=sorted(p for p in out.rglob("*") if p.is_file() and p.name!="catalog.json")
        print(f"{len(guides)} guides, {sum(g['pages'] for g in guides)} pages, {len(files)} objets validés. Catalogue prêt.")
        if not args.publish:
            print("Validation locale seulement. Aucune publication.");return
        for i,file in enumerate(files,1):
            key=PREFIX+"/"+file.relative_to(out).as_posix()
            print(f"[{i}/{len(files)}] {key}",flush=True)
            wrangler_put(args.bucket,file,key,root)
        # Publication atomique du manifeste après succès de tous les objets.
        wrangler_put(args.bucket,out/"catalog.json",PREFIX+"/catalog.json",root)
        url=args.public_base.rstrip("/")
        with urllib.request.urlopen(url+"/catalog.json",timeout=30) as resp:
            if json.load(resp)!=json.loads((out/"catalog.json").read_text()):raise RuntimeError("Catalogue distant incohérent")
        for g in guides:
            for name in ("guide.pdf","pack.zip","pages/1.webp",f"pages/{g['pages']}.webp"):
                req=urllib.request.Request(f"{url}/{g['id']}/{g['version']}/{name}",method="HEAD")
                with urllib.request.urlopen(req,timeout=30) as r:
                    if r.status!=200:raise RuntimeError("Vérification distante échouée")
        print("Publication et contrôles distants réussis.")
if __name__=="__main__":main()
