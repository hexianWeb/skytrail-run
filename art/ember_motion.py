"""Local, character-only loop. +Y is forward, distances in skin pixels before export."""
from pathlib import Path
from math import pi, cos, sin, radians
from collections import defaultdict
import bpy
import numpy as np
from mathutils import Vector, Matrix, Euler

home = Path(__file__).resolve().parent
out = home.parent / 'output'
scratch = out / 'preview' / 'motion'
scratch.mkdir(exist_ok=True, parents=True)
N = 238
def opt(x, k, value):
    ids = [i.identifier for i in x.bl_rna.properties[k].enum_items]
    if value in ids or not ids:
        try: setattr(x,k,value)
        except TypeError as ex: print(ex)
    else: raise ValueError((k,value,ids))

def rgb(c):
    return tuple(((int(c[i:i+2],16)/255+.055)/1.055)**2.4 for i in (1,3,5))

def make(name,d,group):
    o = bpy.data.objects.new(name,d)
    group.objects.link(o)
    return o

sc = bpy.data.scenes.new('赤巾  •  角色动作')
sc['ember_motion']=True
sc.frame_start,sc.frame_end=1,N
sc.render.fps=60
sc.render.resolution_x,sc.render.resolution_y=960,864
sc.render.resolution_percentage=100
try: sc.render.engine='CYCLES'
except TypeError as e: print(e)
opt(sc.cycles,'device','GPU')
sc.cycles.samples=8
sc.cycles.max_bounces=2
sc.cycles.diffuse_bounces=1
sc.cycles.use_denoising=True
sc.render.use_persistent_data=True
try:sc.view_settings.view_transform='Khronos PBR Neutral'
except TypeError:pass
opt(sc.render.image_settings,'file_format','PNG')
sc.render.image_settings.compression=12
sc.render.filepath='//frames/Ember_'
def group(name):
    c=bpy.data.collections.new(name)
    sc.collection.children.link(c)
    return c
hero=group('01  •  赤巾  /  Ember')
studio=group('02  •  摄影棚  /  Studio')
def addnode(t,kind,x,y):
    p=t.nodes.new('ShaderNode'+kind)
    p.location=x,y
    return p
def paint(name):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    t=m.node_tree
    t.nodes.clear()
    p=addnode(t,'BsdfPrincipled',0,0)
    p.inputs['Roughness'].default_value=.77
    p.inputs['Specular IOR Level'].default_value=.19
    attr=addnode(t,'VertexColor',-260,0)
    attr.layer_name='Paint'
    t.links.new(attr.outputs[0],p.inputs['Base Color'])
    t.links.new(p.outputs[0],addnode(t,'OutputMaterial',290,0).inputs[0])
    return m
mat=paint('Ember  /  dyed canvas')
# Reuse the courier geometry without its original static joint transforms.
blocks=defaultdict(list)
def local_cube(group,center,size,color,matrix=None,glow=0):
    name=group.split(' • ')[-1]
    if name=='Scarf tail':
        idx=min(6,max(0,round(-center[1]/1.26)))
        name='Ribbon.%d'%idx
        center=(center[0],center[1]+idx*1.26,center[2])
    blocks[name].append((center,size,rgb(color)))
src=home/'runner.py'
exec(compile(src.read_text(encoding='utf-8-sig'),str(src),'exec'),{'cube':local_cube})
corners=np.asarray([[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]])*.5
quads=np.asarray([[3,2,1,0],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]])
def mesh_obj(name,parts,collection,material):
    cen,dims,colors=map(np.asarray,zip(*parts))
    pts=(cen[:,None,:]+dims[:,None,:]*corners).reshape(-1,3)
    faces=(quads+8*np.arange(len(parts))[:,None,None]).reshape(-1,4)
    m=bpy.data.meshes.new('• '+name)
    m.from_pydata((pts/16).tolist(),[],faces.tolist())
    m.materials.append(material)
    m.update()
    att=m.color_attributes.new(name='Paint',type=next(e.identifier for e in bpy.types.Attribute.bl_rna.properties['data_type'].enum_items if e.identifier=='BYTE_COLOR'),domain=next(e.identifier for e in bpy.types.Attribute.bl_rna.properties['domain'].enum_items if e.identifier=='POINT'))
    color=np.ones((len(parts),4),dtype=np.float32)
    color[:,:3]=colors
    att.data.foreach_set('color',np.repeat(color,8,axis=0).ravel())
    return make(name,m,collection),pts
