"""Create a labelled movement study, a clean course capture and a portable asset bundle."""
import json, subprocess, sys, zipfile
from pathlib import Path

out=Path(__file__).resolve().parents[1]/'output'
preview=out/'preview'
player,stage=out/'player',out/'traps'
def timecode(t):
    t=round(100*t)
    return '0:%02d:%02d.%02d'%(t//6000,t//100%60,t%100)
def encode(seq,path,filters):
    subprocess.run(['ffmpeg','-loglevel','error','-y','-framerate','30','-start_number','1',
        '-i',seq+'-video/%04d.png',*filters,'-c:v','libx264','-crf','16','-preset','fast',
        '-pix_fmt','yuv420p','-movflags','+faststart',str(path)],check=True,cwd=preview)

def clips():
    takes=json.loads((player/'clips.json').read_text(encoding='utf8'))
    names=['奔跑','起跳落地','滑铲起身','左移','右移','左转','右转','绊倒回稳','踏空坠落','被追上']
    headers=r"""[Script Info]
ScriptType: v4.00+
PlayResX: 960
PlayResY: 864
ScaledBorderAndShadow: yes
[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Title,Microsoft YaHei,36,&H00FCFCFC,&H00FFFFFF,&H45241913,&H50241913,-1,0,0,0,100,100,1,0,1,0,0,7,0,0,0,1
Style: Tag,Microsoft YaHei,22,&H0096DEFF,&H00FFFFFF,&H00343434,&H30000000,-1,0,0,0,100,100,1,0,1,0,0,7,0,0,0,1
[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    events=[]
    def label(a,b,layer,style,text):
        events.append('Dialogue: %d,%s,%s,%s,,0,0,0,,%s'%(layer,timecode(a),timecode(b),style,text))
    for slow in [False,True]:
        for i,(start,end) in enumerate(takes.values()):
            if slow and i<3:continue
            def at(f):
                sample=f//2
                return ((sample-68)*2+213 if slow else sample)/30
            a,b=at(start),at(end+1)
            label(a,b,0,'Title',r'{\an7\pos(28,28)\p1\bord0\shad0\1c&H271A0D&\1a&H25&}m 0 0 l 199 0 199 97 0 97{\p0}')
            label(a,b,1,'Tag',r'{\pos(46,40)}'+('%02d    '%(i+1))+('半速回放' if slow else '常速演示'))
            label(a,b,1,'Title',r'{\pos(44,69)}'+names[i])
    (preview/'player.ass').write_text(headers+'\n'.join(events)+'\n',encoding='utf8')
    chain='[0:v]split[main][replay];[replay]trim=start_frame=68,setpts=2*(PTS-STARTPTS),fps=30[slow];[main][slow]concat=n=2:v=1:a=0,ass=player.ass[film]'
    encode('player',player/'Classic-Actions.mp4',['-filter_complex',chain,'-map','[film]'])

def course():
    encode('stage',stage/'Crossing-Actions.mp4',[])
    subprocess.run(['ffmpeg','-loglevel','error','-y','-framerate','30','-start_number','1',
        '-i','stage-video/%04d.png','-vf',r"select='eq(n,32)+eq(n,94)+eq(n,151)+eq(n,211)',scale=648:-2,tile=2x2:padding=4:color=0x172233",
        '-frames:v','1','-q:v','2',str(stage/'Crossing-Overview.jpg')],cwd=preview,check=True)
def bundle():
    with zipfile.ZipFile(out/'Crossing-Assets.zip','w',compression=zipfile.ZIP_DEFLATED) as z:
        for p in [player/'Classic-Actions.glb',player/'clips.json',stage/'Jump.glb',stage/'Slide.glb',stage/'Piston.glb',stage/'Collapse.glb',stage/'使用说明.md']:
            z.write(p,p.relative_to(out))
def redstone_pack():
    rs=out/'redstone'
    with zipfile.ZipFile(rs/'Redstone-Kit.zip','w',compression=zipfile.ZIP_DEFLATED) as z:
        for name in ('Jump.glb','Slide.glb','Piston.glb','Collapse.glb','使用说明.md'):
            z.write(rs/name,name)
if __name__=='__main__':
    for job in sys.argv[1:]:
        {'player':clips,'stage':course,'bundle':bundle,'redstone-pack':redstone_pack,
         'redstone':lambda:encode('redstone',out/'redstone'/'Crossing-Actions.mp4',[])}[job]()
