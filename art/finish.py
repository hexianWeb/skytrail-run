"""Final shot adjustments. Only touches the generated Skytrail scene."""
import bpy
from mathutils import Vector
def dress(s):
    if not s.get('skytrail.preview.v01') or s.get('art_pass'):return
    def get(start):return next(o for o in s.objects if o.name.startswith(start))
    for obj in s.objects:
        if obj.name.startswith('Loot'):
            idx=int(obj.name.split()[2])
            f=.72 if idx<=7 else .87
            obj.scale=(f,f,f)
            if idx==1:obj.location.x+=.24
            if idx==2:obj.location.x+=.25
            if idx==3:obj.location.x+=.21
            if idx==4:obj.location.x+=.115
            if idx in (3,4):obj.location.z+=.059
            obj.visible_shadow=True
    get('Sky • 02').location.x+=6
    get('Sky • 05').location.x-=14
    get('Sky • 01').location.x+=3
    get('Sky • 06').location.z+=2.55
    sky=next(n for n in s.world.node_tree.nodes if n.type=='MAP_RANGE')
    sky.inputs[2].default_value=.245
    used={mat for o in s.objects if o.type=='MESH' for mat in o.data.materials}
    for m in used:
        for nd in m.node_tree.nodes:
            if nd.type=='MAP_RANGE':
                nd.inputs[1].default_value=15
                nd.inputs[2].default_value=150
                nd.inputs[4].default_value=.56
    side=get('02 • 桥外')
    side.location=(-7.4,-6.2,5.75)
    side.rotation_euler=(Vector((0,3.7,.65))-side.location).to_track_quat('-Z','Y').to_euler()
    side.data.lens=32
    front=get('03 • 人物')
    front.location=(-1.92,3.48,1.68)
    front.rotation_euler=(Vector((0,.04,.99))-front.location).to_track_quat('-Z','Y').to_euler()
    front.data.lens=55
    s.cycles.preview_samples=8
    s.cycles.use_preview_denoising=True
    s['art_pass']=1
    bpy.context.view_layer.update()
dress(bpy.context.window.scene)
