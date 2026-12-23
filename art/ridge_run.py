"""Blender 5.3 background art study, using Birch-Crossing.blend as the source landscape."""
import sys, math, ast, json
from pathlib import Path
from collections import defaultdict
import bpy, numpy as np
from mathutils import Vector,Quaternion
from mathutils.bvhtree import BVHTree
src=Path(__file__).resolve().parent
sys.path.insert(0,str(src))
import ridge_layout,redstone_tiles,redstone_parts
from trap_materials import Mechanism,fill,choose
from preview_animation import config
assert bpy.app.background and Path(bpy.data.filepath).name=='Birch-Crossing.blend'
args=sys.argv[sys.argv.index('--')+1:]
final=args[0]=='final'
spec=ridge_layout.description(int(args[1]) if len(args)>1 else 22)
out=src.parent/'output'
dest=out/'ridge'
aux=out/'preview'/'ridge'
for d in (dest,aux):d.mkdir(exist_ok=True,parents=True)
s=bpy.context.scene
s.name='云桥  /  转弯与连续过障'
s['ridge_preview']=True
s['layout_seed']=spec['seed']
s['layout_spec']=json.dumps(spec)
print('Layout',spec,flush=True)
s.timeline_markers.clear()
s.render.fps=60
s.render.fps_base=1.
s.frame_start=1
s.frame_step=1
bpy.context.preferences.filepaths.save_version=0
s.render.resolution_x=540
s.render.resolution_y=960
s.render.filepath='//frames/Ridge_'
config(s,6)
redstone_tiles.register()
for obj in list(s.objects):
    if obj.name.startswith('Deck '):bpy.data.objects.remove(obj,do_unlink=True)
    elif obj.name.startswith('Terrain ') and 'River' not in obj.name:
        # The source mountains have a ravine facing +X. Mirror this corridor with
        # the selected exit so westbound runs don't cut through the forest.
        if spec['side']<0:
            obj.scale.x=-obj.scale.x
            obj.location.x=-obj.location.x
        # Reuse the same meshes in the second view direction so the turn reveals
        # a second valley. The running surface remains above the valley floor.
        dup=obj.copy()
        dup.name='Pass / '+obj.name
        obj.users_collection[0].objects.link(dup)
        dup.location=(spec['side']*54,spec['jt'],0)
        dup.rotation_euler.z=-spec['side']*math.pi/2
def collection(name):
    col=bpy.data.collections.new(name)
    s.collection.children.link(col)
    return col
def obj(col,name,mesh):
    o=bpy.data.objects.new(name,mesh)
    col.objects.link(o)
    return o
surface=collection('路径  /  原点在丁字口')
blocks=defaultdict(list)
ridge_layout.geometry(spec,lambda tag,xyz,dims,m:blocks[tag].append((xyz,dims,m)))
objs={}
sg=spec['side']
edge=spec['edge']
jt=spec['jt']
rad=spec['radius']
a=spec['near']
b=a+spec['length']
gate=spec['gate']
gap1=spec['after']
gap2=spec['second']
for name,rows in blocks.items():
    anchor=Vector((0,jt,0))
    if name=='CornerSample':anchor.y+=29
    elif name in ('Edge','Approach','Recovery','Ridge','Runout','Exit','ArchDeck'):
        anchor.x=sg*(min(sg*p[0] for p,d,m in rows)-.5)
    elif name=='Branch':anchor.x=-2.5*sg
    me=bpy.data.meshes.new('Surface / '+name)
    fill(me,[(tuple(Vector(p)-anchor),d,m) for p,d,m in rows])
    o=obj(surface,'Ridge.'+name,me)
    o.location=anchor
    objs[name]=o
    if name=='CornerSample':
        o.hide_render=o.hide_viewport=True
jump=60
turn=jump+round(spec['before']*10)
side1=turn+a*10-48
side2=turn+b*10
low=turn+gate*10
lift1=turn+round(gap1*10)
lift2=turn+round(gap2*10)
s.frame_end=lift2+48
for t,label in [(1,'石桥'),(jump,'跨断口'),(turn,'落地右转' if sg>0 else '落地左转'),(side1,'贴边'),(side2,'回正'),(low-26,'压身'),(low,'穿门'),(lift1,'跳上岩脊'),(lift2,'跳回石桥')]:
    s.timeline_markers.new(label,frame=t)
# Local redstone animation, with a longer anticipation on the approaching straight.
module=Mechanism(s,'slide',redstone_parts.build)
module.at(low-72,jt)
module.root.location.x=gate*sg
yaw=Quaternion((0,0,1),-sg*math.pi/2)
module.root.rotation_quaternion=yaw
with bpy.data.libraries.load(str(out/'player'/'Classic-Actions.blend'),link=False) as (source,target):
    target.collections=[next(n for n in source.collections if 'Classic' in n)]
cl=target.collections[0]
s.collection.children.link(cl)
hips=cl.all_objects['Classic  /  Hips']
parts=[hips,*hips.children_recursive]
poses={}
for f in range(1,261):
    s.frame_set(f)
    poses[f]=([o.rotation_quaternion.copy() for o in parts],hips.location.z)
