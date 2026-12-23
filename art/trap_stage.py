"""Use Blender in the background with output/Birch-Crossing.blend. Pass -- test or -- final."""
from pathlib import Path
import sys, json, math
import bpy, bmesh
import numpy as np
from mathutils import Vector
sys.path.insert(0,str(Path(__file__).resolve().parent))
from trap_materials import Mechanism,choose,base
import trap_blocks,trap_collapse
from game_clips import export_clips
from preview_animation import config

assert bpy.app.background and Path(bpy.data.filepath).name=='Birch-Crossing.blend'
s=bpy.context.scene
out=Path(__file__).resolve().parents[1]/'output'
dest=out/'traps'
dest.mkdir(exist_ok=True,parents=True)
opts=sys.argv[sys.argv.index('--')+1:]
red=bool(opts and opts[0]=='redstone')
if red:
    import redstone_parts,redstone_tiles
    redstone_tiles.register()
    opts=opts[1:]
    dest=out/'redstone'
    dest.mkdir(exist_ok=True,parents=True)
    base=base/'redstone'
final=opts[0]=='final'
s.name='云桥  /  红石机关' if red else '云桥  /  四组机关'
s['redstone_course']=red
s['course_review']=True
s.render.fps=60
s.render.fps_base=1
s.frame_start=1
s.frame_end=480
s.frame_step=1
s.timeline_markers.clear()
bpy.context.preferences.filepaths.save_version=0
config(s,7)
s.render.resolution_x=1024
s.render.resolution_y=576
s.render.filepath='//frames/Crossing_'
specs=[('jump',-5.6,'跃过木障'),('slide',5.6,'滑铲过门'),('piston',16.8,'横移避让'),('collapse',28.,'飞越断口')]
if red:specs=[('jump',-5.5,'上推活塞'),('slide',5.5,'倒挂黏性活塞'),('piston',16.5,'侧面黏性活塞'),('collapse',28.,'橡木活板门')]
modules={}
for i,(kind,y,name) in enumerate(specs):
    build=redstone_parts.build if red else trap_collapse.build if kind=='collapse' else trap_blocks.build
    item=Mechanism(s,kind,build)
    modules[kind]=item
    if final:
        export_clips(s,list(item.objects.values()),{kind.title():[1,120 if kind=='collapse' and not red else 121]},dest/(kind.title()+'.glb'),base)
    item.at(i*120,y)
    s.timeline_markers.new(name,frame=1+120*i)
    s.timeline_markers.new('预警',frame=27+120*i)
    s.timeline_markers.new('通过',frame=66+120*i)

