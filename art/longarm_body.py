"""Bonebill. Voxel sculpture in local joint coordinates. Six planar faces per exposed cell."""
from mathutils import Vector, Matrix
from collections import defaultdict
from functools import lru_cache
import bpy
import numpy as np
import random

def choose(obj,name,desired):
    vals=[e.identifier for e in obj.bl_rna.properties[name].enum_items]
    if vals and desired not in vals:raise ValueError((name,desired,vals))
    setattr(obj,name,desired)

palette={
    'pelt': ('211e23','28242a','2d282b','302b2e','373034'),
    'shoulder': ('26232a','2d292e','342f32','393237','423a3b'),
    'mantle': ('302c32','353036','393438','403a40','493f42'),
    'arm': ('1b191e','211f23','262328','29262a','2d292c'),
    'ink': ('0e0e13','131116','18171b','1e1b20','232025'),
    'claw':('121116','18161b','1a191f','201d23','292731'),
    'under':('1c181d','211d20','252125','292529','2d282b'),
    'bone':('a19992','b8b1a6','cec5b9','d8d0c5','e5dcd1'),
    'ridge':('c1b7ab','d4cabe','dfd8cc','e6dfd2','eee9dc'),
    'edge':('7b736c','8c8179','9e9489','a59c92','ada497'),
    'jaw':('6a615f','827977','948a80','9b9185','aca293'),
    'tip':('706968','807973','8c847c','9b938b','a19991'),
    'socket':('06070a','08080c','0b0b0f','111115','16141a'),
    'lens':('0a090e','0e0e13','17171e','23212a','35323b'),
    'spark':('d9e2ec','edf6ff','f7fcff','ffffff','ffffff'),
}
@lru_cache(None)
def srgb(code):
    v=np.array([int(code[i:i+2],16)/255 for i in (0,2,4)])
    return tuple(np.where(v<.04045,v/12.92,((v+.055)/1.055)**2.4))+(1.,)

def mk_material(shine):
    mat=bpy.data.materials.new('Bonebill / '+('Pinlight' if shine else 'Pelt & bone'))
    mat.use_nodes=True
    t=mat.node_tree
    p=next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED')
    p.inputs['Roughness'].default_value=.93
    p.inputs['Specular IOR Level'].default_value=.11
    attr=t.nodes.new('ShaderNodeVertexColor')
    attr.layer_name='Pigment'
    attr.location=(-550,120)
    t.links.new(attr.outputs[0],p.inputs['Base Color'])
    if shine:
        t.links.new(attr.outputs[0],p.inputs['Emission Color'])
        p.inputs['Emission Strength'].default_value=1.3
    return mat