for o in parts:o.animation_data_clear()
cam=obj(s.collection,'竖屏跟拍',bpy.data.cameras.new('Camera • Ridge'))
cam.data.passepartout_alpha=1
cam.data.clip_end=575
cam.data.clip_start=.038
s.camera=cam
sky=next(o for o in s.objects if o.type=='MESH' and o.parent and o.parent.type=='CAMERA')
sky.parent=cam
sky.location.y=-72
def ease(t):
    t=max(0,min(1,t))
    return t*t*(3-2*t)
def samp(f):
    def leap(t):return (t-26,t+31,30,28,15)
    def dodge(t,dir):return (t,t+30,137,1,3) if dir<0 else (t,t+30,168,15,17)
    segments=[leap(jump),(turn-15,turn+15,230 if sg>0 else 199,15 if sg>0 else 1,17 if sg>0 else 3),
               dodge(side1,edge),dodge(side2,-edge),(low-26,low+31,88,17,9),leap(lift1),leap(lift2)]
    last=segments[0][0];phase=28
    for start,end,first,p0,p1 in segments:
        if f<start:
            span=start-last
            correction=(p0-phase-span+14)%28-14
            return 1+(phase-1+f-last+(correction*ease((f-last)/span) if span else 0))%28
        if f<=end:
            dt=f-start
            return first+dt-(9*ease((dt-14)/19) if first==88 else 0)
        last=end;phase=p1
    return 1+(phase-1+f-last)%28
def offset(f):
    return 1.38*edge*(ease((f-side1-2)/25)-ease((f-side2-2)/25))
def path(f):
    d=(f-turn)/10
    if d<-rad:return Vector((0,jt+d,0))
    if d>rad:return Vector((sg*d,jt-sg*offset(f),0))
    u=(d+rad)/(2*rad)
    return Vector((sg*rad*u*u,jt-rad*(1-u)**2,0))
def key(o,f,*names):
    for n in names:o.keyframe_insert(data_path=n,frame=f)
previous={}
for f in range(1,s.frame_end+1):
    k=samp(f)
    u=int(k)
    rot,z=poses[u]
    rot=list(rot)
    if k>u:
        other,oz=poses[u+1]
        rot=[q.slerp(q2,k-u) for q,q2 in zip(rot,other)]
        z+=(oz-z)*(k-u)
    if f>turn+15:rot[0]=yaw
    p=path(f)
    hips.location=p+Vector((0,0,z))
    key(hips,f,'location')
    for o,q in zip(parts,rot):
        q=q.copy()
        if o in previous and previous[o].dot(q)<0:q.negate()
        o.rotation_quaternion=q
        previous[o]=q
        key(o,f,'rotation_quaternion')
    angle=sg*math.pi/2*ease((f-turn+16)/39)
    forward=Vector((math.sin(angle),math.cos(angle),0))
    delta=f-low
    down=ease((delta+33)/30)*ease((51-delta)/25)
    push=ease((delta+26)/33)*ease((72-delta)/34)
    arc=sum(ease((f-t+20)/20)*ease((t+28-f)/28) for t in (jump,lift1,lift2))
    target=p.copy()
    if f>turn+15:target.y+=sg*offset(f)*.24
    eye=target-forward*(5.26-push*1.98)+Vector((0,0,4.05-3.12*down+.32*arc))
    eye+=Vector((0,-sg*.65*down,0))
    aim=target+forward*(3.45-1.47*push)+Vector((0,0,1.06-.43*down+.12*arc))
    cam.location=eye
    cam.rotation_euler=(aim-eye).to_track_quat('-Z','Y').to_euler()
    cam.data.lens=24.7-3.6*push-1.6*ease((f-turn+25)/18)*ease((turn+36-f)/19)
    key(cam,f,'location','rotation_euler')
    key(cam.data,f,'lens')

# Independently hideable pickup guide, using the project's own pixel models.
guide=collection('矿物  /  路线提示')
art={n.targets[0].id:ast.literal_eval(n.value) for n in ast.parse((src/'loot.py').read_text(encoding='utf8')).body
     if isinstance(n,ast.Assign) and getattr(n.targets[0],'id',None) in ('ingot','gem','cut')}
palettes={'Gold':('ingot',['623411','ae6414','db9221','ffce3b','ffea81','fff9df']),
          'Emerald':('gem',['073f31','0b895b','07b95d','3dee71','95ffa8','e2fff3']),
          'Iron':('ingot',['343c4c','606c75','9daaba','d5dde4','edf5fc','ffffff']),
          'Diamond':('cut',['073b55','087ca3','23c0d8','5feafa','a4f8ff','f1ffff'])}
