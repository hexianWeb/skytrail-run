"""Second look development shot, using the supplied footage as the colour plate."""
import bpy, numpy as np, math, random
from pathlib import Path
from mathutils import Vector
from collections import defaultdict
from functools import lru_cache
folder=Path(__file__).resolve().parent
src=folder.parent.parent/'output'/'study'
def enum(o,p,v):
    try:setattr(o,p,v)
    except TypeError as e:print(str(e)[:200])
def load(part):
    exec(compile((folder/(part+'.py')).read_text(encoding='utf-8-sig'),part,'exec'),globals())
load('nature')
fg=bpy.data.images.load(str(src/'F27.2.png'),check_existing=True)
fg.pack()
def read(img):
    w,h=img.size
    a=np.empty(w*h*4,'f')
    img.pixels.foreach_get(a)
    return a.reshape(h,w,4)[::-1,:,:3].copy()
ref=read(fg)
def tile_matrix(hexes):
    a=np.zeros((16,16,4),'f')
    for i,row in enumerate(hexes):
        for j,c in enumerate(row):
            if c:
                a[i,j,:3]=[(int(c[k:k+2],16)/255)**2.2 for k in (1,3,5)]
                a[i,j,3]=1
    return a
colors={k:tile_matrix(a) for k,a in make_nature().items()}
def plate(name):
    a=np.ones((16,16,4),dtype='f')
    colors[name]=a
    return a
def sample(x,y,rad=2):
    x,y=min(718,int(x+.5)),int(y+.5)
    return np.median(ref[y-rad:y+rad+1,x-rad:x+rad+1],axis=(0,1))
def floor_sample(x,y):
    # Inverse projection of the masonry and planks from the clean frame.
    p,a=.253,.094
    fx,fy=x+.205,y+3.09
    right=fx*math.cos(a)+fy*math.sin(a)
    forward=fy*math.cos(a)-fx*math.sin(a)
    d=forward*math.cos(p)+1.631*math.sin(p)
    return sample(360+282*right/d,695.5+282*(1.631*math.cos(p)-forward*math.sin(p))/d,1)
