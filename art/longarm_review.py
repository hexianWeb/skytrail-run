"""Measure view frustum, world ground contact and pose continuity over the whole take."""
import bpy, numpy as np,sys
from mathutils import Vector
from math import degrees
assert bpy.app.background
s=bpy.context.scene
rig=[o for o in s.objects if o.name.startswith('Longarm.') and o.type=='MESH']
V={o:np.asarray([(*v.co,1) for v in o.data.vertices]).T for o in rig}
P=np.array(s.camera.calc_matrix_camera(bpy.context.evaluated_depsgraph_get(),x=s.render.resolution_x,y=s.render.resolution_y))@np.array(s.camera.matrix_world.inverted())
low=[(1.0,0)]*4
prev={};rots={};deltas={};ground=[];poses={}
for f in range(1,282):
    s.frame_set(f);floor=10
    for o in rig:
        m=o.matrix_world
        pts=np.asarray(m)@V[o]
        floor=min(floor,pts[2].min())
        n=P@pts
        x,y=n[:2]/n[3]
        low=[min(t,(float(e),f)) for t,e in zip(low,(1+x.min(),1-x.max(),1+y.min(),1-y.max()))]
        if f>1:
            r=degrees(m.to_quaternion().rotation_difference(prev[o].to_quaternion()).angle)
            rots[o.name]=max(rots.get(o.name,(0,0)),(min(r,360-r),f))
            deltas[o.name]=max(deltas.get(o.name,(0,0)),((m.translation-prev[o].translation).length,f))
        prev[o]=m.copy()
        if f in [1,281]:poses[f,o]=m.copy()
    ground.append(floor)
print('view margin',low)
print('fastest rotation',sorted(rots.items(),key=lambda kv: -kv[1][0])[:6])
print('fastest displacement',sorted(deltas.items(),key=lambda kv: -kv[1][0])[:6])
print('floor',min(ground),'air',max(ground),'airborne',sum(t>.02 for t in ground))
print('loop seam',max(abs(poses[1,o][i][j]-poses[281,o][i][j]) for i in range(4) for j in range(4) for o in rig))
