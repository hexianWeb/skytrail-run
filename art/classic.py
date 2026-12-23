"""Rebuild the courier as a 64x64 Classic skin. Run on a background copy of Ember-Motion."""
from pathlib import Path
import bpy,sys
import numpy as np
from mathutils import Vector, Matrix, Quaternion
from math import radians

assert bpy.app.background
s=bpy.context.scene
assert s.get('ember_motion')
basedir=Path(__file__).resolve().parent
out=basedir.parent/'output'
temp=out/'preview'/'classic'
temp.mkdir(exist_ok=True,parents=True)
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
def option(obj,name,val):
    ids=[x.identifier for x in obj.bl_rna.properties[name].enum_items]
    if ids and val not in ids:raise KeyError((name,val,ids))
    setattr(obj,name,val)
def node(tree,kind,x,y):
    n=tree.nodes.new('ShaderNode'+kind)
    n.location=x,y
    return n
def obj(name,d,col):
    o=bpy.data.objects.new(name,d)
    col.objects.link(o)
    return o
def translation(vec):
    return Matrix.Translation(Vector(vec)/16)

# Sample the authored take in local space before replacing the former model.
old=s.objects['Ember  /  Hips']
oldcol=old.users_collection[0]
source={n:s.objects[n] for n in ('Coat','Face','Thigh.R','Thigh.L','Shin.R','Shin.L',
                                 'Glove.R','Glove.L','Sleeve.R','Sleeve.L')}
base_pts={}
for o in oldcol.objects:
    if o.type=='MESH':
        base_pts[o]=np.asarray([(*v.co,1) for v in o.data.vertices])
frames=[]
for f in range(1,s.frame_end+2):
    s.frame_set(f)
    lift=min(float((pts@np.array(o.matrix_world[2])).min()) for o,pts in base_pts.items())
    frames.append(({k:o.rotation_quaternion.copy() for k,o in source.items()},max(0,lift)))
for o in list(oldcol.objects):bpy.data.objects.remove(o,do_unlink=True)
oldcol.name='01  •  Classic  /  经典宽臂'
studio=s.camera.users_collection[0]
s.name='经典宽臂  •  角色动作'
del s['ember_motion']
s['classic_motion']=True
im=bpy.data.images.load(str(basedir/'skins'/'Courier-Classic.png'),check_existing=False)
assert tuple(im.size)==(64,64)
im.name='玩家皮肤  •  64 × 64'
im.pack()
pixels=np.array(im.pixels[:]).reshape((64,64,4))[::-1]
assert set(np.unique(pixels[:,:,3]))<={0,1}
mat=bpy.data.materials.new('Classic  /  原像素')
mat.use_nodes=True
nt=mat.node_tree
nt.nodes.clear()
tex=node(nt,'TexImage',-400,0)
tex.image=im
option(tex,'interpolation','Closest')
bs=node(nt,'BsdfPrincipled',-20,0)
bs.inputs['Specular IOR Level'].default_value=.06
bs.inputs['Roughness'].default_value=.91
nt.links.new(tex.outputs['Color'],bs.inputs['Base Color'])
nt.links.new(bs.outputs[0],node(nt,'OutputMaterial',280,0).inputs[0])
nt.nodes.active=tex
for n in nt.nodes:n.select=n==tex
root=obj('Classic  /  Hips',None,oldcol)
root.empty_display_size=.14
rig={};bounds={}

