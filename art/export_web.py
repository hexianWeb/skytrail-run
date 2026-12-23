"""Prepare the packed pixel tiles and the verified, animated GLBs for the local game."""
from pathlib import Path
import bpy,shutil,json,struct,zlib,numpy as np
assert bpy.app.background and Path(bpy.data.filepath).name=='Birch-Crossing.blend'
base=Path(__file__).resolve().parents[1]
root=base/'public'/'assets'
root.mkdir(exist_ok=True,parents=True)
for im in bpy.data.images:
    if not im.name.startswith('Trail tile • '):continue
    name=im.name.split(' • ')[1]
    p=root/(name+'.png')
    w,h=im.size[:]
    pixels=np.array(im.pixels[:],dtype=float).reshape(h,w,4)[::-1].copy()
    rgb=np.maximum(0,pixels[:,:,:3])
    pixels[:,:,:3]=np.where(rgb<=.0031308,rgb*12.92,1.055*(rgb**(1/2.4))-.055)
    pixels=np.uint8(np.rint(np.clip(pixels*255,0,255)))
    def chunk(t,d):return struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d))
    p.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',w,h,8,6,0,0,0))+chunk(b'IDAT',zlib.compress(b''.join(b'\0'+row.tobytes() for row in pixels)))+chunk(b'IEND',b''))
    print('TILE',name,im.size[:],p.stat().st_size)
files={'player':'player/Classic-Actions','beast':'enemies/Longarm','cornerL':'ridge/modules/Corner-Left','cornerR':'ridge/modules/Corner-Right'}
for name in ('Jump','Slide','Piston','Collapse'):files[name.lower()]='redstone/'+name
# Item meshes and their HUD sprites are generated together by tools/minerals.mjs.
files['emerald']='ridge/modules/Emerald'
for name,file in files.items():
    p=base/'output'/(file+'.glb')
    shutil.copyfile(p,root/(name+'.glb'))
    print('MODEL',name,p.stat().st_size)
