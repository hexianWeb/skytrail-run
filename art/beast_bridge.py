"""blender -b --factory-startup --python-exit-code 1 -P art/beast_bridge.py -- test|final|render [first last]"""
import sys
import math
from pathlib import Path
import bpy, bmesh
from mathutils import Vector

assert bpy.app.background
out = Path(__file__).resolve().parents[1]/'output'
review = out/'preview'/'pursuit_bridge'
review.mkdir(parents=True, exist_ok=True)
dst = out/'enemies'/'Longarm-Bridge.blend'
take = out/'enemies'/'Longarm-Action.blend'
opts = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
mode = opts[0] if opts else 'test'
assert mode in ('test','final','render')
if mode=='final':
    assert take.exists(), 'Finish Longarm-Action.blend first'
bpy.ops.wm.open_mainfile(filepath=str(dst if mode=='render' else out/'Birch-Crossing.blend'))
s=bpy.context.scene
bpy.context.preferences.filepaths.save_version=0
prefs=bpy.context.preferences.addons['cycles'].preferences
for driver in ('OPTIX','CUDA'):
    try:
        prefs.compute_device_type=driver
        prefs.refresh_devices()
        if not any(d.type==driver for d in prefs.devices): continue
        for d in prefs.devices: d.use=d.type==driver
        s.cycles.device='GPU'
        s.cycles.denoiser='OPTIX'
        s.cycles.denoising_use_gpu=True
        break
    except (TypeError, AttributeError): pass
s.render.use_persistent_data=True
s.cycles.use_denoising=True
s.cycles.samples=7
s.cycles.max_bounces=2
s.cycles.diffuse_bounces=1
s.cycles.transparent_max_bounces=6
s.render.resolution_percentage=100
s.render.resolution_x=1024
s.render.resolution_y=576
s.render.image_settings.file_format='PNG'
s.render.image_settings.color_mode='RGB'
s.render.image_settings.compression=12
s.render.filepath=str(review/'motion_')
if mode=='render':
    s.cycles.samples=5
    s.frame_start=int(opts[1]) if len(opts)>1 else 1
    s.frame_end=int(opts[2]) if len(opts)>2 else 280
    if len(opts)>3:s.frame_step=int(opts[3])
    bpy.ops.render.render(animation=True,scene=s.name)
