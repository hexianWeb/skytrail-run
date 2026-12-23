"""Build an editable local-space chase rig and a looping animation in an isolated studio."""
from pathlib import Path
import bpy,sys,math
import numpy as np
from math import sin,cos,pi,sqrt,radians
from mathutils import Vector as V, Quaternion, Matrix as M, Euler
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here))
from longarm_body import build,choose
s=bpy.context.scene
assert bpy.app.background and s.get('classic_motion')
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
folder=here.parent/'output'/'enemies'
tmp=folder.parent/'preview'/'longarm'
tmp.mkdir(exist_ok=True,parents=True)
old=s.objects['Classic  /  Hips'].users_collection[0]
for o in list(old.objects):bpy.data.objects.remove(o,do_unlink=True)
bpy.data.collections.remove(old)
studio=s.camera.users_collection[0]
for o in list(studio.objects):
    if o.type=='CAMERA':bpy.data.objects.remove(o,do_unlink=True)
del s['classic_motion']
s['bonebill']=True
s.name='长喙  /  奔跑与追击'
s.timeline_markers.clear()
col=bpy.data.collections.new('Longarm')
s.collection.children.link(col)
root,rig,verts,parents=build(col)
s.render.fps=60
s.frame_start=1;s.frame_end=280
for f,label in [(1,'交替撑地'),(121,'加速追击'),(233,'蓄力'),(250,'探爪'),(259,'落掌'),(270,'复跑')]:
    s.timeline_markers.new(label,frame=f)

def P(pos,pitch=0,bank=0,yaw=0):
    return M.Translation(V(pos)) @ Euler(tuple(map(radians,(pitch,bank,yaw)))).to_matrix().to_4x4()
def mix(a,b,t):
    return a+(b-a)*t
def smooth(t):
    t=min(1,max(0,t));return t*t*(3-2*t)
def curve(K,x):
    # Cubic interpolation with monotone tangents to avoid sliding or digging at contact.
    if x<=K[0][0]:return np.array(K[0][1:],dtype=float)
    if x>=K[-1][0]:return np.array(K[-1][1:],dtype=float)
    i=next(i for i in range(len(K)-1) if K[i+1][0]>=x)
    def velocity(j):
        return (np.asarray(K[j+1][1:],float)-K[j][1:])/(K[j+1][0]-K[j][0])
    def tangent(j):
        if j<=0 or j>=len(K)-1:return np.zeros(len(K[0])-1)
        u,v=velocity(j-1),velocity(j)
        return np.where(u*v>0,2*u*v/np.where(u+v==0,1,u+v),0)
    d=K[i+1][0]-K[i][0];t=(x-K[i][0])/d
    a,b=np.array(K[i][1:]),np.array(K[i+1][1:])
    return (1-t)**2*((1+2*t)*a+d*t*tangent(i))+t*t*((3-2*t)*b-d*(1-t)*tangent(i+1))

def link(a,b):
    return M.Translation(a) @ V((0,0,-1)).rotation_difference((b-a).normalized()).to_matrix().to_4x4()
def bend(a,b,length,lower,pole):
    # Analytic two-bone IK with a fixed world-space pole for each limb.
    d=b-a;size=d.length
    axis=d.normalized()
    perpendicular=(pole-axis*pole.dot(axis)).normalized()
    depth=(size**2+length**2-lower**2)/(2*size)
    return a+depth*axis+sqrt(max(0,length**2-depth**2))*perpendicular
def zmin(key,T):
    return (verts[key] @ np.asarray(T[2][:3])).min()+T[2][3]
def yfront(key,T):
    return (verts[key] @ np.asarray(T[1][:3])).max()+T[1][3]