# The timber insert owns both deck and underside in its bay. Keep the bridge source intact.
for name in ('Deck Birch crossing','Deck Underside','Deck Stone rails','Deck Wall caps','Deck Oak posts','Deck Oak rails','Deck Gate','Deck Pistons','Deck Piers','Deck Corbels')+(('Deck Stone crossing',) if red else ()):
    ob=s.objects[name]
    bm=bmesh.new()
    bm.from_mesh(ob.data)
    bm.verts.ensure_lookup_table()
    cut=[]
    for i in range(0,len(bm.verts),8):
        group=[bm.verts[j] for j in range(i,min(i+8,len(bm.verts)))]
        x,y,z=sum((v.co for v in group),Vector())/len(group)
        if name=='Deck Stone crossing':
            remove=abs(y+5.5)<.1
        elif name in ('Deck Birch crossing','Deck Underside','Deck Piers','Deck Corbels'):
            remove=27<y<29 and abs(x)<2.6
        elif name in ('Deck Gate','Deck Pistons'):
            remove=x<10
        elif red:
            remove=(abs(x)<2.6 and (abs(y+6)<1 or abs(y-5.5)<.51 or abs(y-27.5)<1.5)) or (x>2.6 and 18<y<26) or (1.4<x<2.65 and y>0)
        else:
            remove=(x>1.45 and x<2.65) or (x>2.6 and 18<y<26) or (x<0 and (abs(y-5.6)<.68 or abs(y-28)<1.01 or abs(y+5.6)<.65))
        if remove:cut.extend(group)
        elif name in ('Deck Oak posts','Deck Oak rails') and x<0:
            # Mount the rail near the outside of the full-width boards. Leave the
            # inner 4.38 metres unobstructed for the runner's lateral arm swing.
            for v in group:v.co.x-=.32
    if name=='Deck Birch crossing':assert len(cut)==80,len(cut)
    if name=='Deck Stone crossing':assert len(cut)==40,len(cut)
    print('Cut',name,len(cut)//8,flush=True)
    bmesh.ops.delete(bm,geom=cut,context='VERTS')
    bm.to_mesh(ob.data)
    bm.free()

with bpy.data.libraries.load(str(out/'player'/'Classic-Actions.blend'),link=False) as (src,target):
    target.collections=[next(n for n in src.collections if 'Classic' in n)]
cl=target.collections[0]
s.collection.children.link(cl)
h=cl.all_objects['Classic  /  Hips']
parts=[h,*h.children_recursive]
assert len(parts)==11
poses={}
for f in range(1,199):
    s.frame_set(f)
    poses[f]=([o.rotation_quaternion.copy() for o in parts],h.location.copy())
for o in parts:o.animation_data_clear()
cam=bpy.data.objects.new('过障跟拍',bpy.data.cameras.new('Crossing'))
s.collection.objects.link(cam)
cam.data.passepartout_alpha=1
cam.data.clip_end=575
cam.data.clip_start=.045
s.camera=cam
sky=next(o for o in s.objects if o.type=='MESH' and o.parent and o.parent.type=='CAMERA')
sky.parent=cam
sky.location.y=-72
def ease(t):
    t=max(0,min(1,t))
    return t*t*(3-2*t)
def motion(f):
    # (entry,exit,first sample,run entry phase,run exit phase,starting X)
    segments=[(40,97,30,28,15,0),(160,218,88,17,9,0),(263,293,137,1,3,0),
              (333,363,168,15,17,-1.38),(400,457,30,28,15,0)]
    prev=segments[0][0]
    phase=segments[0][3]
    for start,end,first,p0,p1,x in segments:
        if f<start:
            span=start-prev
            correction=((p0-phase-span+14)%28)-14
            return 1+(phase-1+f-prev+(correction*ease((f-prev)/span) if span else 0))%28,x
        if f<=end:
            if first==88:
                # Extend only the low hold, so entry and recovery stay responsive.
                return first+f-start-10*ease((f-174)/19),x
            return first+(f-start),x
        phase=p1
        prev=end
    return 1+(phase-1+f-prev)%28,0
def mark(o,path,f):
    o.keyframe_insert(data_path=path,frame=f)
previous={}
for f in range(1,481):
    i=(f-1)//120
    t=f-120*i
    kind,center,_=specs[i]
    d=(t-66)*5.6/60
    y=center+d
    k,x=motion(f)
    if red and i==0:
        # Begin the take-off two frames earlier to clear the front edge of a full cube.
        k,x=motion(f+2-2*ease((f-98)/21))
    whole=int(k)
    rot,loc=poses[whole]
    if k>whole:
        other,oloc=poses[whole+1]
        rot=[q.slerp(q2,k-whole) for q,q2 in zip(rot,other)]
        loc=loc.lerp(oloc,k-whole)
    loc=loc.copy()
    loc.x+=x
    loc.y+=y
    if red and i==0:loc.z+=.37*max(0,1-((t-64)/16.5)**2)
    h.location=loc
    mark(h,'location',f)
    for ob,q in zip(parts,rot):
        q=q.copy()
        if ob in previous and previous[ob].dot(q)<0:q.negate()
        previous[ob]=q
        ob.rotation_quaternion=q
        mark(ob,'rotation_quaternion',f)
    if i==0:
        aim=Vector((0,center+.63*d,.98+.42*ease((t-44)/19)*ease((93-t)/18)))
        eye=aim+Vector((5.9,-5.35,2.33))
        lens=40
        if red:
            eye=aim+Vector((4.5,-5.65,2.75))
            lens=35
    elif i==1:
        lower=ease((t-39)/25)
        eye=Vector((1.35,y-5.55,2.6-1.67*lower))
        aim=Vector((0,y+1.1,1.44-.62*lower+.26*ease((t-85)/25)))
        lens=32+7*lower
    elif i==2:
        eye=Vector((.62,y-5.65,3.45))
        aim=Vector((-.48,y+1.75,.88))
        lens=31
        if red:
            eye=Vector((1.32,y-5.8,3.35))
            aim=Vector((-.18,y+1.65,.87))
    else:
        aim=Vector((0,center+.62*d,.66+.22*ease((t-45)/12)*ease((82-t)/14)))
        eye=aim+Vector((6.72,-4.25,3.23))
        lens=36
    cam.location=eye
    cam.rotation_euler=(aim-eye).to_track_quat('-Z','Y').to_euler()
    cam.data.lens=lens
    for prop in ['location','rotation_euler']:mark(cam,prop,f)
    mark(cam.data,'lens',f)

# Measure the actual character's mesh in the aperture at every frame.
points={o:np.array([(*v.co,1) for v in o.data.vertices]) for o in parts if o.type=='MESH'}
clearance=[]
for i,(kind,center,name) in enumerate(specs):
    checks=[]
    for t in range(43,90):
        f=t+i*120
        s.frame_set(f)
        for o,vs in points.items():
            p=vs@np.array(o.matrix_world).T
            signed=p[:,1]-center
            width=([.51,.51,.51,1.0] if red else [.30,.46,.645,1.0])[i]
            mask=abs(signed)<width
            if not mask.any():continue
            distances=([p[:,2]-1,1.5-p[:,2],-.5-p[:,0],p[:,2]] if red else [p[:,2]-.768,1.375-p[:,2],-.72-p[:,0],p[:,2]])[i]
            checks.append((float(distances[mask].min()),f,o.name))
    print('Clearance',kind,min(checks),flush=True)
    clearance.append(min(checks)[0])
from mathutils.bvhtree import BVHTree
def tree(ob,vertices=None):
    vs=[ob.matrix_world@v.co for v in ob.data.vertices] if vertices is None else vertices
    return BVHTree.FromPolygons(vs,[p.vertices[:] for p in ob.data.polygons])
rails=[tree(s.objects['Deck Oak '+label]) for label in ('posts','rails')]
contacts=[]
for f in range(272,353):
    s.frame_set(f)
    for ob,vs in points.items():
        coords=(vs@np.array(ob.matrix_world).T)[:,:3]
        if coords[:,0].min()>-1.87:continue
        body=tree(ob,coords.tolist())
        if any(body.overlap(rail) for rail in rails):contacts.append((f,ob.name))
print('Rail contacts',len(contacts),contacts[:8],flush=True)
if red:
    for i,(kind,y,_) in enumerate(specs):
        hits=[]
        for frame in range(i*120+42,i*120+90):
            s.frame_set(frame)
            hazards=[tree(o) for o in modules[kind].objects.values() if o.type=='MESH']
            for ob in points:
                body=tree(ob)
                if any(body.overlap(hazard) for hazard in hazards):hits.append((frame,ob.name))
        print('Mesh overlaps',kind,len(hits),hits[:8],flush=True)
        if final:assert not hits,(kind,hits)
for w in bpy.context.window_manager.windows:
    for a in w.screen.areas:
        if a.type!='VIEW_3D':continue
        v=a.spaces.active
        v.camera=cam
        choose(v.region_3d,'view_perspective','CAMERA')
        v.region_3d.view_camera_zoom=22
        choose(v.shading,'type','SOLID')
        choose(v.shading,'color_type','TEXTURE')
        v.shading.studio_light='paint.sl'
        v.shading.show_specular_highlight=False
        v.overlay.show_overlays=False
        v.show_gizmo=False
s.frame_set(65)
bpy.data.orphans_purge(do_recursive=True)
if final:
    assert min(clearance)>0,clearance
    assert not contacts
    bpy.ops.wm.save_as_mainfile(filepath=str(dest/'Crossing-Actions.blend'),compress=True)
else:
    s.cycles.samples=4
    s.render.resolution_percentage=52
    for f in list(map(int,opts[1:])) or (4,48,65,116,136,168,190,235,274,305,360,393,426,462):
        s.frame_set(f)
        s.render.filepath=str(base/('review-%03d.png'%f))
        bpy.ops.render.render(write_still=True,scene=s.name)
