"""Small, layered, individually editable pickup meshes."""
import math
from mathutils import Matrix,Vector,Euler
ingot=[
    '    ########   ',
    '   #hhhwwhhl#  ',
    '  #hwllllllmm# ',
    ' #hlllllllmmb# ',
    ' #wllllllmmbb# ',
    '#hhhhhhhhmbb#  ',
    '#llmmmmmmmb#   ',
    ' #bbbbbbbb#    ',
    '  ########     ']
gem=[
    '    #####    ',
    '   #hwwhl#   ',
    '  #hwllmmb#  ',
    ' #hw#hhh#mb# ',
    ' #hlhwwlmbb# ',
    ' #hllwllmbb# ',
    ' #llhlllmbb# ',
    ' #llhlmmbbb# ',
    ' #lmhmmmbbb# ',
    ' #lm#mmm#bb# ',
    '  #mmmmbbb#  ',
    '   #lmmmb#   ',
    '    #####    ']
cut=[
    '   ########   ',
    '  #hwhllhhm#  ',
    ' #whlwwhhlmm# ',
    '#hhhlhhllmmmb#',
    '#mmhlhllmllbb#',
    ' #mmllllllbb# ',
    '  #mmlhhlbb#  ',
    '   #mmlmbb#   ',
    '    #mlbb#    ',
    '     #bb#     ',
    '      ##      ']
styles={
    'Auric':(ingot,['783714','ce6815','fba617','ffda45','fff181','ffffe6']),
    'Silver':(ingot,['324565','5a7391','8eabc2','c1d8e5','f6fbff','ffffff']),
    'Jade':(gem,['073e38','008355','06c47b','26ef93','94fec4','e7fff3']),
    'Frost':(cut,['10517e','0a8ab7','08c4d7','49e8ee','a4f8ff','ffffff'])}
def ore(n,kind,pos,angle,scale=1):
    bitmap,colors=styles[kind]
    q='Loot • %02d   %s'%(n,kind)
    matrix=Matrix.Translation(pos)@Euler((-.3,-.14 if n%2 else .09,angle)).to_matrix().to_4x4()
    unit=.055*scale
    for i,line in enumerate(bitmap):
        j=0
        while j<len(line):
            t=line[j]
            k=j+1
            while k<len(line) and t==line[k]:k+=1
            if t!=' ':
                ix='#bmlhw'.index(t)
                depth=(3.25+.25*ix)*unit
                cube(q,(((j+k)-len(line))*.5*unit,0,(len(bitmap)*.5-.5-i)*unit),((k-j)*unit,depth,unit),'#'+colors[ix],matrix=matrix,glow=[.06,.18,.3,.43,.62,1.0][ix])
            j=k
    if n in (1,4,10,11):
        for x,z,f in ((-.41,.21,1),(.32,.32,.58)):
            for u,v in [(1,4),(3,1)]:
                cube(q,(x,-.15,z),(.041*u*f,.042*f,.041*v*f),'#FFFCC8',matrix=matrix,glow=2.6)
for i,(x,y,z,t) in enumerate([(.79,2.8,1.01,'Auric'),(.53,4.3,.81,'Auric'),(.26,5.85,.61,'Auric'),(.06,7.38,.45,'Jade'),(0,8.95,.33,'Auric'),(0,10.5,.32,'Auric'),(0,12.1,.44,'Auric'),(0,13.6,.69,'Silver'),(0,15,.83,'Silver'),(0,16.55,.98,'Frost'),(0,18,.92,'Jade')],1):
    ore(i,t,(x,y,z),(.21,-.29,.13,-.21)[i%4],.88 if t=='Jade' else 1)
for i,x in enumerate(range(3,25,2)):
    ore(i+12,['Auric','Silver','Jade','Frost'][i//3],(x,25,.84),.46+math.sin(x)*.24)
