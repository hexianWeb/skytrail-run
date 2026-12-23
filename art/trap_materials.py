"""Primitive builder for the four independent obstacle assets, in metre units."""
from collections import defaultdict
from math import radians
from mathutils import Vector, Euler
from pathlib import Path
import bpy,numpy as np
from functools import lru_cache
import struct,zlib

base=Path(__file__).resolve().parents[1]/'output'/'preview'/'traps'
base.mkdir(exist_ok=True,parents=True)
def choose(x,k,v):
    ids=[a.identifier for a in x.bl_rna.properties[k].enum_items]
    if ids and v not in ids:raise ValueError((v,ids))
    setattr(x,k,v)

def pixel_tile(name):
    colors={'iron':'a6acb2','steel':'48525b','redstone':'b91f16','hazard':'ffb321','amber':'ff721e',
            'glow':'fff4b0','black':'221e25','white':'f8f4e6'}
    key=colors.get(name,name.lstrip('#'))
    assert len(key)==6,(name,key)
    col=np.array([int(key[i:i+2],16) for i in (0,2,4)])
    rng=np.random.default_rng(int(key,16))
    noise=rng.normal(0,5,(16,16))+np.repeat(np.repeat(rng.normal(0,6,(8,8)),2,axis=1),2,axis=0)
    if name in ('iron','steel'):
        noise[0]+=23;noise[:,0]+=16;noise[-1]-=25;noise[:,-1]-=16
        noise[1]+=5
        for x in (2,13):
            for y in (2,13):noise[y-1,x]+=19;noise[y,x]-=31
    if name in ('redstone','amber','glow'):
        noise[::4]+=9;noise[3::4]-=13
    if name.startswith('#'):noise*=.28
    pixels=np.uint8(np.clip(col+noise[:,:,None],0,255))
    def seg(tag,d):return struct.pack('>I',len(d))+tag+d+struct.pack('>I',zlib.crc32(tag+d))
    p=base/('surface-'+name.replace('#','')+'.png')
    data=b''.join(b'\0'+row.tobytes() for row in pixels)
    p.write_bytes(b'\x89PNG\r\n\x1a\n'+seg(b'IHDR',struct.pack('>IIBBBBB',16,16,8,2,0,0,0))+seg(b'IDAT',zlib.compress(data))+seg(b'IEND',b''))
    im=bpy.data.images.load(str(p))
    im.pack()
    return im

@lru_cache(None)
def material(key):
    name={'plank':'birch'}.get(key,key)
    im=bpy.data.images.get('Trail tile • '+name)
    if im is None:im=pixel_tile(name)
    m=bpy.data.materials.new('Mechanism / '+name)
    m.use_nodes=True
    nt=m.node_tree
    shader=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
    shader.inputs['Roughness'].default_value=.82
    shader.inputs['Specular IOR Level'].default_value=.17
    tex=nt.nodes.new('ShaderNodeTexImage')
    tex.image=im;tex.location=(-550,210)
    choose(tex,'interpolation','Closest')
    nt.links.new(tex.outputs['Color'],shader.inputs['Base Color'])
    if name in ('glow','amber','redstone','hazard','white') or name.startswith('rs_lit'):
        nt.links.new(tex.outputs['Color'],shader.inputs['Emission Color'])
        shader.inputs['Emission Strength'].default_value={'glow':2.2,'amber':.8,'redstone':.42,'hazard':.25,'white':.27,'rs_litlamp':.44,'rs_littip':1.25}.get(name,.98)
    nt.nodes.active=tex
    return m

def fill(me,items):
    verts=[];faces=[];uv=[];indices=[];slots={}
    for xyz,dims,key in items:
        for axis in range(3):
            for sg in (-1,1):
                # Vertical texture orientation on walls, wood grain running along the deck.
                a,b=[(1,2),(0,2),(0,1)][axis]
                k=key[axis*2+(sg>0)] if isinstance(key,tuple) else key
                q=[]
                for u,v in [(0,0),(1,0),(1,1),(0,1)]:
                    pt=list(xyz)
                    pt[axis]+=.5*sg*dims[axis]
                    pt[a]+=(u-.5)*dims[a]
                    pt[b]+=(v-.5)*dims[b]
                    q.append((pt,(u,v) if k.startswith('rs_') else (u*dims[a],v*dims[b])))
                if (sg<0)!=(axis==1):q.reverse()
                if k=='log' and axis==max(range(3),key=lambda i:dims[i]):k='log_top'
                slot=slots.setdefault(k,len(slots))
                indices.append(slot)
                start=len(verts)
                for v,tc in q:verts.append(v);uv.append(tc)
                faces.append((start,start+1,start+2,start+3))
    me.from_pydata(verts,[],faces)
    for name in slots:me.materials.append(material(name))
    me.polygons.foreach_set('material_index',np.asarray(indices,dtype=np.int32))
    layer=me.uv_layers.new(name='Block')
    layer.data.foreach_set('uv',np.asarray(uv,dtype=np.float32).ravel())
    me.update()

class Mechanism:
    def __init__(self,s,kind,build):
        self.s=s;self.kind=kind
        self.items=defaultdict(list)
        self.parts={'root':(None,(0,0,0),[])}
        self.objects={}
        self.col=bpy.data.collections.new('Trap / '+kind.title())
        s.collection.children.link(self.col)
        build(kind,self.box,self.joint)
        assert set(self.items)<=set(self.parts),set(self.items)-set(self.parts)
        for name,(parent,xyz,keys) in self.parts.items():
            label=kind.title()+'.'+name
            items=self.items.get(name)
            mesh=bpy.data.meshes.new(label) if items else None
            if items:fill(mesh,items)
            o=bpy.data.objects.new(label,mesh)
            self.col.objects.link(o)
            self.objects[name]=o
            if not mesh:o.empty_display_size=.16
            o.location=xyz
            choose(o,'rotation_mode','QUATERNION')
        for name,(parent,xyz,keys) in self.parts.items():
            if parent:self.objects[name].parent=self.objects[parent]
        self.root=self.objects['root']
        self.at(0,0)
    def joint(self,name,parent,origin,keys):
        assert name not in self.parts,name
        self.parts[name]=(parent,origin,keys)
    def box(self,parent,center,size,material):
        assert min(size)>0
        self.items[parent].append((center,size,material))
    def at(self,offset,center):
        self.root.location.y=center
        for name,(parent,origin,keys) in self.parts.items():
            if not keys:continue
            o=self.objects[name]
            o.animation_data_clear()
            previous=None
            for frame,delta,angles,*stretch in sorted(keys,key=lambda x:x[0]):
                o.location=Vector(origin)+Vector(delta)
                q=Euler(tuple(radians(a) for a in angles)).to_quaternion()
                if previous is not None and q.dot(previous)<0:q.negate()
                o.rotation_quaternion=q;previous=q
                if stretch:
                    o.scale=stretch[0]
                    o.keyframe_insert(data_path='scale',frame=offset+frame)
                for prop in ('location','rotation_quaternion'):o.keyframe_insert(data_path=prop,frame=offset+frame)
            for layer in o.animation_data.action.layers:
                for strip in layer.strips:
                    for bag in strip.channelbags:
                        for fc in bag.fcurves:
                            for k in fc.keyframe_points:choose(k,'interpolation','LINEAR')
    def bounds(self):
        return [(o.name,len(o.data.polygons)) for o in self.objects.values() if o.data]
