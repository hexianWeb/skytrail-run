"""Quick pose checks and full speed local renders of the isolated action."""
import bpy,sys
from pathlib import Path
assert bpy.app.background
s=bpy.context.scene
assert s.get('ember_motion')
path=Path(__file__).resolve().parents[1]/'output'
flags=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
prefs=bpy.context.preferences.addons['cycles'].preferences
for engine in ('OPTIX','CUDA'):
    try:
        prefs.compute_device_type=engine
        prefs.refresh_devices()
        if not any(d.type==engine for d in prefs.devices): continue
        for d in prefs.devices:d.use=d.type==engine
        print('DEVICE',engine,flush=True)
        break
    except (TypeError,AttributeError):pass
mode=flags[0] if flags else 'pose'
if mode in ('main','quick','check'):
    try:
        s.cycles.denoiser='OPTIX'
        s.cycles.denoising_use_gpu=True
    except TypeError as e:print(e)
    for n in ('Backdrop','Soft ground'):
        s.objects[n].hide_viewport=True
    for w in bpy.context.window_manager.windows:
        for a in w.screen.areas:
            if a.type!='VIEW_3D':continue
            v=a.spaces.active
            v.shading.studio_light='paint.sl'
            v.shading.show_shadows=False
            v.shading.background_color=(.27,.36,.47)
            v.region_3d.view_camera_zoom=6
    s.render.resolution_x=960
    s.render.resolution_y=864
    s.cycles.samples=12
    s.frame_set(62)
if mode=='main':
    s.render.resolution_x=960
    s.render.resolution_y=864
    s.cycles.samples=12
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(path/'Ember-Motion.blend'),compress=True)
    s.render.filepath=str(path/'preview'/'motion'/'run_')
    bpy.ops.render.render(animation=True,scene=s.name)
elif mode in ('quick','check'):
    if mode=='quick':
        bpy.context.preferences.filepaths.save_version=0
        bpy.ops.wm.save_as_mainfile(filepath=str(path/'Ember-Motion.blend'),compress=True)
        s.frame_end=210
        s.frame_start=1
    else:
        s.frame_start,s.frame_end=60,65
    s.render.filepath=str(path/'preview'/'motion'/'frame_')
    bpy.ops.render.render(animation=True,scene=s.name)
else:
    s.render.resolution_percentage=45
    s.cycles.samples=4
    for f in ([int(x) for x in flags[1:]] or [1,9,16,49,53,62,77,83,87,94,148,166,187]):
        s.frame_set(f)
        s.render.filepath=str(path/'preview'/'motion'/('pose_%03d.png'%f))
        bpy.ops.render.render(write_still=True,scene=s.name)
