"""Bake discrete, inclusive 60 Hz takes into a background copy of Classic-Motion."""
import json
import sys
from math import radians, pi, sin
from pathlib import Path
import bpy
import numpy as np
from mathutils import Euler, Matrix, Quaternion, Vector

scene = bpy.context.scene
assert bpy.app.background and scene.get('classic_motion')
assert Path(bpy.data.filepath).name == 'Classic-Motion.blend'
base = Path(__file__).resolve().parents[1] / 'output'
out = base / 'player'
dev = base / 'preview' / 'player-dev'
for d in (out, dev):
    d.mkdir(exist_ok=True, parents=True)
clips = dict(Run=[1,29], Jump=[30,87], Slide=[88,136],
             DodgeL=[137,167], DodgeR=[168,198], TurnL=[199,229], TurnR=[230,260],
             Stumble=[261,316], Fall=[317,370], Caught=[371,426])
prefix = 'Classic  /  '
rig = {o.name[len(prefix):]:o for o in scene.objects if o.name.startswith(prefix)}
root = rig.pop('Hips')
assert len(rig) == 10 and not root.parent
parent = {k:o.parent.name[len(prefix):] for k,o in rig.items()}
verts = {k:np.array([(*v.co, 1.) for v in o.data.vertices]) for k,o in rig.items()}
archive = {}
for f in range(198):
    scene.frame_set(f)
    archive[f] = ({k:o.rotation_quaternion.copy() for k,o in rig.items()}, root.location.z)
for obj in [root, *rig.values()]:
    obj.animation_data_clear()
root.rotation_mode = next(i.identifier for i in root.bl_rna.properties['rotation_mode'].enum_items if i.identifier=='QUATERNION')
scene.timeline_markers.clear()
scene.name = 'Classic  •  动作库'
scene['classic_actions'] = True
scene['clips'] = json.dumps(clips)
scene.frame_start, scene.frame_end = 1, 426
scene.render.fps, scene.render.fps_base = 60, 1
cam = scene.camera
cam_rest = cam.location.copy()
ground = scene.objects['Soft ground']
edge = max(v.co.y for v in ground.data.vertices)
assert all(im.packed_file for im in bpy.data.images if im.source == 'FILE')


def ease(x):
    x = max(0., min(1., x))
    return x*x*(3-2*x)


def pulse(t,a,b,c,d):
    return ease((t-a)/(b-a))*ease((d-t)/(d-c))


def spline(rows,t):
    """Monotone cubic through the keyed poses, avoiding heel and elbow overshoot."""
    grid = np.array(rows, dtype=float)
    x, values = grid[:,0], grid[:,1:]
    delta = np.diff(values,axis=0)/np.diff(x)[:,None]
    tangents = np.zeros_like(values)
    prod = delta[1:]*delta[:-1]
    total = delta[1:]+delta[:-1]
    tangents[1:-1] = np.where(prod>0, 2*prod/np.where(total==0,1,total), 0.)
    i = int(np.clip(np.searchsorted(x,t)-1, 0, len(x)-2))
    length = x[i+1]-x[i]
    u = np.clip((t-x[i])/length,0.,1.)
    return (1-u)**2*((1+2*u)*values[i]+u*length*tangents[i]) + u*u*((3-2*u)*values[i+1]-(1-u)*length*tangents[i+1])


def q(x=0,y=0,z=0):
    return Euler(tuple(radians(v) for v in (x,y,z))).to_quaternion()


def world_pose(local):
    world = {'Hips':Quaternion()}
    for k in rig:
        world[k] = world[parent[k]] @ local[k]
    return world


