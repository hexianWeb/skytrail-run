import * as T from 'three'
import {makeRestPose} from './track.js'
import {project,onLine} from './game.js'

const palette={iron:0xe6effa,gold:0xffca2b,emerald:0x54ff84,diamond:0x46eaff}
export function makeFX(scene,models){
  const batch={},tmp=new T.Object3D()
  for(const key of Object.keys(palette)){
    const classic=key==='emerald'
    const art=classic?makeRestPose(models[key]):models[key].scene.getObjectByProperty('isMesh',true)
    const map=art.material.map
    map.magFilter=map.minFilter=T.NearestFilter
    map.generateMipmaps=false
    const material=classic?art.material:new T.MeshBasicMaterial({map,alphaTest:.5})
    if(classic){material.emissive.setHex(palette[key]);material.emissiveIntensity=.105}
    const m=new T.InstancedMesh(art.geometry,material,100)
    m.name='Pickups '+key
    if(key==='gold'){
      const hud=document.getElementById('oreIcon').getContext('2d')
      hud.imageSmoothingEnabled=false
      hud.drawImage(map.image,0,0,16,16)
    }
    m.frustumCulled=false
    scene.add(m);batch[key]=m
  }
  const sparks=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial(),160)
  sparks.frustumCulled=false;sparks.count=0;scene.add(sparks)
  const motes=[],col=new T.Color()
  let slash=0,nextBubble=0
  function puff(loc,color,n,size,power,rise,gravity=5.2){
    for(let i=0;i<n&&motes.length<160;i++){
      const a=Math.random()*Math.PI*2,v=(.45+Math.random())*power
      motes.push({x:loc.x+Math.cos(a)*.11,y:loc.y??.09,z:loc.z+Math.sin(a)*.11,
        vx:v*Math.cos(a),vz:v*Math.sin(a),vy:(.42+Math.random())*rise,
        life:.24+.19*Math.random(),age:0,color:n>3&&i%5===0?0xfff6cc:color,gravity,
        w:size*(.5+Math.random()*.9),a})
    }
  }
  function event(name,d,r){
    if(name==='start'){motes.length=0;slash=nextBubble=0;return}
    if(name==='pickup'){puff(d,palette[d.kind],8,.082,1.35,1.6);return}
    if(name==='bite'){
      puff(d,0xffe9c3,16,.145,1.86,2.65)
      puff(d,0x9a714c,10,.09,1.3,1.3)
      return
    }
    const pos=project(r.course.segments,r.distance,r.lateral)
    if(name==='burn'){
      puff(pos,0xff6d11,21,.102,2.55,4.2,12)
      puff(pos,0xffdf37,18,.065,1.85,3.05,10)
      puff({...pos,y:.38},0x54392b,6,.095,.8,1.4,-.72)
    }
    if(name==='land')puff(pos,0xd8bc93,13,.12,2,1.7)
    if(name==='jump')puff(pos,0xc7ae85,6,.1,1.2,.85)
    if(name==='hit'){
      const point=project(r.course.segments,r.distance,r.lateral+r.hitSide*.43)
      point.y=1.12+r.height
      puff(point,0xffaa32,10,.084,2.2,2.7,9)
      puff(point,0xffedb1,7,.045,3.1,2.4,7)
      puff(point,r.segment.wood?0xb8864f:0xaca59c,6,.066,1.1,.8,10)
    }
  }
  function update(dt,r,pos,camera,foot){
    const t=r.time
    // Sparse hot flecks use the same instanced batch as running dust.
    if(r.mode==='running'&&t>=nextBubble){
      nextBubble=t+.075+Math.random()*.08
      for(const o of r.segment.obstacles){
        if(o.kind!=='lava'||o.done||o.at-r.distance>24)continue
        const along=(Math.random()-.5)*(o.len+o.banks*2-.4)
        const lane=(Math.random()<.5?-1:1)*(.69+Math.random()*.63)
        const p=onLine(r.segment,o.d+along,lane)
        p.y=0
        puff(p,0xff851a,1,.063,.25,1.23,4)
        puff(p,0xffed8e,1,.038,.34,1.82,5)
      }
    }
    if(r.mode==='running'&&r.height<.05){
      if(foot!==undefined){
        const contact=project(r.course.segments,r.distance,r.lateral+(foot ? -.15 : .15))
        puff(contact,r.segment.wood?0xe2bf78:0xb2a998,4,.085,.85,1.1)
      }
      if(r.slide>=0&&r.distance>slash){
        slash=r.distance+.21
        puff(pos,r.segment.wood?0xc78e4e:0xe7c698,3,.092,1.5,.8)
      }
    }
    for(const key in batch)batch[key].count=0
    for(const seg of r.course.segments)for(const ore of seg.pickups){
      const at=ore.at-r.distance
      if(ore.taken||at<-2||at>49||r.mode==='ready'||r.mode==='over')continue
      const m=batch[ore.kind]
      if(!m||m.count>=100)continue
      if(ore.kind==='emerald'){
        tmp.position.set(ore.x,ore.y+.07*Math.sin(t*3.55+ore.at*.88),ore.z)
        tmp.rotation.set(-.16,ore.yaw+.93*Math.sin(t*2.48+ore.at*.32),.1*Math.cos(t*3.6))
        tmp.scale.setScalar(1.04+.06*Math.sin(t*3+ore.at))
      }else{
        tmp.position.set(ore.x,ore.y+.042*Math.sin(t*3.4+ore.at*.75),ore.z)
        tmp.quaternion.copy(camera.quaternion)
        tmp.rotateY(.26*Math.sin(t*2.25+ore.at*.28))
        tmp.scale.setScalar(1.04)
      }
      tmp.updateMatrix()
      m.setMatrixAt(m.count++,tmp.matrix)
    }
    for(const key in batch)batch[key].instanceMatrix.needsUpdate=true
    sparks.count=0
    for(let i=motes.length-1;i>=0;i--){
      const p=motes[i];p.age+=dt
      if(p.age>p.life){motes.splice(i,1);continue}
      p.x+=p.vx*dt;p.z+=p.vz*dt;p.y+=p.vy*dt;p.vy-=p.gravity*dt
      tmp.position.set(p.x,Math.max(.025,p.y),p.z)
      tmp.rotation.set(p.age*5,p.a,p.age*4)
      tmp.scale.setScalar(p.w*(1-p.age/p.life))
      tmp.updateMatrix()
      sparks.setMatrixAt(sparks.count,tmp.matrix)
      sparks.setColorAt(sparks.count++,col.setHex(p.color))
    }
    sparks.instanceMatrix.needsUpdate=true
    if(sparks.instanceColor)sparks.instanceColor.needsUpdate=true
  }
  return {event,update}
}
