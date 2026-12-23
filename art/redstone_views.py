"""Still views for checking piston silhouettes independently from the runner."""
from pathlib import Path
from mathutils import Vector
import sys,ast,bpy
src=Path(__file__).resolve().parent
sys.path.insert(0,str(src))
from trap_materials import fill
from preview_animation import config
s=bpy.context.scene
assert bpy.app.background and s.get('redstone_course')
dest=src.parent/'output'/'redstone'
preview='test' in sys.argv
config(s,5 if preview else 16)
cam=s.camera
cam.animation_data_clear()
cam.data.animation_data_clear()
for o in s.objects:
    if o.name.startswith('Classic  /  '):o.hide_render=True
s.render.resolution_percentage=50 if preview else 100
def photo(name,f,eye,focus,lens=35,size=(1152,720)):
    s.frame_set(f)
    cam.location=eye
    cam.rotation_euler=(Vector(focus)-Vector(eye)).to_track_quat('-Z','Y').to_euler()
    cam.data.lens=lens
    s.render.resolution_x,s.render.resolution_y=size
    s.render.filepath=str(dest.parent/'preview'/('rs-'+name+'.png') if preview else dest/(name+'.png'))
    bpy.ops.render.render(write_still=True,scene=s.name)
photo('Ceiling',180,(-1.19,-1.43,1.80),(0,5.50,2.00),33)
photo('Side',295,(-2.15,12.12,2.26),(.94,16.41,.86),38)
photo('Trapdoors',401,(3.85,23.4,4.25),(0,28,-.1),39)
for o in s.objects:
    if o.name.startswith(('Slide.','Piston.','Collapse.')):o.hide_render=True
photo('Floor',59,(0,-10.65,1.66),(0,-5.5,.54),32,(1200,864))
# Reference-only pickup arc using our project's original pixel ingot design.
ingot=next(ast.literal_eval(n.value) for n in ast.parse((src/'loot.py').read_text(encoding='utf8')).body
           if isinstance(n,ast.Assign) and getattr(n.targets[0],'id',None)=='ingot')
rows=[]
unit=.038
for i,row in enumerate(ingot):
    j=0
    while j<len(row):
        k=j+1
        while k<len(row) and row[k]==row[j]:k+=1
        if row[j]!=' ':
            ix='#bmlhw'.index(row[j])
            rows.append(((((j+k)-len(row))/2*unit,0,((len(ingot)-1)/2-i)*unit),
                        ((k-j)*unit,(2.0+ix*.055)*unit,unit),
                        '#'+['63381a','a46419','d89528','f8c245','ffe481','fffae8'][ix]))
        j=k
me=bpy.data.meshes.new('Gold ingot')
fill(me,rows)
for m in me.materials:
    sh=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    tex=next(n for n in m.node_tree.nodes if n.type=='TEX_IMAGE')
    m.node_tree.links.new(tex.outputs['Color'],sh.inputs['Emission Color'])
    sh.inputs['Emission Strength'].default_value=.31
for i,(d,z,angle) in enumerate([(-2.25,.45,.45),(-1.48,.86,-.32),(-.85,1.36,.46),(-.07,1.87,-.27),
                                 (.80,1.61,-1.09),(1.6,1.05,.31),(2.5,.62,-.61),(4,.49,.5),(5.5,.49,1.07),(7,.49,.26),(8.5,.49,-.91)]):
    o=bpy.data.objects.new('Gold '+str(i),me)
    s.collection.objects.link(o)
    o.location=(0,-5.5+d,z)
    o.rotation_euler=(-.17,.12 if i%2 else -.1,angle)
photo('Bridge-Study',59,(0,-10.65,1.66),(0,-5.5,.54),32,(1200,864))