def build(v):
    # Absolute pitch, bank and yaw for torso and face. For each leg the pitch
    # of thigh and calf are absolute, as are upper arm and forearm elevations.
    tilt, lean, twist, gaze, look, ar, br, sr, al, bl, sl, ur, vr, dr, ul, vl, dl = v
    w = {'Hips':Quaternion(), 'Coat':q(tilt,lean,twist), 'Face':q(gaze,.39*lean,look)}
    for s,side,thigh,shin,spread,swing,elbow,abduction in (
            (1,'R',ar,br,sr,ur,vr,dr),(-1,'L',al,bl,sl,ul,vl,dl)):
        w['Thigh.'+side] = q(0,spread,-s*3) @ q(thigh)
        w['Shin.'+side] = q(0,spread,-s*3) @ q(shin)
        w['Sleeve.'+side] = q(swing,0,.62*twist) @ q(0,-s*abduction)
        w['Glove.'+side] = q(elbow,0,.50*twist) @ q(0,-s*abduction*.46)
    return {k:w[parent[k]].inverted()@w[k] for k in rig}


def height(rot):
    transforms = {'Hips':Matrix.Identity(4)}
    low = 0.
    for key,o in rig.items():
        m = transforms[key] = transforms[parent[key]] @ Matrix.Translation(o.location) @ rot[key].to_matrix().to_4x4()
        low = min(low, (verts[key]@np.array(m[2])).min())
    return .001-low


def reflect(rot):
    result = {}
    for k in rig:
        src = k[:-1]+('L' if k.endswith('R') else 'R') if k[-2: ] in ('.L','.R') else k
        w,x,y,z = rot[src]
        result[k] = Quaternion((w,x,-y,-z))
    return result


# Source pose units: time | spine pitch, bank, twist | gaze pitch, twist |
# right thigh, calf, bank | left thigh, calf, bank | right and left arm triplets.
dodge = [
 [0, -15, 2,9,-5,0, -30,-95,-2, 33,11,2, 45,121,10, -52,-2,13],
 [4, -24,12,8,-6,-12, 13,-93,-12, 41,-38,10, 22,85,17, -45,12,24],
 [9, -20,22,-7,-5,-17, 53,-30,-22, -3,-17,26, -28,42,27, 1,74,34],
 [13,-13,18,-14,-3,-12, 62,14,-26, -22,-57,35, -53,4,39, 36,105,21],
 [17,-12,8,-11,-3,-5, 35,11,-31, -16,-91,34, -48,12,47, 49,115,18],
 [21,-21,-4,-6,-6,3, 30,-26,-13, 14,-95,15, -23,31,33, 31,107,20],
 [25,-16,-6,3,-4,3, 1,-31,0, 45,-39,6, 3,65,18, 0,70,18],
 [30,-14,1,8,-4,1, -25,-99,-2, 34,8,2, 42,120,13, -47,2,14]]

stumble = [
 [0,-15,0,-10,-4,0, 33,11,-2,-32,-94,2, -52,-2,12, 44,123,13],
 [5,-12,3,-7,-12,7, 27,-26,-3,-16,-90,5, -49,3,16, 39,105,16],
 [9,-29,6,-16,-23,-3, 42,-83,-8,27,-68,8, -74,-32,32, 19,58,40],
 [14,-52,14,-22,-41,-9, -4,-121,-15,49,-12,16, -55,-23,61, 39,69,57],
 [19,-58,11,-4,-36,2, -31,-111,-9,54,-43,11, 34,63,55, 71,86,39],
 [23,-47,-5,14,-22,7, 19,-81,-8,18,-27,4, 70,109,37, 57,89,58],
 [28,-33,-13,17,-8,4, 58,12,-13,-13,-92,9, 35,91,29, 10,47,66],
 [32,-38,-11,2,-14,-5, 45,-42,-11,12,-91,9, -2,64,21, -37,26,52],
 [38,-21,-2,-9,-12,-4, -7,-52,-3,50,7,8, 18,98,18,-30,27,35],
 [43,-13,6,7,-3,2, -28,-99,-2,31,-16,4, 46,125,17,-48,5,22],
 [48,-12,1,3,-1,0, 24,-83,-6,-5,-41,5, 18,97,20,-14,54,19],
 [55,-13,0,-10,-3,0, 44,12,-1,-32,-82,2, -48,6,12,36,112,13]]

