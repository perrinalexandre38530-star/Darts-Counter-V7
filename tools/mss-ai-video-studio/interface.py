"""Local desktop UI. No server or network connection."""
import tkinter as tk
from tkinter import ttk, filedialog, messagebox
from pathlib import Path
import threading, queue, json
from studio import render, FORMATS

class App:
    def __init__(self, root):
        self.root=root; root.title('MSS AI VIDEO STUDIO — P1'); root.geometry('760x590')
        self.scenes=[]; self.events=queue.Queue(); self.busy=False
        self.format=tk.StringVar(value='9:16'); self.seconds=tk.StringVar(value='5'); self.caption=tk.StringVar(); self.music=tk.StringVar(); self.status=tk.StringVar(value='Ajouter vos affiches, logos ou captures MSS.')
        main=ttk.Frame(root,padding=16); main.pack(fill='both',expand=True)
        ttk.Label(main,text='MSS AI VIDEO STUDIO',font=('Arial',20,'bold')).pack(anchor='w')
        ttk.Label(main,text='Montage local • MP4 • Aucun crédit de génération').pack(anchor='w',pady=(0,12))
        top=ttk.Frame(main); top.pack(fill='x'); ttk.Label(top,text='Format :').pack(side='left'); ttk.Combobox(top,textvariable=self.format,values=list(FORMATS),state='readonly',width=9).pack(side='left',padx=8)
        self.list=tk.Listbox(main,height=9,exportselection=False); self.list.pack(fill='both',expand=True,pady=8); self.list.bind('<<ListboxSelect>>',self.select)
        bar=ttk.Frame(main); bar.pack(fill='x')
        self.controls=[]
        for label,action in [('Ajouter images',self.add),('Monter',lambda:self.move(-1)),('Descendre',lambda:self.move(1)),('Retirer',self.remove)]: self.btn(bar,label,action).pack(side='left',padx=(0,6))
        edit=ttk.Frame(main); edit.pack(fill='x',pady=10); ttk.Label(edit,text='Durée (s)').pack(side='left'); ttk.Entry(edit,textvariable=self.seconds,width=6).pack(side='left',padx=5); ttk.Label(edit,text='Légende').pack(side='left'); ttk.Entry(edit,textvariable=self.caption).pack(side='left',fill='x',expand=True,padx=5); self.btn(edit,'Appliquer',self.apply).pack(side='left')
        audio=ttk.Frame(main); audio.pack(fill='x'); self.btn(audio,'Musique optionnelle',self.choose_music).pack(side='left'); ttk.Entry(audio,textvariable=self.music).pack(side='left',fill='x',expand=True,padx=5); self.btn(audio,'Effacer',lambda:self.music.set('')).pack(side='left')
        commands=ttk.Frame(main); commands.pack(fill='x',pady=12); self.btn(commands,'Enregistrer projet JSON',self.save).pack(side='left'); self.btn(commands,'Ouvrir projet JSON',self.load).pack(side='left',padx=6); self.btn(commands,'EXPORTER MP4',self.export).pack(side='right')
        ttk.Label(main,textvariable=self.status,wraplength=690).pack(anchor='w'); root.after(100,self.poll)
    def btn(self,parent,text,cmd):
        b=ttk.Button(parent,text=text,command=cmd); self.controls.append(b); return b
    def refresh(self,i=None):
        self.list.delete(0,'end')
        for n,s in enumerate(self.scenes,1): self.list.insert('end',f"{n:02d} • {s['seconds']} s • {Path(s['image']).name} • {s.get('caption','')}")
        if i is not None and self.scenes: self.list.selection_set(i); self.select()
    def idx(self): return self.list.curselection()[0] if self.list.curselection() else None
    def select(self,event=None):
        i=self.idx()
        if i is not None: self.seconds.set(str(self.scenes[i]['seconds'])); self.caption.set(self.scenes[i].get('caption',''))
    def add(self):
        for f in filedialog.askopenfilenames(filetypes=[('Images','*.png *.jpg *.jpeg *.webp *.bmp'),('Tous fichiers','*')]): self.scenes.append({'image':f,'seconds':5,'caption':''})
        self.refresh(len(self.scenes)-1 if self.scenes else None)
    def move(self,d):
        i=self.idx()
        if i is not None and 0<=i+d<len(self.scenes): self.scenes[i],self.scenes[i+d]=self.scenes[i+d],self.scenes[i]; self.refresh(i+d)
    def remove(self):
        i=self.idx()
        if i is not None: self.scenes.pop(i); self.refresh(min(i,len(self.scenes)-1) if self.scenes else None)
    def apply(self):
        i=self.idx()
        if i is None: return
        try:
            seconds=float(self.seconds.get())
            if not 1<=seconds<=60: raise ValueError()
        except ValueError: messagebox.showerror('Durée','Saisir une durée de 1 à 60 secondes.'); return
        self.scenes[i].update(seconds=seconds,caption=self.caption.get()); self.refresh(i)
    def choose_music(self):
        f=filedialog.askopenfilename(filetypes=[('Audio','*.mp3 *.wav *.m4a *.aac *.ogg *.flac'),('Tous fichiers','*')]);
        if f: self.music.set(f)
    def project(self): return {'format':self.format.get(),'scenes':[dict(s) for s in self.scenes],'music':self.music.get(),'music_volume':0.3}
    def save(self):
        f=filedialog.asksaveasfilename(defaultextension='.json',filetypes=[('Projet MSS','*.json')]);
        if f:
            try: Path(f).write_text(json.dumps(self.project(),ensure_ascii=False,indent=2),encoding='utf-8')
            except Exception as e: messagebox.showerror('Erreur',str(e))
    def load(self):
        f=filedialog.askopenfilename(filetypes=[('Projet MSS','*.json')]);
        if not f:return
        try:
            p=json.loads(Path(f).read_text(encoding='utf-8-sig')); base=Path(f).parent
            if p['format'] not in FORMATS: raise ValueError('Format invalide')
            scenes=[{'image':str((base/s['image']).resolve()),'seconds':float(s.get('seconds',5)),'caption':str(s.get('caption',''))} for s in p['scenes']]
            self.format.set(p['format']); self.scenes=scenes; self.music.set(str((base/p['music']).resolve()) if p.get('music') else ''); self.refresh(0)
        except Exception as e: messagebox.showerror('Erreur',str(e))
    def export(self):
        if self.busy:return
        if not self.scenes: messagebox.showinfo('MSS','Ajouter au moins une image.'); return
        f=filedialog.asksaveasfilename(defaultextension='.mp4',filetypes=[('Vidéo MP4','*.mp4')]);
        if not f:return
        p=self.project(); self.busy=True
        for b in self.controls:b.configure(state='disabled')
        def worker():
            try:render(p,f,progress=lambda msg:self.events.put(('progress',msg))); self.events.put(('done',f))
            except Exception as e:self.events.put(('error',str(e)))
        threading.Thread(target=worker,daemon=True).start()
    def poll(self):
        try:
            while True:
                kind,msg=self.events.get_nowait(); self.status.set(msg)
                if kind!='progress':
                    self.busy=False
                    for b in self.controls:b.configure(state='normal')
                    if kind=='error': messagebox.showerror('Export',msg)
                    else:messagebox.showinfo('Export terminé',msg)
        except queue.Empty:pass
        self.root.after(100,self.poll)

if __name__=='__main__':
    root=tk.Tk(); App(root); root.mainloop()