# Grounded time is solved in world distance. A planted tip travels 56 skin pixels per stride.
def hand(ph,burst):
    if ph<.36:
        return np.array((14,17.4-56*ph,0,0,0,0))
    return curve([
        (.34,14,-1.64,0,0,0,0),(.36,14,-2.76,0,0,0,0),
        (.42,14.1,-5.4,1.2,-19,-11,-5),
        (.54,13.6,-5,2.0,-36,-16,-9),
        (.66,13.8,2,3.1,-22,-11,-11),
        (.79,14.5,13.4,6.2+burst*.28,-5,-7,-7),
        (.885,14.9,19.7+burst,6+burst,10,2,-4),
        (.947,14.2,20,2.1,5,2,0),
        (1,14,17.4,0,0,0,0),(1.04,14,15.16,0,0,0,0)],ph)
def foot(ph):
    if ph<.24:return np.array((4,-4.5-56*ph,0,0))
    return curve([
        (.20,4,-15.7,0,0),(.24,4,-17.94,0,0),(.34,4,-21.2,2.1,-42),
        (.49,4.6,-20.5,4.6,-75),(.65,5,-13,5,-52),
        (.79,4.5,-6.5,4,-26),(.92,4,-2.8,1.8,6),
        (1,4,-4.5,0,0),(1.04,4,-6.74,0,0)],ph)

# Pounce: compress, throw the right hand, catch the weight with the left, recover.
leap_body=[
 (0,0,0,18,12,0,0,-10,0),(7,0,-2.1,14.2,3,0,0,-4,-5),
 (11,0,0,16,8,3,4,-5,-8),(16,.6,3.8,21.2,6,7,11,-13,-11),
 (18,.7,4.3,21.6,2,7,11,-15,-12),(21,.75,4,20,-3,5,10,-10,-9),
 (25,0,2,15.3,1,-6,4,-4,-3),(28,-.3,.7,14,6,-8,-3,0,0),
 (34,0,0,17,11,0,-4,-10,0),(42,0,0,19,11,0,0,-10,0)]
leap_hands=[
 [(0,14,17,0,0,0,0),(7,14,9,0,0,0,0),(10,15,7,1,-24,-12,-5),
  (14,13,19,7,-10,-9,3),(18,9,28,8.4,6,-7,7),(20,9,27.3,7.3,5,-6,8),
  (24,12,22,1.2,2,0,3),(26,13,18,0,0,0,0),(32,13,9,0,0,0,0),
  (36,14,3,0,0,0,0),(39,13.6,.3,1.7,-26,-11,-7),(42,13.6,6,3.2,-16,-8,-8),
  (46,14.6,18,5,4,0,-2),(49,14,17.4,0,0,0,0)],
 [(0,14,-5,2,-31,-15,-8),(7,14,9,0,0,0,0),(10,14,5,0,0,0,0),
  (14,14,-3,1,-26,-22,0),(18,16,2,3.8,-31,-18,-5),(22,15,15,1,0,0,0),
  (23,14,14,0,0,0,0),(30,14,3.5,0,0,0,0),(33,15,1,1,-22,-8,-7),
  (36,15,8,3,8,-5,-5),(38,14,11,0,0,0,0),(44,14,2,0,0,0,0),
  (47,15,-2.5,1,-16,-13,-8),(49,15,-5,3,-55,-19,-10)]]
leap_feet=[
 (0,4,-11,0,0),(6,4.4,-10,.1,-16),(10,4,-14,0,-36),
 (13,4,-17,1,-58),(18,4,-17,5,-67),(21,4,-13,4,-54),
 (25,4.8,-8,1.5,-22),(29,4,-6,0,0),(35,4,-15,0,-4),(41,4,-14,2,-31)]

