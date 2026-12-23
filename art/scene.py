"""Run in Blender. Builds the art study in a separate scene."""
import bpy, os, math, random, time
import numpy as np
from pathlib import Path
from mathutils import Matrix,Vector,Euler
from functools import lru_cache
from collections import defaultdict
from math import radians, sin, cos, pi, sqrt
root=Path(__file__).resolve().parent
start=time.time()
mark='skytrail.preview.v01'
def pick(obj,prop,desired):
    vals=[e.identifier for e in obj.bl_rna.properties[prop].enum_items]
    if desired not in vals: raise ValueError((desired,vals))
    return desired
def set_enum(obj,prop,desired):
    try:setattr(obj,prop,desired)
    except TypeError as e: print('unsupported',desired,str(e))
@lru_cache(None)
def rgb(s):
    s=s.strip('#')
    return tuple(((int(s[i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4))
def new_obj(name,data,coll):
    ob=bpy.data.objects.new(name,data)
    coll.objects.link(ob)
    ob[mark]=True
    return ob
def collection(name):
    c=bpy.data.collections.new(name)
    scene.collection.children.link(c)
    c[mark]=True
    return c
base=bpy.context.window.scene
scene=bpy.data.scenes.new('风渡 • Skytrail')
scene[mark]=True
scene.render.resolution_x=900
scene.render.resolution_y=1600
scene.render.resolution_percentage=100
scene.render.fps=30
set_enum(scene.render,'engine','CYCLES')
set_enum(scene.cycles,'device','GPU')
scene.cycles.samples=20
scene.cycles.preview_samples=6
scene.cycles.max_bounces=3
scene.cycles.diffuse_bounces=2
scene.cycles.use_denoising=True
set_enum(scene.view_settings,'view_transform','Khronos PBR Neutral')
scene.view_settings.exposure=0
colls={key:collection(name) for key,name in [('Hero','01   跑者    /    Ember'),('Loot','02   拾取物    /    Ore'),('Gate','03   低梁    /    Gate'),('Trail','04   高架桥    /    Bridge'),('Lamps','05   角灯    /    Lantern'),('Valley','06   峡谷    /    Valley'),('Sky','07   天空    /    Cloud'),('Light','08   镜头与光    /    Shot')]}
def cam(name,loc,target,fl):
    c=bpy.data.cameras.new(name)
    c.lens=fl
    c.sensor_width=36
    c.clip_end=500
    c.passepartout_alpha=1
    obj=new_obj(name,c,colls['Light'])
    obj.location=loc
    obj.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
    return obj
camera=cam('01 • 追逐  /  Mobile',(0,-7.4,4.95),(0,13,-.46),33.5)
scene.camera=camera
cam('02 • 桥外  /  Promenade',(-6.8,-6.7,4.1),(.3,4,.95),30)
cam('03 • 人物  /  Runner',(2.45,3.9,1.88),(0,0,1.05),55)
def sun(name,where,energy,col,angle):
    d=bpy.data.lights.new(name,pick(bpy.types.Light,'type','SUN'))
    d.energy=energy
    d.color=rgb(col)
    d.angle=radians(angle)
    o=new_obj(name,d,colls['Light'])
    o.location=where
    o.rotation_euler=(-Vector(where)).to_track_quat('-Z','Y').to_euler()
sun('Warm afternoon',(-7,-4,10),3.0,'#fff0d7',4.8)
world=bpy.data.worlds.new('风渡 • Clear day')
scene.world=world
world.use_nodes=True
def node(tree,n,x,y):
    a=tree.nodes.new('ShaderNode'+n)
    a.location=(x,y)
    return a
wt=world.node_tree
wt.nodes.clear()
wo=node(wt,'OutputWorld',860,0)
bg=node(wt,'Background',650,0)
wc=node(wt,'TexCoord',-670,0)
sep=node(wt,'SeparateXYZ',-450,0)
ramp=node(wt,'MapRange',-245,0)
ramp.inputs[1].default_value=-.02
ramp.inputs[2].default_value=.31
wcsky=node(wt,'MixRGB',0,0)
wcsky.inputs[1].default_value=(*rgb('#E5F6FF'),1)
wcsky.inputs[2].default_value=(*rgb('#459DED'),1)
mix=node(wt,'MixRGB',420,0)
mix.inputs[1].default_value=(*rgb('#A3C5F2'),1)
ray=node(wt,'LightPath',180,400)
wl=wt.links.new
wl(wc.outputs['Generated'],sep.inputs[0])
wl(sep.outputs[2],ramp.inputs[0])
wl(ramp.outputs[0],wcsky.inputs[0])
wl(wcsky.outputs[0],mix.inputs[2])
wl(ray.outputs['Is Camera Ray'],mix.inputs[0])
wl(mix.outputs[0],bg.inputs[0])
bg.inputs[1].default_value=1.03
wl(bg.outputs[0],wo.inputs[0])
@lru_cache(None)
def surface(glow):
    m=bpy.data.materials.new('Skytrail • Sunstone' if not glow else 'Skytrail • Glow '+str(glow))
    m.use_nodes=True
    nt=m.node_tree
    nt.nodes.clear()
    link=nt.links.new
    v=node(nt,'VertexColor',-700,150)
    v.layer_name='Paint'
    bs=node(nt,'BsdfPrincipled',-390,0)
    bs.inputs['Roughness'].default_value=.81
    bs.inputs['Specular IOR Level'].default_value=.16
    link(v.outputs[0],bs.inputs['Base Color'])
    if glow:
        link(v.outputs[0],bs.inputs['Emission Color'])
        bs.inputs['Emission Strength'].default_value=glow
    air=node(nt,'Emission',-280,300)
    air.inputs[0].default_value=(*rgb('#BFDEFA'),1)
    dist=node(nt,'CameraData',-700,570)
    rng=node(nt,'MapRange',-390,610)
    rng.inputs[1].default_value=12
    rng.inputs[2].default_value=143
    rng.inputs[4].default_value=.67
    link(dist.outputs['View Distance'],rng.inputs[0])
    mx=node(nt,'MixShader',10,310)
    link(rng.outputs[0],mx.inputs[0])
    link(bs.outputs[0],mx.inputs[1])
    link(air.outputs[0],mx.inputs[2])
    out=node(nt,'OutputMaterial',250,320)
    link(mx.outputs[0],out.inputs['Surface'])
    return m
data=defaultdict(list)
def cube(group, center, size, color, matrix=None, glow=0):
    data[group].append((center,size,rgb(color) if isinstance(color,str) else color[:3],matrix,float(glow)))
def box(group, center, size, color, rot=(0,0,0), glow=0):
    matrix=None
    if any(rot):
        matrix=Matrix.Translation(Vector(center)) @ Euler(rot).to_matrix().to_4x4() @ Matrix.Translation(-Vector(center))
    cube(group,center,size,color,matrix,glow)
base_corners=np.array([[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]],dtype=np.float32)*.5
box_faces=np.array([[3,2,1,0],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]],dtype=np.int32)
def bake(key,items):
    n=len(items)
    centers,sizes,colors,mats,glows=zip(*items)
    points=np.array(centers,dtype=np.float32)[:,None,:]+np.array(sizes,dtype=np.float32)[:,None,:]*base_corners[None,:,:]
    for i,mat in enumerate(mats):
        if mat is not None:
            x=np.asarray(mat)
            points[i]=points[i]@x[:3,:3].T+x[:3,3]
    pivot=(points.min(axis=(0,1))+points.max(axis=(0,1)))*.5
    points-=pivot
    faces=box_faces[None,:,:]+np.arange(n,dtype=np.int32)[:,None,None]*8
    m=bpy.data.meshes.new(key)
    m.vertices.add(8*n)
    m.vertices.foreach_set('co',points.flatten())
    m.loops.add(24*n)
    m.loops.foreach_set('vertex_index',faces.flatten())
    m.polygons.add(6*n)
    m.polygons.foreach_set('loop_start',np.arange(6*n,dtype=np.int32)*4)
    strengths,ind=np.unique(np.array(glows),return_inverse=True)
    for power in strengths:m.materials.append(surface(float(power)))
    m.polygons.foreach_set('material_index',np.repeat(ind,6).astype(np.int32))
    m.update(calc_edges=True)
    m.polygons.foreach_set('use_smooth',np.zeros(6*n,dtype=bool))
    attr=m.color_attributes.new(name='Paint',type=pick(bpy.types.Attribute,'data_type','BYTE_COLOR'),domain=pick(bpy.types.Attribute,'domain','POINT'))
    c=np.ones((n,4),dtype=np.float32)
    c[:,:3]=colors
    attr.data.foreach_set('color',np.repeat(c,8,axis=0).flatten())
    obj=new_obj(key,m,colls.get(key.split(' ')[0],colls['Trail']))
    obj.location=pivot
    if key.startswith(('Sky','Loot')):obj.visible_shadow=False
    return obj
def read_part(name):
    src=root/(name+'.py')
    if src.exists():
        env={**globals(),'__file__':str(src)}
        exec(compile(src.read_text(encoding='utf-8-sig'),str(src),'exec'),env)
        print(name,sum(map(len,data.values())))
for part in ('bridge','loot','gateway','runner','valley','corner'):read_part(part)
objects={key:bake(key,lst) for key,lst in data.items()}
bpy.context.window.scene=scene
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        sp=area.spaces.active
        sp.overlay.show_overlays=False
        sp.show_gizmo=False
        sp.camera=camera
        rv=sp.region_3d
        set_enum(rv,'view_perspective','CAMERA')
        rv.view_camera_zoom=1
        rv.view_camera_offset=(0,0)
        set_enum(sp.shading,'type','SOLID')
        set_enum(sp.shading,'color_type','VERTEX')
        set_enum(sp.shading,'light','STUDIO')
        sp.shading.studio_light='outdoor.sl'
        sp.shading.show_cavity=True
        sp.shading.show_shadows=True
        set_enum(sp.shading,'background_type','VIEWPORT')
        sp.shading.background_color=rgb('#84c6ef')
        sp.clip_end=550
        area.tag_redraw()
bpy.context.view_layer.update()
print(scene.name, len(objects),sum(map(len,data.values())), 'blocks', time.time()-start)
read_part('finish')
