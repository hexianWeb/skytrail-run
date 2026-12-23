"""Offline reference renders in an independent Blender process."""
from pathlib import Path
from mathutils import Vector
import bpy, sys
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
s=next(s for s in bpy.data.scenes if s.get('skytrail.preview.v01'))
target=Path(bpy.data.filepath).parent
prefs=bpy.context.preferences.addons['cycles'].preferences
for name in ('OPTIX','CUDA'):
    try:
        prefs.compute_device_type=name
        prefs.refresh_devices()
        devices=[d for d in prefs.devices if d.type==name]
        if not devices: continue
        for device in prefs.devices:device.use=device.type==name
        print('Using',devices[0].name,flush=True)
        break
    except (TypeError,AttributeError):pass
s.cycles.samples=24
s.cycles.use_denoising=True
s.render.resolution_percentage=100
shots=[('Mobile','01 •',900,1600),('Bridge','02 •',1600,1000),('Runner','03 •',900,1125)]
for label,prefix,w,h in shots:
    if args and label not in args:continue
    s.camera=next(c for c in s.objects if c.name.startswith(prefix) and c.type=='CAMERA')
    s.render.resolution_x=w
    s.render.resolution_y=h
    s.render.filepath=str(target/('Skytrail-'+label+'.png'))
    print('RENDERING',s.render.filepath,flush=True)
    bpy.ops.render.render(write_still=True,scene=s.name)
