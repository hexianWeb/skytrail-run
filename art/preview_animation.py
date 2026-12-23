"""Run in the background on a saved scene. A 30 fps sampling of 60 Hz master animation."""
import sys
from pathlib import Path
import bpy

def config(s,samples=6):
    prefs=bpy.context.preferences.addons['cycles'].preferences
    for driver in ('OPTIX','CUDA'):
        try:
            prefs.compute_device_type=driver
            prefs.refresh_devices()
            if not any(d.type==driver for d in prefs.devices):continue
            for d in prefs.devices:d.use=d.type==driver
            s.cycles.device='GPU'
            s.cycles.denoiser='OPTIX'
            s.cycles.denoising_use_gpu=True
            break
        except (TypeError,AttributeError):pass
    s.render.use_persistent_data=True
    s.cycles.use_denoising=True
    s.cycles.samples=samples
    s.cycles.max_bounces=2
    s.cycles.diffuse_bounces=1
    s.cycles.transparent_max_bounces=6
    s.render.resolution_percentage=100
    s.render.image_settings.file_format='PNG'
    s.render.image_settings.color_mode='RGB'
    s.render.image_settings.compression=12

if __name__=='__main__':
    assert bpy.app.background
    args=sys.argv[sys.argv.index('--')+1:]
    mode=args[0]
    aux=Path(__file__).resolve().parents[1]/'output'/'preview'/(mode+'-video')
    aux.mkdir(exist_ok=True,parents=True)
    s=bpy.context.scene
    config(s,10 if mode=='player' else 5 if mode=='ridge' else 6)
    assert s.render.fps==60
    print('Rendering',mode,s.render.engine,s.camera.name,flush=True)
    if len(args)>1:
        frames=list(map(int,args[1:]))
        s.render.resolution_percentage=56
        for f in frames:
            s.frame_set(f)
            s.render.filepath=str(aux/('pose-%04d.png'%f))
            bpy.ops.render.render(write_still=True,scene=s.name)
    else:
        s.frame_step=2
        s.render.filepath=str(aux/'take_')
        bpy.ops.render.render(animation=True,scene=s.name)
        for i,f in enumerate(range(s.frame_start,s.frame_end+1,s.frame_step),1):
            (aux/('take_%04d.png'%f)).replace(aux/('%04d.png'%i))
