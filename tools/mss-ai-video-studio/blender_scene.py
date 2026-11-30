"""MSS authored procedural geometry, executed only inside Blender 4.x+."""
import bpy, math, sys, json, random
from mathutils import Vector
from pathlib import Path
from math import sin, cos, pi

cfg=json.loads(Path(sys.argv[sys.argv.index('--')+1]).read_text(encoding='utf-8'))
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
s.render.engine='CYCLES'; s.cycles.device='CPU'; s.cycles.samples=cfg['samples']; s.cycles.use_denoising=True
s.render.resolution_x=cfg['width']; s.render.resolution_y=cfg['height']; s.render.resolution_percentage=100
s.render.fps=30; s.frame_start=1; s.frame_end=cfg['frames']; s.render.image_settings.file_format='PNG'; s.render.filepath=str(Path(cfg['folder'])/'frame')
s.world=bpy.data.worlds.new('Studio'); s.world.use_nodes=True; s.world.node_tree.nodes['Background'].inputs[0].default_value=(.03,.04,.09,1); s.world.node_tree.nodes['Background'].inputs[1].default_value=.3
N=s.frame_end

def mat(name,c,metal=0,rough=.35,emission=0):
    m=bpy.data.materials.new(name); m.use_nodes=True; p=m.node_tree.nodes.get('Principled BSDF'); p.inputs['Base Color'].default_value=(*c,1); p.inputs['Metallic'].default_value=metal; p.inputs['Roughness'].default_value=rough
    if emission: p.inputs['Emission Color'].default_value=(*c,1); p.inputs['Emission Strength'].default_value=emission
    return m

gold=mat('Or MSS',(.78,.43,.075),.8); navy=mat('Nuit',(.018,.035,.075),.4); cyan=mat('Cyan',(.025,.55,.9),.25,emission=3); glow=mat('Lumière or',(1,.42,.045),.1,emission=3); steel=mat('Acier',(.45,.5,.56),.85); red=mat('Rouge',(.55,.018,.02)); green=mat('Vert',(.025,.27,.12)); ivory=mat('Sisal clair',(.73,.64,.45),rough=.8); black=mat('Sisal noir',(.016,.017,.02),rough=.8)

def use(o,name,m):
    o.name=name; o.data.materials.append(m); return o

def cyl(name,r,d,loc,m):
    bpy.ops.mesh.primitive_cylinder_add(vertices=96,radius=r,depth=d,location=loc); return use(bpy.context.object,name,m)

def cube(name,loc,scale,m):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc); o=use(bpy.context.object,name,m); o.scale=scale; return o

def torus(name,r,minor,loc,m):
    bpy.ops.mesh.primitive_torus_add(major_segments=96,minor_segments=12,location=loc,major_radius=r,minor_radius=minor); return use(bpy.context.object,name,m)

def aim(o,p): o.rotation_euler=(Vector(p)-o.location).to_track_quat('-Z','Y').to_euler()

def light(name,loc,color,power,size):
    d=bpy.data.lights.new(name,'AREA'); d.energy=power; d.color=color; d.shape='DISK'; d.size=size; o=bpy.data.objects.new(name,d); s.collection.objects.link(o); o.location=loc; aim(o,(0,0,0))

def empty(name):
    o=bpy.data.objects.new(name,None); s.collection.objects.link(o); return o

def key(o,prop,frame,val):
    setattr(o,prop,val); o.keyframe_insert(data_path=prop,frame=frame)

def mesh(name,verts,faces,m):
    data=bpy.data.meshes.new(name); data.from_pydata(verts,[],faces); data.update(); o=bpy.data.objects.new(name,data); s.collection.objects.link(o); return use(o,name,m)

cube('Fond studio',(0,0,-.8),(200,200,.25),navy)
light('Key',(3,5,7),(1,.79,.53),1000,5); light('Fill',(-5,-1,5),(.17,.55,1),950,4); light('Front',(0,0,8),(1,1,1),450,5)
rng=random.Random(231)
for i in range(22):
    a=rng.uniform(0,2*pi); r=rng.uniform(2.5,4.0); z=rng.uniform(-.3,.5)
    o=cube('Particule %02d'%i,(r*cos(a),r*sin(a),z),(.025,.025,.025),glow if i%2 else cyan)
    key(o,'location',1,o.location.copy()); key(o,'location',N,(r*cos(a+.45),r*sin(a+.45),z+.25))