root=make('Ember  /  Hips',None,hero)
root.empty_display_size=.18
objects={};points={}
parents={'Hair':'Face','Goggles':'Face','Face':'Coat','Compass pack':'Coat','Scarf':'Coat'}
for side in ('R','L'):
    for child,parent in [('Shin','Thigh'),('Boot','Shin'),('Glove','Sleeve')]:
        parents[child+'.'+side]=parent+'.'+side
    parents['Sleeve.'+side]='Coat'
for i in range(7):parents['Ribbon.%d'%i]='Scarf'
for name,parts in blocks.items():
    objects[name],points[name]=mesh_obj(name,parts,hero,mat)
for name,obj in objects.items():
    obj.parent=objects.get(parents.get(name),root)
    opt(obj,'rotation_mode','QUATERNION')

def P(xyz=(0,0,0),pitch=0,bank=0,yaw=0):
    return Matrix.Translation(xyz) @ Euler(tuple(map(radians,(pitch,bank,yaw)))).to_matrix().to_4x4()
def bottom(name,mat):
    return float((points[name]@np.asarray(mat[2][:3])).min()+mat[2][3])
def curve(keys,t):
    # Shape-preserving Hermite interpolation keeps the held pose and planted feet stable.
    x=keys[:,0]
    v=keys[:,1:]
    d=np.diff(v,axis=0)/np.diff(x)[:,None]
    tang=np.zeros_like(v)
    s=d[1:]+d[:-1]
    tang[1:-1]=np.where(d[1:]*d[:-1]>0,2*d[1:]*d[:-1]/np.where(s==0,1,s),0)
    i=max(0,min(len(x)-2,int(np.searchsorted(x,t)-1)))
    span=x[i+1]-x[i]
    a=max(0,min(1,(t-x[i])/span))
    return (1-a)**2*((1+2*a)*v[i]+span*a*tang[i])+a*a*((3-2*a)*v[i+1]-span*(1-a)*tang[i+1])
def smooth(t):
    t=min(1,max(0,t))
    return t*t*(3-2*t)
def band(t,a,b,c,d):
    return smooth((t-a)/(b-a))*smooth((d-t)/(d-c))

# Angle channels, in degrees. For each leg, thigh, shin and boot are world pitches.
# Arms are independently timed to lag foot contact.
gait0=np.array([
 [0,   33, 11,  3, -52, -2,12],
 [.105,24,-21, 0,  -53, -6,13],
 [.17, 19,-37, 0,  -40, 12,12],
 [.28, -8,-40,-14, -10, 53, 8],
 [.36,-24,-52,-40,  14, 85,10],
 [.49,-32,-94,-74,  44,122,13],
 [.58,-16,-119,-91, 49,129,14],
 [.69, 22,-88,-55,  30,108,10],
 [.79, 53,-36,-18,   0, 69, 8],
 [.89, 54,  6,  3, -29, 30,10],
 [.96, 42, 16,  7, -45,  6,11]],float)
gait=np.concatenate([gait0+np.array([k,0,0,0,0,0,0]) for k in (-1,0,1)])
def running(t):
    ph=(t/28)%1
    q=2*pi*ph
    r,l=curve(gait,ph),curve(gait,(ph+.5)%1)
    z=11.64-1.05*cos(2*q-1.62)
    return np.array([z,-14-2.5*cos(2*q-1.8),-10*cos(q-.26), -4-1.5*sin(2*q-.6),
       *r[:3],*l[:3],*r[3:],*l[3:]],float)