def addpart(name,parent,pos,w,d,h,z_top,uv,over,cut=0,total=None,hat=False):
    """Atlas coordinates are measured from the upper left. The character faces +Y."""
    vertices=[];faces=[];mapping=[];edges={}
    if total is None:total=h
    # Allocate only opaque texels in the overlay. This preserves holes in Workbench as well.
    def face(tl,bl,br,tr,x,y,sx,sy,outer):
        O=Vector(tl)
        U=(Vector(tr)-O)/sx
        V=(Vector(bl)-O)/sy
        def quad(a,b,c,e):
            i=len(vertices)
            for uu,vv in [(a,b),(a,e),(c,e),(c,b)]:
                vertices.append(tuple((O+uu*U+vv*V)/16))
                mapping.append(((x+uu)/64,1-(y+vv)/64))
            faces.append((i,i+1,i+2,i+3))
            if outer:
                for j,k in ((i,i+1),(i+1,i+2),(i+2,i+3),(i+3,i)):
                    p1,p2=vertices[j],vertices[k]
                    edge=tuple(sorted(tuple(round(coord,6) for coord in point) for point in (p1,p2)))
                    if edge in edges:del edges[edge]
                    else:edges[edge]=(p1,p2,((x+a+.5)/64,1-(y+b+.5)/64))
        if not outer:
            quad(0,0,sx,sy)
            return
        for row in range(sy):
            alpha=pixels[y+row,x:x+sx,3]
            for a in range(sx):
                if alpha[a]>0:quad(a,row,a+1,row+1)
    def shell(origin,pad):
        u,v=origin
        outer=bool(pad)
        x=w/2+pad
        y=d/2+pad
        lo=z_top-h-pad*(cut+h==total)
        hi=z_top+pad*(cut==0)
        yy=v+d+cut
        # Right cheek, face, left cheek, back.
        face(( x,-y,hi),( x,-y,lo),( x, y,lo),( x, y,hi),u,yy,d,h,outer)
        face(( x, y,hi),( x, y,lo),(-x, y,lo),(-x, y,hi),u+d,yy,w,h,outer)
        face((-x, y,hi),(-x, y,lo),(-x,-y,lo),(-x,-y,hi),u+d+w,yy,d,h,outer)
        face((-x,-y,hi),(-x,-y,lo),( x,-y,lo),( x,-y,hi),u+2*d+w,yy,w,h,outer)
        if not cut:
            face((x,-y,hi),(x,y,hi),(-x,y,hi),(-x,-y,hi),u+d,v,w,d,outer)
        elif not outer:
            face((x,-y,hi),(x,y,hi),(-x,y,hi),(-x,-y,hi),u+d,yy,w,1,False)
        if cut+h==total:
            face((x,y,lo),(x,-y,lo),(-x,-y,lo),(-x,y,lo),u+d+w,v,w,d,outer)
        elif not outer:
            face((x,y,lo),(x,-y,lo),(-x,-y,lo),(-x,y,lo),u+d,yy+h-1,w,1,False)
    shell(uv,0)
    shell(over,.5 if hat else .25)
    # Close only exposed pixel edges down to the surface below. The outlines and
    # the texture on all six sides remain those of the supplied second layer.
    def inset(p):
        return (max(-w/32,min(w/32,p[0])),max(-d/32,min(d/32,p[1])),
                max((z_top-h)/16,min(z_top/16,p[2])))
    for a,b,color in edges.values():
        start=len(vertices)
        vs=[]
        for p in (b,a,inset(a),inset(b)):
            if p not in vs:vs.append(p)
        if len(vs)<3:continue
        vertices.extend(vs)
        mapping.extend([color]*len(vs))
        faces.append(tuple(range(start,start+len(vs))))
    m=bpy.data.meshes.new('UV  /  '+name)
    m.from_pydata(vertices,[],faces)
    m.materials.append(mat)
    m.update()
    layer=m.uv_layers.new(name='Skin 64')
    layer.data.foreach_set('uv',np.array(mapping,dtype=np.float32).ravel())
    o=obj('Classic  /  '+name,m,oldcol)
    o.parent=root if parent is None else rig[parent][0]
    o.location=Vector(pos)/16
    option(o,'rotation_mode','QUATERNION')
    rig[name]=(o,parent,translation(pos))
    bounds[name]=np.array([(*v,1) for v in vertices])

addpart('Coat',None,(0,0,0),8,4,12,12,(16,16),(16,32))
addpart('Face','Coat',(0,0,12),8,8,8,8,(0,0),(32,0),hat=True)
for side,sgn,leg,leg2,arm,arm2 in (
        ('R',1,(0,16),(0,32),(40,16),(40,32)),
        ('L',-1,(16,48),(0,48),(32,48),(48,48))):
    addpart('Thigh.'+side,None,(sgn*2,0,0),4,4,6,0,leg,leg2,0,12)
    addpart('Shin.'+side,'Thigh.'+side,(0,0,-6),4,4,6,0,leg,leg2,6,12)
    addpart('Sleeve.'+side,'Coat',(sgn*6,0,10),4,4,6,2,arm,arm2,0,12)
    addpart('Glove.'+side,'Sleeve.'+side,(0,0,-4),4,4,6,0,arm,arm2,6,12)

