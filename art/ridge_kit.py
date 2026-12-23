"""Export self-contained blocks in the same local convention as the obstacle kit."""
import bpy,sys,json,math,struct,zipfile
from pathlib import Path
from mathutils import Matrix,Vector
src=Path(__file__).resolve().parent
sys.path.insert(0,str(src))
from trap_materials import fill
from ridge_layout import geometry
from collections import defaultdict
assert bpy.app.background and bpy.context.scene.get('ridge_preview')
s=bpy.context.scene
out=src.parent/'output'
root=out/'ridge'
dest=root/'modules'
dest.mkdir(exist_ok=True,parents=True)
spec=json.loads(s['layout_spec'])
assert spec['side']==1 and spec['edge']==-1 and spec['fork']
blocks=defaultdict(list)
geometry(spec,lambda name,p,d,m:blocks[name].append((p,d,m)))
manifest={}
def export(label,mesh,info,turn=False,mirror=False):
    temp=mesh.copy()
    if turn:temp.transform(Matrix.Rotation(math.pi*.5,4,'Z'))
    if mirror:
        temp.transform(Matrix.Scale(-1,4,(1,0,0)))
        temp.flip_normals()
    temp.update()
    o=bpy.data.objects.new(label,temp)
    s.collection.objects.link(o)
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active=o
    path=dest/(label+'.glb')
    bpy.ops.export_scene.gltf(filepath=str(path),use_selection=True,export_animations=False,
        export_current_frame=True,export_yup=True,export_cameras=False,export_lights=False)
    b=path.read_bytes()
    assert b[:4]==b'glTF' and struct.unpack_from('<I',b,8)[0]==len(b)
    d=json.loads(b[20:20+struct.unpack_from('<I',b,12)[0]])
    assert len(d['meshes'])==1 and len(d['images'])>0 and all('bufferView' in im for im in d['images'])
    manifest[label]=dict(info=info,local_bounds=[[round(fn(v.co[i] for v in temp.vertices),3) for i in range(3)] for fn in (min,max)])
    bpy.data.objects.remove(o,do_unlink=True)
    bpy.data.meshes.remove(temp)
def mesh(k):return s.objects['Ridge.'+k].data
export('T-Junction',mesh('Junction'),'丁字路口，中心为原点，外沿宽五格')
for side,mirror in [('Left',True),('Right',False)]:
    export('Corner-'+side,mesh('CornerSample'),'直角转弯，原点在转角中心',mirror=mirror)
    export('Half-'+side,mesh('Edge'),'仅保留命名侧通路，从入口中线开始，长六格',True,not mirror)
export('Rock-Landing',mesh('Ridge'),'窄岩台，从入口中线开始，长六格',True)
gap=bpy.data.meshes.new('Gap')
cy=spec['jt']-spec['before']
rows=[((x,y-cy,z),d,m) for (x,y,z),d,m in blocks['Takeoff']+blocks['Landing'] if abs(y-cy)<4]
fill(gap,rows)
export('Bridge-Gap',gap,'断口中点为原点，前后三格石桥，中间空两格')
for ore in ('Gold','Iron','Emerald','Diamond'):
    export(ore,bpy.data.meshes['Pickup / '+ore],'拾取物，原点在模型中心')
manifest_path=dest/'modules.json'
manifest_path.write_text(json.dumps(manifest,indent=2,ensure_ascii=False)+'\n',encoding='utf8')
# Each file must also round-trip through an independent importer.
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
for k,entry in manifest.items():
    bpy.ops.import_scene.gltf(filepath=str(dest/(k+'.glb')))
    o=next(o for o in bpy.context.selected_objects if o.type=='MESH')
    coords=[o.matrix_world@v.co for v in o.data.vertices]
    actual=[[fn(v[i] for v in coords) for i in range(3)] for fn in (min,max)]
    assert max(abs(a-b) for l,r in zip(actual,entry['local_bounds']) for a,b in zip(l,r))<.001
    print('VERIFIED',k,entry['local_bounds'],flush=True)
with zipfile.ZipFile(root/'Ridge-Kit.zip','w',zipfile.ZIP_DEFLATED) as z:
    for k in manifest:z.write(dest/(k+'.glb'),k+'.glb')
    z.write(out/'redstone'/'Slide.glb','Slide.glb')
    z.write(root/'layout.json','layout.json')
    z.write(src/'ridge_layout.py','ridge_layout.py')
    z.write(manifest_path,'modules.json')
    z.writestr('说明.md','''# 云桥 · 路段与矿物\n\n模型使用米制，一格一米。Blender 中 +Y 为前方，+Z 向上。导出为 GLB 后 −Z 为前方，+Y 向上。每个模型包含像素材质。\n\n丁字口和转角的中心点在桥面上。半边断桥与岩台的原点放在入口中线，Half-Left 保留左侧，Half-Right 保留右侧。Bridge-Gap 中点为断口中心，前后三格桥面已包含在内。Slide 带一段两秒长的倒挂活塞动画，须另放在完整的五格宽桥面上。矿物模型是独立静态物件，跟拍工程中做了旋转和拾取表现。\n\nmodules.json 包含 Blender 坐标系下的局部包围盒。layout.json 是跟拍工程选用的种子参数。ridge_layout.py 提供路段几何生成示例，外部调用 description(seed) 生成参数，再把参数和方块输出函数传给 geometry。演示指定了要展示的动作种类，路段长度、岔路、缺边方向和间距由种子决定。游戏操作与实时碰撞未包含在此资产包。\n''')