metrics=[]
def motion(frame):
    attack=frame>=233
    t=frame-232
    if frame<=120: phase=(frame-1)/40
    elif not attack:phase=(frame-121)/28
    else:phase=mix((t-1)/28,(t-49)/40,smooth((t-23)/19))
    if attack and t>=32:phase=(t-49)/40
    if attack and t<8:phase*=.45
    phase=phase%1
    q=phase*2*pi
    fast=0 if frame<=120 else smooth((frame-120)/8)*(1-smooth((frame-248)/14))
    weight=smooth((t-1)/7)*smooth((44-t)/10) if attack else 0
    compression=cos(2*q-1.26)
    body=np.array([.78*cos(q+.3),.48*sin(q*2),19.15-(1.45+fast*.5)*compression-.75*fast,
        11.8-2.4*compression-4*fast,6.5*cos(q-.35),6.7*cos(q+.32),-10-3.2*cos(2*q-2)-fast*4,0])
    if weight:body=mix(body,curve(leap_body,t),weight)
    x,y,h,pitch,bank,yaw,aim,drop=body
    result={}
    C=result['Chest']=P((x,y,h),pitch,bank,yaw)
    neck=C @ V((0,11.5,.35))
    H=result['Skull']=P(neck,aim,bank*.22,yaw*.24)
    result['Bill']=H
    result['Mandible']=H @ P((0,3.8,-2),drop-1.3-.88*sin(2*q-.75))
    for idx,(side,k) in enumerate(((1,'.R'),(-1,'.L'))):
        ph=(phase+idx*.5)%1
        swing=hand(ph,fast)
        if weight or attack:
            hand_blend=smooth((t-1)/4)*smooth((49-t)/4)
            swing=mix(swing,curve(leap_hands[idx],t),hand_blend)
        wx,wy,air,wr,curl,palm_yaw=swing
        a=C @ V((10*side,5,1))
        palm=P((wx*side,wy,0),wr,0,palm_yaw*side)
        digits=palm @ P((0,2,-1),curl)
        clear=min(zmin('Palm'+k,palm),zmin('Digits'+k,digits))
        b=V((wx*side,wy,air-clear+.025))
        if (b-a).length>22.86 and air>0:
            dd=b-a
            b.y=a.y+math.copysign(sqrt(max(1,22.86**2-dd.x**2-dd.z**2)),dd.y)
        pole=V((side,-.38,.08))
        joint=bend(a,b,10.8,12.2,pole)
        result['Upper'+k]=link(a,joint)
        result['Fore'+k]=link(joint,b)
        palm.translation=b
        result['Palm'+k]=palm
        result['Digits'+k]=palm @ P((0,2,-1),curl)
        # The rear pair skims the ground after the opposite palm.
        back=foot((ph+.46)%1)
        if weight:back=mix(back,curve(leap_feet,t-idx*1.8),weight)
        fx,fy,air,ankle=back
        a=C @ V((side*3.7,-10.7,-3.7))
        shoe=P((side*fx,fy,0),ankle,0,-side*4)
        b=V((side*fx,fy,air-zmin('Foot'+k,shoe)+.024))
        leglength=14.85
        if (b-a).length>leglength:
            b.z=max(b.z,a.z-sqrt(max(1,leglength**2-(b.x-a.x)**2-(b.y-a.y)**2)))
        knee=bend(a,b,7.5,7.5,V((side*.32,.96,-.18)))
        result['Thigh'+k]=link(a,knee)
        result['Hock'+k]=link(knee,b)
        shoe.translation=b
        result['Foot'+k]=shoe
    low=min((zmin(k,m),k) for k,m in result.items())
    metrics.append([frame,*low,yfront('Digits.R',result['Digits.R']),yfront('Bill',result['Bill'])])
    return result

last={}
for frame in range(1,282):
    pos=motion(frame)
    for name,o in rig.items():
        m=pos[name]
        if parents[name]:m=pos[parents[name]].inverted()@m
        o.location=m.translation/16
        q=m.to_quaternion()
        if name in last and last[name].dot(q)<0:q.negate()
        o.rotation_quaternion=q
        last[name]=q
        o.keyframe_insert(data_path='location',frame=frame)
        o.keyframe_insert(data_path='rotation_quaternion',frame=frame)
print('Floor minimum',min(metrics,key=lambda m:m[1]),'Reach',max(metrics,key=lambda m:m[3]),'Nose',max(metrics,key=lambda m:m[4]),flush=True)

