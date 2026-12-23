"""Isolate the study from the other scenes in a disposable background process."""
from pathlib import Path
import bpy,sys
assert bpy.app.background
s=next(x for x in bpy.data.scenes if x.get('ready_plate'))
target=Path(__file__).resolve().parents[2]/'output'
prefs=bpy.context.preferences.addons['cycles'].preferences
for name in ('OPTIX','CUDA'):
    try:
        prefs.compute_device_type=name
        prefs.refresh_devices()
        if not any(d.type==name for d in prefs.devices):continue
        for dev in prefs.devices:dev.use=dev.type==name
        break
    except Exception:pass
for w in bpy.context.window_manager.windows:w.scene=s
for other in list(bpy.data.scenes):
    if other!=s:bpy.data.scenes.remove(other)
bpy.data.orphans_purge(do_recursive=True)
for db in [bpy.data.images,bpy.data.objects,bpy.data.meshes,bpy.data.materials,bpy.data.cameras,bpy.data.collections]:
    for o in db:
        if o.name.endswith('.001') and o.name[:-4] not in db:o.name=o.name[:-4]
s.cycles.samples=18
s.camera=next(o for o in s.objects if o.type=='CAMERA' and o.name.startswith('A '))
for w in bpy.context.window_manager.windows:
    for a in w.screen.areas:
        if a.type=='VIEW_3D':
            v=a.spaces.active
            v.camera=s.camera
            v.region_3d.view_perspective=next(i.identifier for i in v.region_3d.bl_rna.properties['view_perspective'].enum_items if 'CAMERA' in i.identifier)
path=target/'Birch-Crossing.blend'
if not path.exists():bpy.ops.wm.save_as_mainfile(filepath=str(path),compress=True)
for key,tag,width,height in [('A','Match',1080,1080),('B','Valley',1280,840),('C','Stone',1152,768)]:
    s.camera=next(o for o in s.objects if o.type=='CAMERA' and o.name.startswith(key+' '))
    s.render.resolution_x=width
    s.render.resolution_y=height
    s.render.filepath=str(target/('Birch-'+tag+'.png'))
    bpy.ops.render.render(write_still=True,scene=s.name)