# Height | torso pitch, twist, head | right and left legs | right and left arms.
slide=np.array([[44,*running(44)],
 [48,9.8,-24, 2,-10, 65,-28,-24,  31,-61,-20,  28,105,18, -54,-13,20],
 [51,6.9, -3,-8, -5, 89, 37, 23,  73,-44,-12, -10, 56,28, -15, 48,29],
 [54,3.9, 38,-7,  4, 94, 70, 51, 114,-21, -6, -56,-19,34,  32, 90,24],
 [57,2.9, 59,-4, 10, 93, 81, 69, 129,-12,-13, -68,-36,33,  72,117,13],
 [61,2.8, 61,-2, 12, 90, 85, 76, 133,-10,-17, -65,-26,31,  69,110,14],
 [70,2.8, 58,-3,  9, 90, 84, 75, 132,-13,-15, -63,-24,31,  65,104,16],
 [75,2.9, 55,-4,  7, 92, 82, 69, 130,-16,-14, -62,-22,30,  59,101,19],
 [79,3.4, 37,-7, -3, 97, 73, 48, 123,-23,-12, -53,-25,24,  30, 77,28],
 [82,5.5,  2,-7,-14, 92, 45, 18,  96,-48,-31, -60,-31,21,  22, 91,25],
 [85,8.4,-27,-6,-15, 63, -2, -4,  43,-75,-54, -61,-15,17,  31,103,19],
 [88,10.4,-30,-5,-10, 31,-32, -3,  10,-91,-65, -38, 13,14,  33,111,13],
 [92,*running(92)]],float)
jump=np.array([[139,*running(139)],
 [143,9.5,-26,-6,-10, 37,-58,-12, -12,-121,-85, -53,-15,18, 13, 79,14],
 [146,10.4,-22,1, 1,  8,-51,-27,  43,-70,-35,   5, 70,22,-27, 16,25],
 [149,12.4,-9, 9, 6, -16,-28,-43, 79,-11,  4,  56,133,20,-58,-17,25],
 [155,0, -12,12, 0, -32,-75,-62, 97, 24, 17,  86,151,19,-64,-26,26],
 [164,0, -19, 9,-8,  -1,-92,-60, 104,42, 24,  71,135,23,-53, -2,40],
 [172,0, -13, 0,-10, 46,-54,-32, 59, 12, 12,  32, 79,43,-21, 35,48],
 [179,0, -6, -9, -7, 48,  6,  3, -8,-58,-42, -27, 16,47, 17, 76,40],
 [182,11.4,-13,-11,-9, 31,  8,  3,-23,-78,-62, -42,  7,34, 25, 88,33],
 [186,8.8,-32,-6,-17, 41,-63,-15,-12,-97,-75, -56,-11,24,  9, 60,25],
 [189,10,-26, 2,-11, 14,-55,-28, 23,-86,-41, -19, 42,15,  6, 71,17],
 [193,12,-14, 8,-4, -23,-57,-43, 50, -8, -5,  29,105,12,-28, 26,14],
 [196,*running(182)]],float)
# After a one-foot landing the support side has changed.
def state(t):
    if 44<=t<=92:return curve(slide,t)
    if 139<=t<=196:return curve(jump,t)
    return running(t if t<196 else t-14)