prng=random.Random(481)
for mat in ('brick','moss','darkbrick','carved','gold','birch','oak','fence'):
    a=plate(mat)
    for row in range(16):
        for col in range(16):
            u=(col+.5)/16
            v=(row+.5)/16
            noise=prng.uniform(.967,1.026)
            if mat in ('brick','moss','darkbrick','carved'):
                c=floor_sample(u-.5+(mat=='moss'),-1-v)
                base=np.array([.792,.747,.694])
                green=(mat=='moss' and c[1]>c[2]*1.22)
                if not green:c=np.maximum(base*.82,np.minimum(base*1.14,c))
                if green:c*=np.array([.92,1.0,.73])
                if mat=='carved':
                    r=max(abs(7.5-row),abs(7.5-col))
                    c=base*[.71,.76,.96,.89,.87,.68,.82,1.04][int(r)]
                else:
                    dy=(row+(8 if col>=8 else 0))%16
                    if dy==0:c*=.64
                    if dy==15:c*=1.14
                    if col%8==0:c*=.78
                    if col%8==1:c*=1.055
                if mat=='darkbrick':c*=np.array([.54,.61,.72])
                c*=.91
            elif mat=='gold':
                c=np.array([1,.63,.034])*(.74 if col in (0,15) or row in (0,15) else 1)
            else:
                c=floor_sample(u-.5-(1 if mat in ('oak','fence') else 0),1-v)
                base=np.array([.992,.845,.358]) if mat=='birch' else np.array([.81,.446,.116])
                c=np.minimum(base*1.1,np.maximum(base*.8,c))
                c*=prng.uniform(.95,1.04)
                if col%4==0:c*=.65
                if col%4==1:c*=1.06
                if (row+8*(col//4%2))%16==0:c*=.73
                if mat=='fence':c=np.array([.75,.49,.189])*prng.uniform(.78,1.1)*(.64 if col%5==0 else 1.)
            a[row,col,:3]=np.minimum(1,c*noise)
colors['fence']=np.rot90(colors['fence']).copy()
def swatch(plate, corners, key, amount, contrast=1.):
    # The source rectangles are small and sunlit. Retain detail but remove the baked-in exposure.
    tl,tr,bl,br=np.array(corners,dtype='f')
    v,u=np.mgrid[0:16,0:16]/16+.03125
    points=((tl*(1-u[...,None])+tr*u[...,None])*(1-v[...,None])+
            (bl*(1-u[...,None])+br*u[...,None])*v[...,None])
    x,y=np.round(points).astype(int).transpose((2,0,1))
    a=plate[y,x,:3]
    old=colors[key][:,:,:3]
    med=np.max(a.mean((0,1)))
    a=a/med*np.max(old.mean((0,1)))
    a=np.maximum(.001,(a-a.mean((0,1)))*contrast+a.mean((0,1)))
    colors[key][:,:,:3]=np.minimum(1,old*(1-amount)+a*amount)
cliff=read(bpy.data.images.load(str(src/'F43.7.png'),check_existing=True))
trees=read(bpy.data.images.load(str(src/'F26.16.png'),check_existing=True))
swatch(cliff,[(166,432),(201,432),(171,474),(207,474)],'grass_side',.78,1.18)
swatch(cliff,[(197,519),(231,519),(202,545),(235,545)],'dirt',.64,1.1)
swatch(cliff,[(249,383),(274,384),(253,410),(278,411)],'rock',.76)
swatch(trees,[(492,715),(512,716),(490,731),(511,732)],'leaves',.82,1.14)
swatch(trees,[(448,833),(468,832),(449,850),(469,852)],'spruce',.68,1.25)
colors['leaves'][:,:,:3]*=[1.02,1.21,.79]
colors['grass_top'][:,:,:3]*=[1.26,1.15,1.05]
colors['grass_side'][:,:,:3]*=[1.13,1.14,1.04]
colors['wall']=colors['brick'].copy()
colors['wall'][:,:,:3]*=[.59,.63,.68]
for k,v in colors.items():assert np.isfinite(v).all(),k
scene=bpy.data.scenes.new('松谷栈桥  /  27.2 s')
scene['ref_study']=True
scene.render.resolution_x=1080
scene.render.resolution_y=1080
scene.render.resolution_percentage=100
enum(scene.render,'engine','CYCLES')
enum(scene.cycles,'device','GPU')
scene.cycles.samples=14
scene.cycles.preview_samples=6
scene.cycles.use_preview_denoising=True
scene.cycles.use_denoising=True
scene.cycles.max_bounces=2
scene.cycles.diffuse_bounces=1
scene.cycles.transparent_max_bounces=6
enum(scene.view_settings,'view_transform','Standard')
def link_obj(name,dt,col):
    ob=bpy.data.objects.new(name,dt)
    col.objects.link(ob)
    return ob
def group(title):
    c=bpy.data.collections.new(title)
    scene.collection.children.link(c)
    return c
decks=group('A • 灰砖与桦木')
terrain=group('B • 山脊、林木与草坡')
lights=group('C • 取景')
def camera(name,loc,f,ang=None,to=None):
    ca=bpy.data.cameras.new(name)
    ca.lens=f
    ca.sensor_width=36
    ca.clip_end=550
    ca.passepartout_alpha=1
    o=link_obj(name,ca,lights)
    o.location=loc
    o.rotation_euler=ang if ang else (Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
    return o
cam=camera('A  /  27.2 s',(-.205,-3.09,1.631),14.1,(math.pi/2-.253,0,.094))
scene.camera=cam
camera('B  /  草坡与树叶',(-3,1,3.74),29,to=(-13.8,16,-1.7))
camera('C  /  石桥与侧墙',(2.69,-4.3,2.82),24,to=(-1.55,.12,.19))
def nd(nt,typ,x,y):
    n=nt.nodes.new('ShaderNode'+typ)
    n.location=(x,y)
    return n
world=bpy.data.worlds.new('Blue skylight')
scene.world=world
world.use_nodes=True
bg=next(n for n in world.node_tree.nodes if n.type=='BACKGROUND')
bg.inputs[0].default_value=(.39,.423,.515,1)
bg.inputs[1].default_value=.96
light=bpy.data.lights.new('Noon',next(i.identifier for i in bpy.types.Light.bl_rna.properties['type'].enum_items if i.identifier=='SUN'))
sun=link_obj('暖阳',light,lights)
sun.location=(4,-3,12)
sun.rotation_euler=(-sun.location).to_track_quat('-Z','Y').to_euler()
light.energy=2.35
light.angle=.044
light.color=(1,.93,.807)
@lru_cache(None)
def new_material(key):
    image=bpy.data.images.new('Trail tile • '+key,16,16,alpha=True,float_buffer=True)
    image.pixels.foreach_set(colors[key][::-1].copy().flatten())
    image.update()
    image.pack()
    m=bpy.data.materials.new('Atlas / '+key)
    m.use_nodes=True
    nt=m.node_tree
    nt.nodes.clear()
    l=nt.links.new
    tex=nd(nt,'TexImage',-670,30)
    tex.image=image
    enum(tex,'interpolation','Closest')
    bs=nd(nt,'BsdfDiffuse',-230,160)
    l(tex.outputs[0],bs.inputs[0])
    dist=nd(nt,'CameraData',-630,480)
    rng=nd(nt,'MapRange',-415,550)
    rng.inputs[1].default_value=12
    rng.inputs[2].default_value=140
    rng.inputs[4].default_value=.205
    l(dist.outputs['View Distance'],rng.inputs[0])
    air=nd(nt,'Emission',-230,330)
    air.inputs[0].default_value=(.63,.748,.95,1)
    mx=nd(nt,'MixShader',60,260)
    l(rng.outputs[0],mx.inputs[0])
    l(bs.outputs[0],mx.inputs[1])
    l(air.outputs[0],mx.inputs[2])
    if key in ('leaves','spruce'):
        cut=nd(nt,'MixShader',335,186)
        fall=nd(nt,'BsdfTransparent',80,32)
        l(tex.outputs[1],cut.inputs[0])
        l(fall.outputs[0],cut.inputs[1])
        l(mx.outputs[0],cut.inputs[2])
        mx=cut
    out=nd(nt,'OutputMaterial',570,250)
    l(mx.outputs[0],out.inputs[0])
    return m
jobs=defaultdict(list)
def block(group,center,size,material):
    jobs[group].append((center,size,material))
load('deck')
load('terrain')
corn=np.array([[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]],dtype='f')*.5
faces=np.array([[3,2,1,0],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]],dtype='i')
def mesh(name,pts,fs,uvs):
    me=bpy.data.meshes.new(name)
    me.vertices.add(pts.size//3)
    me.vertices.foreach_set('co',pts.astype('f').flatten())
    me.loops.add(fs.size)
    me.loops.foreach_set('vertex_index',fs.astype('i').flatten())
    me.polygons.add(fs.size//4)
    me.polygons.foreach_set('loop_start',np.arange(0,fs.size,4,dtype='i'))
    me.update(calc_edges=True)
    me.polygons.foreach_set('use_smooth',np.zeros(fs.size//4,dtype=bool))
    layer=me.uv_layers.new(name='Block UV')
    layer.uv.foreach_set('vector',uvs.astype('f').flatten())
    return me
def bake(name,group):
    n=len(group)
    pos,size,materials=zip(*group)
    dims=np.array(size,dtype='f')[:,None,:]
    local=dims*corn
    pts=local+np.array(pos,dtype='f')[:,None,:]
    fs=np.arange(n,dtype='i')[:,None,None]*8+faces
    a=local[:,faces,:]+dims[:,None]*.5
    uv=a[:,:,:,:2].copy()
    uv[:,2:,:,1]=a[:,2:,:,2]
    uv[:,3::2,:,0]=a[:,3::2,:,1]
    # Side courses run horizontally, opposing sides use matching height.
    rotate=np.array([m in ('brick','moss','darkbrick','birch','oak') for m in materials])
    uv[rotate,2:]=uv[rotate,2:,:][:,:,:,[1,0]]
    me=mesh(name,pts,fs,uv)
    slots={}
    inds=[]
    for mat in materials:
        if mat=='grass': ms=['dirt','grass_top']+['grass_side']*4
        elif mat=='log':ms=['log_top','log_top']+['log']*4
        elif mat=='brick' and name.startswith('Deck'):ms=['brick','brick']+['wall']*4
        else:ms=[mat]*6
        for m in ms:
            if m not in slots:
                slots[m]=len(slots)
                me.materials.append(new_material(m))
            inds.append(slots[m])
    me.polygons.foreach_set('material_index',np.array(inds,dtype='i'))
    me.update()
    link_obj(name,me,terrain if name.startswith('Terrain') else decks)
for k,g in jobs.items():bake(k,g)
print(len(jobs),sum(map(len,jobs.values())),'blocks')
# The supplied film's sky sits on a distant camera-facing surface.
def cloud_plate():
    w=250
    grid=np.linspace(0,1,181)
    U,V=np.meshgrid(grid,grid)
    positions=np.dstack(((U-.5)*w*36/cam.data.lens,(V-.5)*w*36/cam.data.lens,np.full_like(U,-w)))
    idx=np.arange(U.size,dtype='i').reshape(U.shape)[:-1,:-1]
    fs=idx[:,:,None]+np.array([0,1,182,181],dtype='i')
    x=720*U
    low=np.interp(x,[0,35,80,147,172,211,264,319,360,414,440,495,524,552,631,720],
                    [484,489,501,567,579,532,561,591,569,593,575,541,571,583,595,556])
    y=338+718*(1-V)
    y=np.minimum(low,y)
    uvs=np.dstack((U,1-y/1280)).reshape(-1,2)[fs]
    me=mesh('Horizon',positions,fs,uvs)
    sky=link_obj('云层 • 用户素材 27.2 s',me,lights)
    sky.parent=cam
    sky.visible_shadow=False
    sky.visible_diffuse=False
    sky.visible_glossy=False
    mat=bpy.data.materials.new('Day • Cloud')
    mat.use_nodes=True
    nt=mat.node_tree
    nt.nodes.clear()
    im=nd(nt,'TexImage',-660,200)
    im.image=fg
    enum(im,'extension','EXTEND')
    emi=nd(nt,'Emission',-25,180)
    out=nd(nt,'OutputMaterial',220,150)
    coord=nd(nt,'TexCoord',-880,-260)
    xyz=nd(nt,'SeparateXYZ',-640,-280)
    fade=nd(nt,'MapRange',-420,-195)
    fade.inputs[1].default_value=.594
    fade.inputs[2].default_value=.739
    clouds=nd(nt,'MixRGB',-212,124)
    clouds.inputs[1].default_value=(.87,.916,1,1)
    nt.links.new(coord.outputs['Generated'],xyz.inputs[0])
    nt.links.new(xyz.outputs['Y'],fade.inputs[0])
    nt.links.new(fade.outputs[0],clouds.inputs[0])
    nt.links.new(im.outputs[0],clouds.inputs[2])
    nt.links.new(clouds.outputs[0],emi.inputs[0])
    nt.links.new(emi.outputs[0],out.inputs[0])
    me.materials.append(mat)
cloud_plate()
bpy.context.window.scene=scene
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        sp=area.spaces.active
        sp.overlay.show_overlays=False
        sp.show_gizmo=False
        sp.camera=cam
        rv=sp.region_3d
        enum(rv,'view_perspective','CAMERA')
        rv.view_camera_zoom=1
        rv.view_camera_offset=(0,0)
        sp.clip_end=560
        enum(sp.shading,'type','RENDERED')
        area.tag_redraw()
bpy.context.view_layer.update()
print(scene.name,len(scene.objects))
load('polish')
