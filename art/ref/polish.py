import bpy
s=bpy.context.window.scene
assert s.get('ref_study')
for m in {x for o in s.objects if o.type=='MESH' for x in o.data.materials}:
    nt=m.node_tree
    for nd in list(nt.nodes):
        if nd.type!='BSDF_DIFFUSE': continue
        def light_adjust(color):
            mul=nt.nodes.new('ShaderNodeMixRGB')
            mul.location=(-420,35)
            enum(mul,'blend_type','MULTIPLY')
            mul.inputs[0].default_value=1.
            mul.inputs[2].default_value=(*color,1.)
            nt.links.new(nd.inputs[0].links[0].from_socket,mul.inputs[1])
            nt.links.new(mul.outputs[0],nd.inputs[0])
            return mul
        key=m.name.split(' / ')[-1].split('.')[0]
        if key=='wall':
            mul=light_adjust((.66,.69,.76))
            uv=nt.nodes.new('ShaderNodeTexCoord')
            uv.location=(-1070,-390)
            xyz=nt.nodes.new('ShaderNodeSeparateXYZ')
            xyz.location=(-870,-390)
            r=nt.nodes.new('ShaderNodeMapRange')
            r.location=(-640,-365)
            r.inputs[1].default_value=.0
            r.inputs[2].default_value=.87
            r.inputs[3].default_value=.93
            r.inputs[4].default_value=.04
            nt.links.new(uv.outputs['UV'],xyz.inputs[0])
            nt.links.new(xyz.outputs[0],r.inputs[0])
            nt.links.new(r.outputs[0],mul.inputs[0])
        if key=='moss':light_adjust((.93,.97,.83))
        if key=='snow':light_adjust((1.23,1.23,1.24))
        if key=='birch':light_adjust((1.1,1.04,.91))
        if key=='spruce':light_adjust((.82,1.06,.79))
        if key=='leaves':light_adjust((1.06,1.14,.74))
        if key=='brick':light_adjust((.94,.935,.935))
        if key=='fence':light_adjust((.88,.86,.78))
        if key=='darkbrick':light_adjust((.72,.73,.79))
        if key=='rock':light_adjust((.86,.89,.93))
        if key=='grass_side':light_adjust((1.14,1.02,.93))
print('Fine colour pass',s.name)
