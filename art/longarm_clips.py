"""Export the rigid parts with Blender's glTF exporter and separate the authored takes."""
from pathlib import Path
import bpy, struct, json
import numpy as np

s=bpy.context.scene
assert s.get('bonebill') and bpy.app.background
base=Path(__file__).resolve().parents[1]/'output'
tmp=base/'preview'/'longarm'/'form.glb'
dst=base/'enemies'/'Longarm.glb'
s.frame_set(1)
for o in s.objects:o.select_set(o.name.startswith('Longarm.'))
op=bpy.ops.export_scene.gltf
def available(k,v):
    return next(x.identifier for x in op.get_rna_type().properties[k].enum_items if x.identifier==v)
op(filepath=str(tmp),use_selection=True,
    export_vertex_color=available('export_vertex_color','ACTIVE'),export_animations=False,
    export_current_frame=True,export_yup=True,export_cameras=False,export_lights=False)
payload=tmp.read_bytes()
size,=struct.unpack_from('<I',payload,12)
model=json.loads(payload[20:20+size])
buf=bytearray(payload[28+size:])
assert all('COLOR_0' in p['attributes'] for me in model['meshes'] for p in me['primitives'])
def accessor(values,kind):
    data=np.asarray(values,dtype='<f4')
    view=len(model['bufferViews'])
    model['bufferViews'].append(dict(buffer=0,byteOffset=len(buf),byteLength=data.nbytes))
    buf.extend(data.tobytes())
    acc=dict(bufferView=view,componentType=5126,count=len(data),type=kind)
    if kind=='SCALAR':acc.update(min=[float(data.min())],max=[float(data.max())])
    model['accessors'].append(acc)
    return len(model['accessors'])-1
channels={i:s.objects[n['name']] for i,n in enumerate(model['nodes']) if n['name'].startswith('Longarm.')}
assert len(channels)==19
model['animations']=[]
for label,begin,length in [('Run',1,40),('Chase',149,28),('Lunge',233,48)]:
    seq={(i,k):[] for i in channels for k in ('translation','rotation')}
    for f in range(begin,begin+length+1):
        s.frame_set(f)
        for i,o in channels.items():
            p,q,_=o.matrix_local.decompose()
            seq[i,'translation'].append([p.x,p.z,-p.y])
            vals=seq[i,'rotation']
            quat=np.array([q.x,q.z,-q.y,q.w])
            if vals and np.dot(vals[-1],quat)<0:quat=-quat
            vals.append(quat)
    time=accessor(np.arange(length+1)/60.,'SCALAR')
    clip=dict(name=label,channels=[],samplers=[])
    for (i,prop),data in seq.items():
        if np.max(np.ptp(np.asarray(data),axis=0))<1e-5:continue
        if label!='Lunge':assert np.max(abs(np.array(data[0])-np.array(data[-1])))<.0001
        ch=dict(sampler=len(clip['samplers']),target=dict(node=i,path=prop))
        clip['channels'].append(ch)
        clip['samplers'].append(dict(input=time,interpolation='LINEAR',output=accessor(data,'VEC4' if prop=='rotation' else 'VEC3')))
    print(label,len(clip['channels']),length)
    model['animations'].append(clip)
model['buffers'][0]['byteLength']=len(buf)
meta=json.dumps(model,separators=(',',':')).encode()
meta+=b' '*(-len(meta)%4)
def chunk(tag,data):return struct.pack('<I',len(data))+tag+data
dst.write_bytes(b'glTF'+struct.pack('<II',2,28+len(meta)+len(buf))+chunk(b'JSON',meta)+chunk(b'BIN\0',buf))
print(dst,dst.stat().st_size)