def cam(name,pos,target,lens):
    d=bpy.data.cameras.new(name)
    d.lens=lens
    d.passepartout_alpha=1
    o=bpy.data.objects.new(name,d)
    studio.objects.link(o);o.location=pos
    o.rotation_euler=(V(target)-V(pos)).to_track_quat('-Z','Y').to_euler()
    return o
front=cam('02  •  低位正面',(.01,7.9,1.62),(0,.1,.89),58)
side=cam('03  •  步幅检查',(8.2,.01,1.78),(0,.48,.88),60)
hero=cam('01  •  前侧跟拍',(5.4,6.0,2.6),(0,.33,.78),61)
s.camera=hero
for o in studio.objects:
    if o.type=='LIGHT':
        if o.name.startswith('Edge'):
            o.data.energy=610;o.data.color=(.81,.9,1)
        elif o.name.startswith('Key'):o.data.energy=465
        else:o.data.energy=210
floor=next(o for o in studio.objects if o.name.startswith('Soft ground'))
back=next(o for o in studio.objects if o.name.startswith('Backdrop'))
for ob in (floor,back):
    nt=ob.data.materials[0].node_tree
    for n in nt.nodes:
        if n.type=='EMISSION':n.inputs[0].default_value=(.53,.49,.47,1)
    if ob==floor:
        p=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
        for e in list(p.inputs['Base Color'].links):nt.links.remove(e)
        p.inputs['Base Color'].default_value=(.56,.50,.46,1)
for w in bpy.context.window_manager.windows:
    for area in w.screen.areas:
        if area.type!='VIEW_3D':continue
        sp=area.spaces.active
        sp.camera=hero
        choose(sp.region_3d,'view_perspective','CAMERA')
        choose(sp.shading,'type','SOLID')
        choose(sp.shading,'color_type','VERTEX')
        choose(sp.shading,'light','STUDIO')
        choose(sp.shading,'background_type','VIEWPORT')
        sp.shading.studio_light='paint.sl'
        sp.shading.background_color=(.5,.46,.425)
        sp.overlay.show_overlays=False;sp.show_gizmo=False
        sp.shading.show_shadows=False;sp.shading.show_cavity=False
        sp.shading.show_specular_highlight=False
        sp.region_3d.view_camera_zoom=7
        sp.region_3d.view_camera_offset=(0,0)
s.frame_set(36)
s.render.resolution_x,s.render.resolution_y=1152,816
s.render.resolution_percentage=100
s.render.filepath='//frames/Longarm_'
s.cycles.samples=16
prefs=bpy.context.preferences.addons['cycles'].preferences
for mode in ('OPTIX','CUDA'):
    try:
        prefs.compute_device_type=mode
        prefs.refresh_devices()
        if not any(d.type==mode for d in prefs.devices):continue
        for d in prefs.devices:d.use=d.type==mode
        break
    except (TypeError,AttributeError):pass
try:
    s.cycles.denoiser='OPTIX'
    s.cycles.denoising_use_gpu=True
except TypeError:pass
bpy.context.preferences.filepaths.save_version=0
bpy.data.orphans_purge(do_recursive=True)
bpy.ops.wm.save_as_mainfile(filepath=str(folder/'Longarm-Action.blend' if 'final' in args else tmp/'action.blend'),compress=True)
if 'render' in args:
    s.render.filepath=str(tmp/'take_')
    s.cycles.samples=10
    bpy.ops.render.render(animation=True,scene=s.name)
elif 'setup' not in args:
    s.cycles.samples=7
    s.render.resolution_percentage=50
    for f in (1,5,9,13,17,21,25,30,36,40,126,143,238,245,250,256,260,267,273,-36,-250,0):
        s.camera=hero if f>0 else side if f<0 else front
        s.frame_set(abs(f) if f else 6)
        s.render.filepath=str(tmp/('study_%d.png'%f))
        bpy.ops.render.render(write_still=True,scene=s.name)
