"""Export a hierarchy of animated rigid parts as named glTF clips. Blender 5.3."""
from pathlib import Path
import json,struct
import bpy,numpy as np

def export_clips(s,objects,clips,outfile,stage):
    keep={o.name:o for o in objects}
    tmp=stage/(outfile.stem+'-static.glb')
    first=next(iter(clips.values()))[0]
    s.frame_set(first)
    for o in s.objects:o.select_set(o.name in keep)
    bpy.context.view_layer.objects.active=next(o for o in objects if o.parent is None)
    bpy.ops.export_scene.gltf(filepath=str(tmp),use_selection=True,export_animations=False,
        export_current_frame=True,export_yup=True,export_cameras=False,export_lights=False)
    payload=tmp.read_bytes()
    n,=struct.unpack_from('<I',payload,12)
    asset=json.loads(payload[20:20+n])
    buf=bytearray(payload[28+n:])
    def accessor(values,kind):
        arr=np.asarray(values,dtype='<f4')
        a=dict(bufferView=len(asset['bufferViews']),componentType=5126,count=len(arr),type=kind)
        asset['bufferViews'].append(dict(buffer=0,byteOffset=len(buf),byteLength=arr.nbytes))
        buf.extend(arr.tobytes())
        if kind=='SCALAR':a.update(min=[float(arr.min())],max=[float(arr.max())])
        asset['accessors'].append(a)
        return len(asset['accessors'])-1
    nodes={i:keep[node['name']] for i,node in enumerate(asset['nodes']) if node.get('name') in keep}
    assert len(nodes)==len(keep),(len(nodes),len(keep))
    def sample():
        d={}
        for i,o in nodes.items():
            v,q,sc=o.matrix_local.decompose()
            d[i,'translation']=np.array([v.x,v.z,-v.y])
            d[i,'rotation']=np.array([q.x,q.z,-q.y,q.w])
            d[i,'scale']=np.array([sc.x,sc.z,sc.y])
        return d
    base=sample()
    asset['animations']=[]
    keyset=set()
    takes={}
    for name,(first,last) in clips.items():
        seq={k:[] for k in base}
        for f in range(first,last+1):
            s.frame_set(f)
            for k,v in sample().items():
                if k[1]=='rotation' and seq[k] and np.dot(v,seq[k][-1])<0:v=-v
                seq[k].append(v)
                if np.max(np.abs(base[k]-v))>1e-5:keyset.add(k)
        takes[name]=seq
    for name,seq in takes.items():
        clip=dict(name=name,channels=[],samplers=[])
        times={}
        for i,path in sorted(keyset):
            values=seq[i,path]
            indices=list(range(len(values)))
            if np.max(np.ptp(values,axis=0))<1e-5:indices=[0,len(values)-1]
            else:
                # Skip the middle samples of static holds while preserving the two ends.
                def different(i,j):return np.max(abs(values[i]-values[j]))>1e-6
                indices=[0]+[k for k in range(1,len(values)-1) if different(k,k-1) or different(k,k+1)]+[len(values)-1]
            key=tuple(indices)
            if key not in times:times[key]=accessor(np.array(indices)/s.render.fps,'SCALAR')
            ch=dict(sampler=len(clip['samplers']),target=dict(node=i,path=path))
            clip['channels'].append(ch)
            data=accessor([values[j] for j in indices],'VEC4' if path=='rotation' else 'VEC3')
            clip['samplers'].append(dict(input=times[key],interpolation='LINEAR',output=data))
        asset['animations'].append(clip)
        print('TAKE',name,len(clip['channels']),flush=True)
    asset['buffers'][0]['byteLength']=len(buf)
    meta=json.dumps(asset,separators=(',',':')).encode()
    meta+=b' '*(-len(meta)%4)
    def chunk(tag,data):return struct.pack('<I',len(data))+tag+data
    outfile.write_bytes(b'glTF'+struct.pack('<II',2,28+len(meta)+len(buf))+chunk(b'JSON',meta)+chunk(b'BIN\0',buf))
    print('EXPORTED',outfile,outfile.stat().st_size,flush=True)
    for o in keep.values():o.select_set(False)

if __name__=='__main__':
    assert bpy.app.background
    dest=Path(__file__).resolve().parents[1]/'output'/'player'
    tmp=dest.parent/'preview'/'actions'
    tmp.mkdir(exist_ok=True,parents=True)
    scene=bpy.context.scene
    hips=next(o for o in scene.objects if o.name.endswith('/  Hips'))
    top=hips
    while top.parent:top=top.parent
    export_clips(scene,[top,*top.children_recursive],json.loads((dest/'clips.json').read_text(encoding='utf-8-sig')),dest/'Classic-Actions.glb',tmp)