class Vox:
    def __init__(self,unit=1):
        self.unit=unit
        self.cells={}
    def block(self,lo,hi,tone):
        for x in range(lo[0],hi[0]):
            for y in range(lo[1],hi[1]):
                for z in range(lo[2],hi[2]):
                    if tone:self.cells[x,y,z]=tone
                    else:self.cells.pop((x,y,z),None)
    def mirror(self):
        for (x,y,z),key in list(self.cells.items()):
            if x>=0:self.cells[-1-x,y,z]=key
    def bake(self,title,parent,collection,mats,shift=(0,0,0),flip=False):
        grid={}
        quads=[];colors=[];emit=[]
        offset=Vector(shift)
        for (x,y,z),name in self.cells.items():
            # Coherent low-resolution pigment patches across a voxel's faces.
            h=((x//2*374761393+y//2*668265263+z//2*14575883)&0xffffffff)
            h=(h^(h>>13))*1274126177
            shade=(1,1,2,2,2,3,3,4)[(h^(h>>16))%8]
            v=(x*25073+y*982843+z*260987)%17
            shade=max(0,min(4,shade+(1 if v==5 else -1 if v<3 else 0)))
            if name in ('socket','lens'):shade=min(shade,2)
            if z<=-3 and name in ('pelt','arm'):shade=max(0,shade-1)
            for axis in range(3):
                for sign in (-1,1):
                    n=[x,y,z];n[axis]+=sign
                    if tuple(n) in self.cells:continue
                    ids=[]
                    for a,b in ((0,0),(1,0),(1,1),(0,1)):
                        p=[x,y,z];p[axis]+=int(sign>0)
                        p[(axis+1)%3]+=a;p[(axis+2)%3]+=b
                        ids.append(grid.setdefault(tuple(p),len(grid)))
                    if (sign<0)!=flip:ids.reverse()
                    quads.append(ids)
                    colors.append(srgb(palette[name][shade]))
                    emit.append(int(name=='spark'))
        pts=np.asarray(list(grid.keys()),dtype=np.float32)*self.unit+np.array(shift)
        if flip:pts[:,0]*=-1
        m=bpy.data.meshes.new('Cut / '+title)
        m.from_pydata((pts/16).tolist(),[],quads)
        m.update()
        m.materials.append(mats[0])
        if any(emit):
            m.materials.append(mats[1])
            m.polygons.foreach_set('material_index',np.asarray(emit,dtype=np.int32))
        attr=m.color_attributes.new(name='Pigment',type=next(i.identifier for i in bpy.types.Attribute.bl_rna.properties['data_type'].enum_items if i.identifier=='BYTE_COLOR'),domain=next(i.identifier for i in bpy.types.Attribute.bl_rna.properties['domain'].enum_items if i.identifier=='CORNER'))
        attr.data.foreach_set('color',np.repeat(np.asarray(colors,dtype=np.float32),4,axis=0).ravel())
        ob=bpy.data.objects.new('Longarm.'+title,m)
        collection.objects.link(ob)
        ob.parent=parent
        choose(ob,'rotation_mode','QUATERNION')
        ob['voxel_size']=self.unit/16
        return ob,pts

def build(col):
    mats=[mk_material(False),mk_material(True)]
    root=bpy.data.objects.new('Longarm.Root',None)
    col.objects.link(root)
    root.empty_display_size=.2
    objects={};verts={};parents={}
    def part(name,volume,target='',shift=(0,0,0),flip=False):
        ob,v=volume.bake(name,objects.get(target,root),col,mats,shift,flip)
        objects[name]=ob;verts[name]=v;parents[name]=target
    chest=Vox()
    B=chest.block
    B((-6,-12,-6),(6,3,2),'pelt')
    B((-5,-15,-5),(5,-6,1),'pelt')
    B((-7,-7,-6),(7,6,4),'pelt')
    B((-9,-1,-5),(9,10,5),'shoulder')
    B((-11,1,-3),(11,9,5),'shoulder')
    B((-7,0,-5),(7,11,3),'pelt')
    B((-6,-1,-7),(6,8,-4),'under')
    B((-6,-3,4),(6,8,6),'pelt')
    B((-4,-6,4),(4,3,5),'shoulder')
    B((-3,-10,2),(3,-6,3),'shoulder')
    for side in [-1,1]:
        c=side*8
        B((c-2,2,5),(c+2,8,6),'mantle')
    part('Chest',chest)

    # Half-block bones. One continuous grey skull, no metal fittings or floating mask.
    face=Vox(.5);B=face.block
    B((0,-9,-6),(10,4,8),'pelt')
    B((0,-6,-7),(9,5,6),'ink')
    B((0,-4,8),(8,3,9),'shoulder')
    B((0,0,-5),(10,6,6),'bone')
    B((0,1,5),(8,7,7),'ridge')
    B((0,2,-6),(8,6,-4),'edge')
    B((8,1,-4),(10,6,5),'edge')
    B((9,0,-3),(11,5,4),'bone')
    # Stepped brow and eye rim continue onto the side of the skull.
    B((2,5,-3),(9,7,4),'socket')
    B((3,5,-4),(8,7,-3),'socket')
    B((3,5,4),(8,7,5),'socket')
    B((2,6,4),(3,8,5),'bone')
    B((3,6,5),(9,8,6),'ridge')
    B((8,6,4),(10,8,5),'bone')
    B((9,5,-3),(10,7,4),'bone')
    B((8,5,-4),(9,7,-3),'bone')
    B((3,6,-5),(8,7,-4),'bone')
    B((3,6,-2),(8,7,3),'lens')
    B((8,3,-3),(10,7,4),'socket')
    B((9,1,-2),(11,6,3),'socket')
    B((9,1,3),(11,6,4),'bone')
    B((7,6,0),(9,7,2),'spark')
    B((0,4,3),(3,8,6),'ridge')
    B((0,4,-5),(2,9,4),'bone')
    B((0,2,-7),(5,8,-5),'jaw')
    face.mirror()
    part('Skull',face,'Chest')
    # Tapered upper and lower mandibles with a visible dark bite line.
    bill=Vox(.5);B=bill.block
    for start,end,r,z0,z1 in ((6,10,4,-3,3),(10,14,4,-3,2),(14,20,3,-3,1),(20,25,2,-4,0),(25,29,2,-5,-1),(29,32,1,-6,-2),(32,34,1,-7,-4)):
        B((-r,start,z0),(r,end,z1),'bone' if start<29 else 'edge')
        B((-r,start,z1-1),(r,end,z1),'ridge' if start<29 else 'bone')
        if start<29:B((-r,start,z0-1),(r,end,z0),'socket')
    part('Bill',bill,'Skull')
    jaw=Vox(.5);B=jaw.block
    B((-4,0,-3),(4,6,0),'jaw')
    B((-3,6,-3),(3,12,0),'bone')
    B((-2,12,-3),(2,17,-1),'bone')
    B((-1,17,-3),(1,21,-2),'edge')
    part('Mandible',jaw,'Skull')

    for s,k in ((1,'.R'),(-1,'.L')):
        upper=Vox();B=upper.block
        B((-4,-4,-10),(4,4,3),'shoulder')
        B((-4,-3,2),(4,3,4),'mantle')
        B((-3,-3,-12),(4,4,-8),'pelt')
        B((3,-3,-4),(4,3,2),'mantle')
        part('Upper'+k,upper,'Chest',flip=s<0)
        fore=Vox();B=fore.block
        B((-3,-3,-10),(3,3,2),'arm')
        B((-3,-3,-4),(4,3,1),'pelt')
        B((-3,-3,-13),(3,3,-8),'ink')
        part('Fore'+k,fore,'Upper'+k,flip=s<0)
        palm=Vox(.5);B=palm.block
        B((-7,-4,-5),(7,6,2),'ink')
        B((-7,1,-6),(7,6,-3),'claw')
        B((-6,-4,1),(6,3,3),'arm')
        part('Palm'+k,palm,'Fore'+k,flip=s<0)
        fingers=Vox(.5);B=fingers.block
        # Four broad squared-off digits with stepped tips and visible slots.
        for j,(x,y) in enumerate([(-7,13),(-2,18),(3,17),(8,14)]):
            B((x-2,0,-4),(x+1,y-6,0),'ink')
            B((x-2,y-6,-6),(x+1,y-3,-1),'claw')
            B((x-2,y-3,-6),(x+1,y,-3),'claw')
        part('Digits'+k,fingers,'Palm'+k,flip=s<0)
        thigh=Vox();B=thigh.block
        B((-2,-3,-5),(3,3,2),'pelt')
        B((-2,-2,-8),(2,2,-3),'arm')
        part('Thigh'+k,thigh,'Chest',flip=s<0)
        leg=Vox(.5);B=leg.block
        B((-3,-3,-15),(3,3,3),'ink')
        B((-3,-3,-4),(4,4,1),'arm')
        part('Hock'+k,leg,'Thigh'+k,flip=s<0)
        foot=Vox(.5);B=foot.block
        B((-3,-3,-4),(3,6,2),'ink')
        B((-3,6,-4),(3,8,-1),'claw')
        part('Foot'+k,foot,'Hock'+k,flip=s<0)
    return root,objects,verts,parents