def pose(t):
    vals=state(t)
    h,pitch,yaw,look=vals[:4]
    q=2*pi*(t-14*smooth((t-151)/29))/28
    low=band(t,49,57,75,84)
    air=band(t,146,155,175,186)
    body={}
    # Limb transforms share exact joint origins. Ground contact is evaluated at boot treads.
    for k,(s,side) in enumerate(((1,'R'),(-1,'L'))):
        hip,knee,foot=vals[4+3*k:7+3*k]
        thigh=body['Thigh.'+side]=P((s*2,0,0),hip,-s*1.4,-s*(2+4*low))
        sh=body['Shin.'+side]=thigh @ P((0,0,-5.95),knee-hip)
        body['Boot.'+side]=sh @ P((0,0,-4.1),foot-knee)
    roll=2.5*sin(q-.6)*(1-low)*(1-air)
    coat=body['Coat']=P((0,0,-.1),pitch,roll,yaw)
    body['Compass pack']=coat @ P((0,-.07,.22*sin(2*q-1)*(1-low)+.32*air))
    body['Scarf']=coat
    neck=coat @ Vector((0,.22,12.29))
    head=body['Face']=P(neck,look,-roll*.32,1.8*sin(q)-4*low)
    body['Goggles']=body['Hair']=head
    base_h=max(h,max(-bottom(n,m) for n,m in body.items()))
    for k,(s,side) in enumerate(((1,'R'),(-1,'L'))):
        swing,elbow,spread=vals[10+3*k:13+3*k]
        pivot=coat @ Vector((s*5.84,0,10.16))
        def arm(delta):
            upper=body['Sleeve.'+side]=P(pivot,swing+delta,0,yaw*.58) @ P(bank=-s*spread)
            wrist=upper @ Vector((0,0,-4.49))
            body['Glove.'+side]=P(wrist,elbow+delta*.64,0,yaw*.45) @ P(bank=-s*spread*.55)
            return base_h+bottom('Glove.'+side,body['Glove.'+side])
        arm(0)
        contact=band(t,53,57,76,81)
        if s==1 and contact:
            a,b=-8,30
            for _ in range(14):
                m=(a+b)*.5
                if arm(m)>0:a=m
                else:b=m
            arm(a*contact)
    # Each scarf link follows the delayed lift of the previous link.
    end=coat @ Vector((-2.8,-3.16,11.94))
    for k in range(7):
        flap=sin(2*q-.49*k)+.6*sin(q-.8*k)
        ribbon=P(end,-7+flap*6-11*band(t,45,53,56,63)+12*band(t,77,83,88,94)+7*air,
                 -7+4*sin(q-.4*k),6+6*sin(q-.4*k))
        body['Ribbon.%d'%k]=ribbon @ P((0,-.63,0))
        end=ribbon @ Vector((0,-1.26,0))
    support=max(-bottom(n,m) for n,m in body.items())
    if 149<=t<=182:
        u=(t-149)/33
        h=12.4-u+4*u*(1-u)*12.5
    h=max(h,support)+.018
    return body,h

prev={}
heights=[]
for t in range(N+1):
    # The last 14 frames need an extra half stride for a seamless loop.
    body,h=pose(t)
    root.location=(0,0,h/16)
    root.keyframe_insert(data_path='location',frame=t+1)
    heights.append(h)
    for name,o in objects.items():
        if name in ('Hair','Goggles','Scarf'):continue
        M=body[name]
        if name in parents:M=body[parents[name]].inverted() @ M
        o.location=M.translation/16
        rot=M.to_quaternion()
        if name in prev and rot.dot(prev[name])<0:rot.negate()
        prev[name]=rot
        o.rotation_quaternion=rot
        o.keyframe_insert(data_path='location',frame=t+1)
        o.keyframe_insert(data_path='rotation_quaternion',frame=t+1)
print('Hip height range',min(heights),max(heights))
for label,t in [('冲刺',0),('入铲',44),('贴地',57),('收腿',75),('再起跑',92),('蓄力',139),('离地',149),('腾空',165),('落地',182),('缓冲',186),('冲刺 ',196)]:
    sc.timeline_markers.new(label,frame=t+1)
def camera(label,x,y,z,target,fl):
    c=bpy.data.cameras.new(label)
    c.lens=fl
    c.passepartout_alpha=1
    ob=make(label,c,studio)
    ob.location=(x,y,z)
    ob.rotation_euler=(Vector(target)-ob.location).to_track_quat('-Z','Y').to_euler()
    return ob
cam=camera('A  •  动作侧视',6.85,2.67,2.10,(0,.01,1.37),73)
rear=camera('B  •  角色背面',3.65,-6.3,2.17,(0,0,1.4),73)
sc.camera=cam
floor,_=mesh_obj('Soft ground',[((0,0,-.5),(2000,2000,1),rgb('#A6BDD5'))],studio,mat)
# Round sweep keeps the ground shadow, without a horizon line through the character.
rim=bpy.data.meshes.new('Infinity background')
rim.from_pydata([(9*cos(i*pi/64),9*sin(i*pi/64),z) for z in (-.05,12) for i in range(128)],[],
    [(i,128+i,128+((i+1)%128),(i+1)%128) for i in range(128)])