meshes={}
for ore,(profile,colors) in palettes.items():
    rows=[];bitmap=art[profile];step=.036 if profile=='ingot' else .039
    for ri,row in enumerate(bitmap):
        j=0
        while j<len(row):
            m=j+1
            while m<len(row) and row[m]==row[j]:m+=1
            if row[j]!=' ':
                ix='#bmlhw'.index(row[j])
                rows.append(((((j+m)-len(row))*.5*step,0,((len(bitmap)-1)*.5-ri)*step),
                          ((m-j)*step,(2+ix*.056)*step,step),'#'+colors[ix]))
            j=m
    me=bpy.data.meshes.new('Pickup / '+ore)
    fill(me,rows)
    for mat in me.materials:
        nt=mat.node_tree
        sh=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
        tex=next(n for n in nt.nodes if n.type=='TEX_IMAGE')
        nt.links.new(tex.outputs['Color'],sh.inputs['Emission Color'])
        sh.inputs['Emission Strength'].default_value=.32
    meshes[ore]=me
for f in range(17,s.frame_end+26,13):
    ore='Gold'
    if turn+24<f<side2+6:ore='Emerald'
    if low-32<f<low+32:ore='Iron'
    if f>=lift1-14:ore='Diamond' if abs(f-lift1)<9 or abs(f-lift2)<9 else 'Gold'
    o=obj(guide,ore+'.'+str(f),meshes[ore])
    p=path(f)
    z=.71+max(max(0,1-((f-t)/23)**2) for t in (jump,lift1,lift2))*1.13
    if abs(f-low)<31:z=.39
    p.z=z
    o.location=p
    base=-sg*math.pi/2*ease((f-turn+15)/30)
    for t,d,scale in [(1,-.42,1),(f-34,-.35,1),(f-6,.49,1),(f-3,.62,1.08),(f+1,.73,0)]:
        if t<1:continue
        toward=-sg*math.pi/2*ease((t-turn+15)/35)
        o.rotation_euler=(-.16,.12*math.sin(f),toward+d)
        o.scale=(scale,)*3
        key(o,t,'rotation_euler','scale')
# Frame-by-frame body clearance and support checks, including the narrowing.
def tree(o):return BVHTree.FromPolygons([o.matrix_world@v.co for v in o.data.vertices],[p.vertices[:] for p in o.data.polygons])
bodies={o:np.array([(*v.co,1.) for v in o.data.vertices]) for o in parts if o.type=='MESH'}
hits=[]
s.frame_set(1)
edgeTree=tree(objs['Edge'])
metrics={k:[] for k in ('Gap','Gate','Edge')}
for f in range(1,s.frame_end+1):
    if min(abs(f-t) for t in (jump,turn,low,lift1,lift2))>24 and not side1<=f<=side2+30:continue
    s.frame_set(f)
    gateTest=abs(f-low)<20
    safety=[tree(o) for o in module.objects.values() if o.type=='MESH'] if gateTest else []
    for o,v in bodies.items():
        pts=v@np.array(o.matrix_world).T
        x=pts[:,0]*sg
        if gateTest:
            mask=abs(x-gate)<.506
            if mask.any():metrics['Gate'].append(1.5-max(pts[mask,2]))
            if any(tree(o).overlap(t) for t in safety):hits.append((f,o.name))
        if side1<=f<=side2+30 and abs(hips.location.x)>=a-.51 and abs(hips.location.x)<=b-.49:
            metrics['Edge'].append(min(pts[:,1]*sg*-edge-jt*sg*-edge)-.5)
            if max(pts[:,1]*sg*-edge-jt*sg*-edge)>2.12 and tree(o).overlap(edgeTree):hits.append((f,o.name))
        if min(abs(f-t) for t in (jump,lift1,lift2))<20:
            mask=abs(pts[:,1]-jt+spec['before'])<1 if f<turn else (abs(x-gap1)<1)|(abs(x-gap2)<1)
            if mask.any():metrics['Gap'].append(min(pts[mask,2]))
print('CLEAR',{k:float(min(v)) for k,v in metrics.items()},'CONTACTS',hits[:10],flush=True)
for w in bpy.context.window_manager.windows:
    for a_ in w.screen.areas:
        if a_.type!='VIEW_3D':continue
        v=a_.spaces.active
        v.camera=cam
        choose(v.region_3d,'view_perspective','CAMERA')
        v.region_3d.view_camera_zoom=25
        choose(v.shading,'type','SOLID')
        choose(v.shading,'color_type','TEXTURE')
        v.shading.studio_light='paint.sl'
        v.shading.show_specular_highlight=False
        v.overlay.show_overlays=False
        v.show_gizmo=False
bpy.data.orphans_purge(do_recursive=True)
s.frame_set(34)
if final:
    assert not hits and min(min(a) for a in metrics.values())>-.002
    suffix='' if spec['seed']==22 else '-'+str(spec['seed'])
    bpy.ops.wm.save_as_mainfile(filepath=str(dest/('Ridge-Run'+suffix+'.blend')),compress=True)
    (dest/('layout'+suffix+'.json')).write_text(json.dumps(spec,indent=2)+'\n',encoding='utf8')
else:
    s.cycles.samples=3
    s.render.resolution_percentage=45
    for f in list(map(int,args[2:])) or [1,40,60,86,111,124,135,148,176,211,253,293,312,329,343,355,366,382,395,401,411,420,449,484,500,538]:
        s.frame_set(f)
        s.render.filepath=str(aux/('shot-%03d.png'%f))
        bpy.ops.render.render(write_still=True,scene=s.name)
