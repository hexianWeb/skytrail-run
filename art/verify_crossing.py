"""Background-only re-import test. Compare local transform matrices throughout each take."""
from pathlib import Path
import json,sys
import bpy, numpy as np
assert bpy.app.background
base=Path(__file__).resolve().parents[1]/'output'
red='redstone' in sys.argv
dest=base/('redstone' if red else 'traps')
lib=base/'player'
def verify(source,items):
    bpy.ops.wm.open_mainfile(filepath=str(source))
    scene=bpy.context.scene
    assert not [i.name for i in bpy.data.images if i.source=='FILE' and not i.packed_file and i.users]
    expected={}
    for glb,root,clips in items:
        obj=scene.objects[root]
        parts=[obj,*obj.children_recursive]
        for tag,(a,b) in clips.items():
            rows=[]
            for f in range(a,b+1):
                scene.frame_set(f)
                matrices=np.array([np.array(o.matrix_local) for o in parts])
                if glb.parent==dest:matrices[0,1,3]=0
                rows.append(matrices)
            expected[glb,tag]=[o.name for o in parts],np.asarray(rows)
    for glb,root,clips in items:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        scene=bpy.context.scene
        scene.render.fps=60
        bpy.ops.import_scene.gltf(filepath=str(glb))
        assert set(clips)=={a.name for a in bpy.data.actions}
        assert all(i.packed_file for i in bpy.data.images if i.source=='FILE')
        for tag in clips:
            keys,matrices=expected[glb,tag]
            obs=[scene.objects[n] for n in keys]
            act=bpy.data.actions[tag]
            for o in obs:
                if not o.animation_data:continue
                ad=o.animation_data
                ad.action=act
                ad.action_slot=next(slot for slot in act.slots if slot.identifier[2:]==o.name)
            err=0
            for f,wanted in enumerate(matrices,int(act.frame_range[0])):
                scene.frame_set(f)
                observed=np.asarray([np.array(o.matrix_local) for o in obs])
                err=max(err,float(np.max(abs(wanted-observed))))
            print('ROUNDTRIP',glb.name,tag,len(matrices),'max component delta',err,flush=True)
            assert err<.0001,(glb.name,tag,err)
verify(lib/'Classic-Actions.blend',[(lib/'Classic-Actions.glb','Classic  /  Hips',json.loads((lib/'clips.json').read_text()))])
verify(dest/'Crossing-Actions.blend',[(dest/(kind+'.glb'),kind+'.root',{kind:(i*120+1,min(481 if red else 480,i*120+121))}) for i,kind in enumerate(['Jump','Slide','Piston','Collapse'])])