rim.update()
backdrop=make('Backdrop',rim,studio)
paper=bpy.data.materials.new('Studio blue')
paper.use_nodes=True
nt=paper.node_tree
nt.nodes.clear()
em=addnode(nt,'Emission',0,0)
em.inputs[0].default_value=(*rgb('#8198AE'),1)
nt.links.new(em.outputs[0],addnode(nt,'OutputMaterial',240,0).inputs[0])
rim.materials.append(paper)
backdrop.visible_diffuse=False
backdrop.visible_glossy=False
backdrop.visible_shadow=False
att=rim.color_attributes.new(name='Paint',type=next(e.identifier for e in bpy.types.Attribute.bl_rna.properties['data_type'].enum_items if e.identifier=='BYTE_COLOR'),domain=next(e.identifier for e in bpy.types.Attribute.bl_rna.properties['domain'].enum_items if e.identifier=='POINT'))
for item in att.data:item.color=(*rgb('#A6BDD5'),1)
ground=paint('Ground fade')
floor.data.materials[0]=ground
gt=ground.node_tree
gp=next(n for n in gt.nodes if n.type=='BSDF_PRINCIPLED')
gs=next(n for n in gt.nodes if n.type=='OUTPUT_MATERIAL')
gc=addnode(gt,'CameraData',-560,430)
fade=addnode(gt,'MapRange',-290,420)
fade.inputs[1].default_value=8.2
fade.inputs[2].default_value=14.
gt.links.new(gc.outputs['View Distance'],fade.inputs[0])
gm=addnode(gt,'MixShader',350,110)
ge=addnode(gt,'Emission',20,380)
ge.inputs[0].default_value=(*rgb('#8198AE'),1)
gt.links.new(fade.outputs[0],gm.inputs[0])
gt.links.new(gp.outputs[0],gm.inputs[1])
gt.links.new(ge.outputs[0],gm.inputs[2])
gs.location=(600,110)
gt.links.new(gm.outputs[0],gs.inputs[0])
world=sc.world=bpy.data.worlds.new('Nordic studio')
world.use_nodes=True
sky=next(n for n in world.node_tree.nodes if n.type=='BACKGROUND')
sky.inputs[0].default_value=(*rgb('#D7E6FF'),1)
sky.inputs[1].default_value=.49
def light(label,pos,power,size,col):
    d=bpy.data.lights.new(label,next(i.identifier for i in bpy.types.Light.bl_rna.properties['type'].enum_items if i.identifier=='AREA'))
    d.energy=power
    d.size=size
    d.color=rgb(col)
    ob=make(label,d,studio)
    ob.location=pos
    ob.rotation_euler=(Vector((0,0,1))-ob.location).to_track_quat('-Z','Y').to_euler()
light('Key',(2.6,3.4,5.1),345,3.8,'#FFF0DD')
light('Fill',(2.6,-3.8,3.2),115,3.2,'#BDE8FF')
light('Edge',(-3,-1.6,4.1),460,2.5,'#FFF0CD')
for w in bpy.context.window_manager.windows:
    w.scene=sc
    for a in w.screen.areas:
        if a.type!='VIEW_3D':continue
        sp=a.spaces.active
        sp.overlay.show_overlays=False
        sp.show_gizmo=False
        sp.camera=cam
        opt(sp.region_3d,'view_perspective','CAMERA')
        sp.region_3d.view_camera_zoom=11
        sp.region_3d.view_camera_offset=(0,0)
        opt(sp.shading,'type','SOLID')
        opt(sp.shading,'color_type','VERTEX')
        opt(sp.shading,'light','STUDIO')
        sp.shading.studio_light='outdoor.sl'
        sp.shading.show_cavity=True
        sp.shading.show_shadows=True
        opt(sp.shading,'background_type','VIEWPORT')
        sp.shading.background_color=rgb('#B5CADA')
        a.tag_redraw()
sc.frame_set(62)
if bpy.app.background:
    for other in list(bpy.data.scenes):
        if other!=sc:bpy.data.scenes.remove(other)
    bpy.data.orphans_purge(do_recursive=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(scratch/'test.blend'),compress=True)