def key(f,rots,lift):
    world={}
    for name,(o,parent,rest) in rig.items():
        rot=rots.get(name,Quaternion())
        o.rotation_quaternion=rot
        o.keyframe_insert(data_path='rotation_quaternion',frame=f)
        M=rest @ rot.to_matrix().to_4x4()
        world[name]=world[parent] @ M if parent else M
    minz=min(float((bounds[k]@np.asarray(M[2])).min()) for k,M in world.items())
    root.location.z=lift-minz
    root.keyframe_insert(data_path='location',frame=f)
key(0,{},.001)
for t,(rots,lift) in enumerate(frames,1):key(t,rots,lift)
s.timeline_markers.new('原版比例',frame=0)
s.frame_set(0)
def camera(name,pos,target,lens,ortho=False):
    c=bpy.data.cameras.new(name)
    if ortho:
        option(c,'type','ORTHO')
        c.ortho_scale=lens
    else:c.lens=lens
    c.passepartout_alpha=1
    o=obj(name,c,studio)
    o.location=pos
    o.rotation_euler=(Vector(target)-Vector(pos)).to_track_quat('-Z','Y').to_euler()
    return o
main=camera('C  •  皮肤动作', (5.65,4.65,2.05),(0,.01,1.37),73)
front=camera('D  •  正面',(2.85,6.35,2.22),(0,0,1.025),2.46,True)
back=camera('E  •  背面',(-3.1,-6.3,2.24),(0,0,1.025),2.46,True)
straight=camera('F  •  核对像素',(0,7.5,1.02),(0,0,1.02),2.36,True)
s.camera=main
for w in bpy.context.window_manager.windows:
    w.scene=s
    for a in w.screen.areas:
        if a.type!='VIEW_3D':continue
        v=a.spaces.active
        v.camera=main
        option(v.region_3d,'view_perspective','CAMERA')
        option(v.shading,'type','SOLID')
        option(v.shading,'color_type','TEXTURE')
        option(v.shading,'light','STUDIO')
        v.shading.studio_light='paint.sl'
        v.shading.show_shadows=False
        v.shading.show_cavity=False
        v.shading.show_specular_highlight=False
        v.overlay.show_overlays=False
        v.show_gizmo=False
        v.region_3d.view_camera_zoom=6
        v.region_3d.view_camera_offset=(0,0)
        a.tag_redraw()
bpy.data.orphans_purge(do_recursive=True)
bpy.context.preferences.filepaths.save_version=0
prefs=bpy.context.preferences.addons['cycles'].preferences
for driver in ('OPTIX','CUDA'):
    try:
        prefs.compute_device_type=driver
        prefs.refresh_devices()
        if not any(d.type==driver for d in prefs.devices):continue
        for d in prefs.devices:d.use=d.type==driver
        break
    except (TypeError,AttributeError): pass
try:
    s.cycles.denoiser='OPTIX'
    s.cycles.denoising_use_gpu=True
except TypeError:pass
s.render.filepath='//frames/Classic_'
s.render.resolution_x,s.render.resolution_y=960,864
s.render.resolution_percentage=100
s.frame_set(2)
s.cycles.samples=12
saved=out/'Classic-Motion.blend' if 'final' in args else temp/'trial.blend'
bpy.ops.wm.save_as_mainfile(filepath=str(saved),compress=True)
def still(cam,f,name,x,y):
    s.camera=cam
    s.frame_set(f)
    s.render.resolution_x,s.render.resolution_y=x,y
    s.render.filepath=str(temp/(name+'.png'))
    bpy.ops.render.render(write_still=True,scene=s.name)
if 'final' in args:
    s.cycles.samples=28
    still(front,0,'Front',740,960)
    still(back,0,'Rear',740,960)
    s.camera=main
    s.render.resolution_x,s.render.resolution_y=960,864
    s.render.filepath=str(temp/'motion_')
    s.cycles.samples=12
    bpy.ops.render.render(animation=True,scene=s.name)
elif 'setup' not in args:
    s.cycles.samples=8
    still(front,0,'check-front',444,576)
    still(back,0,'check-back',444,576)
    still(straight,0,'check-straight',444,576)
    for f in [1,14,49,62,87,166,186]:still(main,f,'check-%d'%f,480,432)