fall = [
 [0,-15,0,-10,-4,0, 33,11,-2,-32,-94,2, -52,-2,12,44,123,13],
 [6,-19,4,-6,-16,-4, 28,6,-7,-25,-114,4, -49,12,21, 47,115,17],
 [11,-34,6,4,-32,1, 9,-13,-5,16,-90,14, -8,58,42,65,118,32],
 [16,-43,10,13,-41,5, -9,-29,-5,36,-49,24, 49,92,32,95,132,21],
 [21,-39,9,6,-27,3, -22,-74,-9,24,-19,24, 92,116,18,111,130,17],
 [29,-23,-4,-10,-9,-3, -8,-86,-16,-11,-38,11, 117,128,23,130,148,20],
 [39,-16,-10,-15,4,-8, 31,-18,-18,-29,-83,9, 132,156,35,108,139,31],
 [48,-30,-5,0,-8,-4, 12,-44,-12,-11,-65,13, 112,148,44,134,146,25],
 [53,-34,2,6,-19,0, -6,-55,-7,26,-12,21, 99,135,40,124,145,29]]

caught = [
 [0,-15,0,-10,-4,0, 33,11,-2,-32,-94,2, -52,-2,12,44,123,13],
 [6,-17,5,8,-8,30, 5,-32,-4,3,-107,4, -30,38,21, 24,80,21],
 [12,4,8,23,8,64, -12,-61,-7,48,-11,12, 13,81,38, 52,115,31],
 [17,18,10,17,13,48, -2,-89,-15,51,17,17, 51,102,54, 84,132,42],
 [22,5,14,11,-5,14, 25,-92,-19,75,8,17, 64,121,47, 42,117,39],
 [28,-25,9,-4,-24,3, 14,-99,-14,83,-11,15, 35,95,26, 26,110,29],
 [33,-44,3,-13,-55,-7, 4,-104,-11,83,-14,20, 9,92,17, 12,101,15],
 [39,-33,-4,-12,-48,-12, 8,-98,-16,80,-7,16, 7,105,14,18,124,17],
 [47,-29,-4,-9,-39,-7, 9,-96,-16,79,-6,16, 10,103,13,16,119,12],
 [55,-33,-3,-10,-45,-7, 6,-97,-16,80,-8,16, 8,99,12,13,114,13]]


def sample(label,t):
    if label in ('Run','Slide','Jump'):
        rot,h = archive[dict(Run=1, Jump=140, Slide=45)[label]+t]
        return rot,0,h,0
    if label.startswith('Turn'):
        rot, h = archive[1+(t+14)%28]
        w = world_pose(rot)
        body = ease((t-4)/21)
        angle = -90*body
        lean = 20*pulse(t,0,10,15,27)
        chest = -90*ease((t-2)/18) - angle
        eyes = -90*ease(t/16) - angle
        for k in rig:
            if k=='Coat':
                w[k] = q(-lean*.22,lean,chest)@w[k]
            elif k=='Face':
                w[k] = q(1,lean*.26,eyes)@w[k]
            elif k.startswith(('Glove.','Sleeve.')):
                sign = 1 if k.endswith('R') else -1
                w[k] = q(0,-sign*lean*(.36 if sign==1 else 1.36),chest*.68)@w[k]
            else:
                w[k] = q(0,lean*.45,0)@w[k]
        pose = {k:w[parent[k]].inverted()@w[k] for k in rig}
        h = height(pose)+max(0,h-height(rot))
        return (reflect(pose),0,h,-angle) if label=='TurnL' else (pose,0,h,angle)
    is_dodge = label.startswith('Dodge')
    keys = dodge if is_dodge else dict(Stumble=stumble,Fall=fall,Caught=caught)[label]
    values = spline(keys,t)
    rot = build(values)
    if label=='Caught':
        # Hold the forearms in front of the chest, then loosen the guard.
        curl = ease((t-22)/10)
        strength = pulse(t,23,33,35,47)
        world = world_pose(rot)
        for s,side in ((1,'R'),(-1,'L')):
            glove = 'Glove.'+side
            forearm = q(131+8*strength-4*s,0,values[2]) @ q(0,s*(33+4*strength))
            result = world['Sleeve.'+side].inverted()@forearm
            rot[glove] = rot[glove].slerp(result,curl)
    begin, end = (15,30) if is_dodge else (1,55)
    running,base_z = archive[1+(begin-1+t)%28]
    mix = ease(t/4)
    if is_dodge or label=='Stumble':
        mix *= ease((end-t)/6)
    rot = {k:running[k].slerp(rot[k],mix) for k in rig}
    h = height(rot)+(1-mix)*max(0.,base_z-height(running))
    if is_dodge:
        dx = 1.38*ease((t-2)/25)
        airtime = max(0.,1-((t-13.)/5.)**2)
        h += .113*airtime
        return (reflect(rot),-dx,h,0) if label=='DodgeL' else (rot,dx,h,0)
    if label=='Fall' and t>7:
        dt = (t-7)/60.
        h = height(build(spline(fall,7)))-.76*dt-4.905*dt*dt
    return rot,0,h,0