else:
    s.name='Longarm  /  桦木桥追逐'
    s.render.fps=60
    s.render.fps_base=1.0
    s.frame_start=1
    s.frame_end=280
    s.timeline_markers.clear()
    for frame,name in [(1,'追踪'),(121,'提速'),(233,'前扑'),(250,'爪尖逼近'),(280,'收势')]:
        s.timeline_markers.new(name,frame=frame)
    def load_group(path,marker):
        with bpy.data.libraries.load(str(path),link=False) as (src,tgt):
            tgt.collections=[marker if marker in src.collections else next(a for a in src.collections if marker in a)]
        col=tgt.collections[0]
        s.collection.children.link(col)
        return col
    def new(name,data=None):
        o=bpy.data.objects.new(name,data)
        stage.objects.link(o)
        if not data:o.empty_display_size=.17
        return o
    stage=bpy.data.collections.new('Pursuit • Camera and locomotion')
    s.collection.children.link(stage)
    # Remove only the downstage rails. The far edge stays in frame.
    for name in ('Deck Oak posts','Deck Oak rails','Deck Stone rails','Deck Wall caps','Deck Gate','Deck Pistons'):
        ob=s.objects[name]
        bm=bmesh.new()
        bm.from_mesh(ob.data)
        if name in ('Deck Gate','Deck Pistons'):
            cut=[v for v in bm.verts if v.co.x<9]
        else:
            cut=[v for v in bm.verts if 1.6<v.co.x<2.4 or (v.co.x>3 and 18<v.co.y<26)]
        bmesh.ops.delete(bm,geom=cut,context='VERTS')
        bm.to_mesh(ob.data)
        bm.free()
    person=new('Courier / Along bridge')
    beast=new('Longarm / Along bridge')
    classic=load_group(out/'Classic-Motion.blend','Classic')
    h=classic.objects['Classic  /  Hips']
    samples={o:[] for o in classic.all_objects}
    for f in range(1,29):
        s.frame_set(f)
        for o,rows in samples.items():
            rows.append(o.location.copy() if o==h else o.rotation_quaternion.copy())
    for o in samples:o.animation_data_clear()
    h.parent=person
    if mode=='final':
        monster=load_group(take,'Longarm')
        monster.all_objects['Longarm.Root'].parent=beast
        # The deck viewport displays textures. Give the pursuer a matching tiny packed
        # palette for this viewport, in addition to its per-face color shader.
        import numpy as np
        atlas=bpy.data.images.new('Longarm Palette',width=16,height=16,alpha=False)
        rgb=np.ones((256,4),dtype=np.float32)
        ids={}
        materials=set()
        for o in monster.all_objects:
            if o.type!='MESH':continue
            mesh=o.data
            values=mesh.color_attributes['Pigment'].data
            uv=mesh.uv_layers.new(name='Pigment UV')
            coords=np.zeros((len(mesh.loops),2),dtype=np.float32)
            for i,px in enumerate(values):
                col=tuple(px.color)
                index=ids.setdefault(col,len(ids))
                rgb[index]=col
                coords[i]=((index%16+.5)/16,(index//16+.5)/16)
            uv.data.foreach_set('uv',coords.ravel())
            materials.update(mesh.materials)
        atlas.pixels.foreach_set(rgb.ravel())
        atlas.update()
        atlas.pack()
        for m in materials:
            n=m.node_tree.nodes.new('ShaderNodeTexImage')
            n.image=atlas
            n.location=(-500,-200)
            n.interpolation=next(i.identifier for i in n.bl_rna.properties['interpolation'].enum_items if i.identifier=='Closest')
            m.node_tree.nodes.active=n
    else:
        mat=bpy.data.materials.new('Stand-in')
        mat.diffuse_color=(.06,.03,.05,1)
        for pos,dim in [((0,0,1.08),(1.3,1.4,1.08)),((0,1,1.04),(.64,.95,.46)),
                        ((.8,.43,.65),(.5,1.52,1.3)),((-.8,.43,.65),(.5,1.52,1.3)),
                        ((0,-.72,.48),(.92,.68,.96))]:
            bpy.ops.mesh.primitive_cube_add(size=1,location=pos)
            p=bpy.context.object
            p.parent=beast
            p.dimensions=dim
            p.data.materials.append(mat)
    cam=new('D  /  跟拍',bpy.data.cameras.new('Pursuit'))
    cam.data.passepartout_alpha=1
    cam.data.clip_end=550
    s.camera=cam
    # Original sky plate was camera-relative and otherwise projects behind this take.
    sky=next((o for o in s.objects if o.type=='MESH' and o.parent and o.parent.type=='CAMERA'),None)
    if sky:
        sky.parent=cam
        sky.location.y=-72
    def keypos(obj,xyz,frame):
        obj.location=xyz
        obj.keyframe_insert(data_path='location',frame=frame)
    def ease(u):
        x=min(1,max(0,u))
        return x*x*(3-2*x)
    for f in range(1,281):
        t=(f-1)/60
        yb=.82+5.25*min(2,t)+7.5*min(max(0,t-2),112/60)+5.6*max(0,t-232/60)
        yp=.82+6.02+5.6*t
        keypos(beast,(-.12,yb,0),f)
        keypos(person,(.12,yp,0),f)
        phase=(f-1)%28
        for ob,seq in samples.items():
            attr='location' if ob==h else 'rotation_quaternion'
            setattr(ob,attr,seq[phase])
            ob.keyframe_insert(data_path=attr,frame=f)
        blend=ease((f-111)/146)
        aim=Vector((0,(yp+yb)*.5+.82-.46*blend,.94))
        eye=aim+Vector((7.95-1.30*blend,5.75-.95*blend,2.15-.73*blend))
        keypos(cam,eye,f)
        cam.rotation_euler=(aim-eye).to_track_quat('-Z','Y').to_euler()
        cam.keyframe_insert(data_path='rotation_euler',frame=f)
        cam.data.lens=40+9*blend
        cam.data.keyframe_insert(data_path='lens',frame=f)
    for w in bpy.context.window_manager.windows:
        for area in w.screen.areas:
            if area.type=='VIEW_3D':
                v=area.spaces.active
                v.camera=cam
                v.region_3d.view_perspective=next(i.identifier for i in v.region_3d.bl_rna.properties['view_perspective'].enum_items if i.identifier=='CAMERA')
                v.region_3d.view_camera_zoom=10
                v.overlay.show_overlays=False
    s.frame_set(245)
    bpy.data.orphans_purge(do_recursive=True)
    if mode=='final':
        bpy.ops.wm.save_as_mainfile(filepath=str(dst),compress=True)
    else:
        s.cycles.samples=2
        s.render.resolution_percentage=50
    for f in (1,120,183,250,280):
        s.frame_set(f)
        s.render.filepath=str(review/(mode+'-%03d.png'%f))
        bpy.ops.render.render(write_still=True,scene=s.name)