if cfg['preset']=='logo':
    rig=empty('Logo MSS — support 3D'); plate=cube('Support métallique',(0,0,0),(3.25,3.25,.25),gold); plate.parent=rig
    im=bpy.data.images.load(cfg['logo']); im.pack(); m=bpy.data.materials.new('Texture officielle sans redessin'); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; tex=n.new('ShaderNodeTexImage'); tex.image=im; shader=n.new('ShaderNodeEmission'); shader.inputs['Strength'].default_value=1; l.new(tex.outputs['Color'],shader.inputs['Color']); l.new(shader.outputs[0],n.get('Material Output').inputs['Surface'])
    bpy.ops.mesh.primitive_plane_add(size=3.12,location=(0,0,.132)); o=use(bpy.context.object,'Visuel officiel MSS',m); o.parent=rig
    key(rig,'rotation_euler',1,(.06,-.42,-.08)); key(rig,'rotation_euler',max(2,round(N*.7)),(0,0,0)); key(rig,'rotation_euler',N,(0,0,0))
elif cfg['preset']=='darts':
    cyl('Couronne',1.8,.22,(0,0,-.12),black)
    # Standard order, black/light singles and red/green doubles/triples.
    nums=[20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5]
    def wedge(a,b,r0,r1,m):
        angles=[a+(b-a)*i/8 for i in range(9)]; v=[(r*cos(t),r*sin(t),.012) for r in (r0,r1) for t in angles]; return mesh('Secteur',v,[(i,i+9,i+10,i+1) for i in range(8)],m)
    for i,num in enumerate(nums):
        a=pi/2-i*pi/10-pi/20; b=a+pi/10
        for lo,hi,col in [(.159,.91,black if i%2==0 else ivory),(.91,.99,red if i%2==0 else green),(.99,1.52,black if i%2==0 else ivory),(1.52,1.6,red if i%2==0 else green)]: wedge(a,b,lo,hi,col)
        bpy.ops.object.text_add(location=(1.705*cos((a+b)/2),1.705*sin((a+b)/2),.03)); o=bpy.context.object; o.data.body=str(num); o.data.align_x='CENTER'; o.data.align_y='CENTER'; o.data.size=.14; o.data.materials.append(ivory)
    cyl('Bull 25',.159,.022,(0,0,.012),green); cyl('Bull 50',.0635,.024,(0,0,.014),red)
    dart=empty('Fléchette animée'); dart.location=(0,.95,4)
    for name,r,d,z,m in [('Pointe',.012,.22,.11,steel),('Barrel',.065,.38,.41,gold),('Tige',.027,.32,.76,steel)]:
        o=cyl(name,r,d,(0,0,z),m); o.parent=dart
    for a in range(4):
        t=a*pi/2; o=mesh('Ailette',[(0,0,.87),(.21*cos(t),.21*sin(t),1.02),(.17*cos(t),.17*sin(t),1.29),(0,0,1.2)],[(0,1,2,3)],cyan); o.parent=dart
    key(dart,'location',1,(0,.95,3)); key(dart,'location',max(2,round(N*.72)),(0,.95,.03)); key(dart,'location',N,(0,.95,.03))
else:
    cyl('Podium multisports',1.7,.32,(0,0,-.13),navy); torus('Anneau or',1.72,.045,(0,0,.035),glow)
    rig=empty('Plateau rotatif')
    for i in range(8):
        a=i*pi/4; o=cube('Pilier lumineux',(2.4*cos(a),2.4*sin(a),.25),(.12,.12,.95),cyan if i%2 else gold)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=.65,location=(0,0,.75)); o=use(bpy.context.object,'Ballon stylisé',gold); o.parent=rig
    for a in (0,pi/2):
        o=torus('Anneau du ballon',.65,.018,(0,0,.75),navy); o.rotation_euler=(a,0,0); o.parent=rig
    key(rig,'rotation_euler',1,(0,0,0)); key(rig,'rotation_euler',N,(.5,.4,pi))
cam_data=bpy.data.cameras.new('Caméra MSS'); cam=bpy.data.objects.new('Caméra MSS',cam_data); s.collection.objects.link(cam); s.camera=cam; cam_data.lens=42
# Fit the subject in the shorter axis across all output formats.
distance=8.6
if cfg['camera']=='orbit': positions=[(distance*.22,-distance*.18,distance),(-distance*.18,distance*.10,distance)]
elif cfg['camera']=='dolly': positions=[(0,-distance*.12,distance*1.12),(0,0,distance*.86)]
else: positions=[(distance*.15,-distance*.15,distance),(0,0,distance*.93)]
for f,p in zip((1,N),positions):
    cam.location=p; aim(cam,(0,0,.15)); cam.keyframe_insert(data_path='location',frame=f); cam.keyframe_insert(data_path='rotation_euler',frame=f)
s.frame_set(1); s.render.filepath='//frames/frame'; bpy.ops.wm.save_as_mainfile(filepath=cfg['blend']); s.render.filepath=str(Path(cfg['folder'])/'frame'); bpy.ops.render.render(animation=True)