previous = {}
def bake(f,rot,x,z,angle,drop=0):
    root.location=(x,0,z)
    root.keyframe_insert(data_path='location',frame=f)
    for key,obj in [('Hips',root),*rig.items()]:
        locrot = q(0,0,angle) if key=='Hips' else rot[key].copy()
        if key in previous and previous[key].dot(locrot)<0:
            locrot.negate()
        previous[key] = locrot.copy()
        obj.rotation_quaternion = locrot
        obj.keyframe_insert(data_path='rotation_quaternion',frame=f)
    cam.location = cam_rest+Vector((x*.83,0,min(0.,z-.7) if drop else 0.))
    cam.keyframe_insert(data_path='location',frame=f)
    ground.location.y = 0 if not drop else 1.25 - drop*.116 - edge
    ground.keyframe_insert(data_path='location',frame=f)


bake(0,archive[0][0],0,archive[0][1],0)
for label,(a,b) in clips.items():
    scene.timeline_markers.new(label,frame=a)
    for f in range(a,b+1):
        bake(f,*sample(label,f-a),drop=(f-a+1 if label=='Fall' else 0))
    print('Take:',label,a,b)
for o in (root,*rig.values(),cam,ground):
    action=o.animation_data.action
    for layer in action.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                for fc in bag.fcurves:
                    for kp in fc.keyframe_points:
                        kp.interpolation='LINEAR'
scene.frame_set(1)
scene.render.filepath='//frames/Classic-Actions_'
scene.render.resolution_percentage=100
scene.render.resolution_x,scene.render.resolution_y = 960,864
bpy.context.preferences.filepaths.save_version=0
bpy.data.orphans_purge(do_recursive=True)
assert any(im.packed_file for im in bpy.data.images)
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Classic-Actions.blend'),compress=True)
(out/'clips.json').write_text(json.dumps(clips,indent=2)+'\n',encoding='utf-8')
if '--preview' in sys.argv:
    scene.render.engine='BLENDER_WORKBENCH'
    shade=scene.display.shading
    shade.light='STUDIO'
    shade.color_type='TEXTURE'
    shade.studio_light='paint.sl'
    shade.show_specular_highlight=False
    shade.show_shadows=False
    scene.render.resolution_x,scene.render.resolution_y=320,288
    for f in [149,185,211,245,275,282,332,351,389,405,426]:
        scene.frame_set(f)
        scene.render.filepath=str(dev/('pose-%03d.png'%f))
        bpy.ops.render.render(write_still=True)
