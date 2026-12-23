"""Original nearest-neighbour block surfaces, designed around the supplied bridge frame."""
import bpy, numpy as np, struct,zlib
from trap_materials import base

def register():
    rng=np.random.default_rng(9265)
    path=base/'redstone'
    path.mkdir(exist_ok=True)
    def rgb(code):
        return np.array([int(code[i:i+2],16) for i in (0,2,4)],float)
    def plate(w,h,code,noise):
        return rgb(code)+rng.integers(-noise,noise+1,(h,w,1))
    def store(name,a):
        # Array row zero is the top of the image.
        a=np.ascontiguousarray(np.clip(a,0,255),dtype='uint8')
        def seg(tag,d):return struct.pack('>I',len(d))+tag+d+struct.pack('>I',zlib.crc32(tag+d))
        f=path/(name+'.png')
        data=b''.join(b'\0'+row.tobytes() for row in a)
        f.write_bytes(b'\x89PNG\r\n\x1a\n'+seg(b'IHDR',struct.pack('>IIBBBBB',a.shape[1],a.shape[0],8,2,0,0,0))+seg(b'IDAT',zlib.compress(data))+seg(b'IEND',b''))
        im=bpy.data.images.load(str(f))
        im.name='Trail tile • rs_'+name
        im.pack()
    def directional(name,a):
        store(name+'U',a)
        store(name+'D',a[::-1])
        store(name+'L',np.rot90(a))
    # Large plank face, two iron binding strips and blocky corner tacks.
    face=plate(16,16,'dbaa58',10)
    for j in range(0,16,4):
        face[j]+=28
        face[j+3]-=42
        for i in range(3):
            x=int(rng.integers(0,12))
            face[j+1+i%2,x:x+4]+=rng.integers(-22,20)
    face[:,0]-=17;face[:,-1]-=21
    for x in (2,12):
        face[:,x:x+2]=plate(2,16,'c2c0ab',11)
        face[:,x]+=26
        face[:,x+1]-=16
        for y in (1,7,13):
            face[y:y+2,x:x+2]=rgb('717063')
            face[y,x]=rgb('fbf8e2')
    store('face',face)
    inner=face*.68
    inner[4:12,4:12]*=.78
    inner[6:10,6:10]*=.43
    store('underside',inner)
    sticky=face.copy()
    sticky[1:-1,1:-1]=plate(14,14,'7fb54a',21)
    for i in (2,6,10):sticky[2:4,i:i+2]+=44
    sticky[11:14,2:14]-=20
    store('grip',sticky)
    edge=plate(16,4,'cd984e',12)
    edge[0]+=28;edge[3]-=37
    for x in (2,12):
        edge[:,x:x+2]=face[2:6,x:x+2]
        edge[0,x:x+2]+=23
        edge[-1,x:x+2]-=22
    directional('rim',edge)
    edge[0]=plate(16,1,'86b859',16)[0]
    directional('sticky',edge)
    arm=plate(4,16,'986539',10)
    arm[:,0]+=17;arm[:,-1]-=23;arm[0]-=18
    directional('rod',arm)
    # A tiled stone housing with an inset shadowed well and a narrow oak lip.
    stone=plate(16,16,'555657',9)
    for j in range(4):
        shift=2*(j%2)
        for x in range(-shift,16,4):
            c=rgb('797c7b')+rng.integers(-16,17)
            for r in range(4):
                for k in range(4):
                    if not 0<=x+k<16 or (r==3 and k<3) or (k==3 and r>=2):continue
                    stone[j*4+r,x+k]=c+int(rng.integers(-12,13))+(19 if r==0 else 0)
    store('stone',stone)
    well=stone*.78
    well[3:13,3:13]*=.66
    well[5:11,5:11]*=.48
    store('well',well)
    casing=stone[:12].copy()
    casing[0:2]=plate(16,2,'79532e',13)
    casing[0]-=24
    casing[2]=rgb('3c332e')
    for x in (2,12):
        casing[:2,x:x+2]=rgb('898778')
        casing[2:4,x:x+2]*=.75
    casing[-1]*=.73
    directional('case',casing)
    # A four-cell lamp. Its two texture states are swapped by nested cube shells.
    for state in (0,1):
        lamp=plate(16,16,'38211c',8)
        for row in (1,9):
            for col in (1,9):
                l=plate(6,6,'f8b43e' if state else '723a20',12)
                l[1:5,1:5]=plate(4,4,'ffe492' if state else '97522a',10)
                l[2:4,2:4]=rgb('fff2c0' if state else '63381c')
                for a in (0,5):
                    for b in (0,5):l[a,b]=rgb('703013' if state else '472711')
                lamp[row:row+6,col:col+6]=l
        store('litlamp' if state else 'lamp',lamp)
    for n,c in [('litdust','f10e08'),('dust','621510'),('littip','ff932a'),('litcore','ff2711'),('ember','7c1910'),('handle','805126'),
                ('oak','a5793d'),('darkoak','714726'),('edge','c29754'),('peg','443126')]:
        store(n,plate(4,4,c,11))
