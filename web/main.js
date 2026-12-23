import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Run,project,clamp,ease,START_SPEED,MAX_SPEED,speedAt} from './game.js'
import {createValley} from './valley.js'
import {createActors} from './actors.js'
import {createTrack} from './track.js'
import {controls} from './ui.js'
import {makeFX} from './effects.js'
import {audio} from './sound.js'

const seed=()=>Math.floor(Math.random()*2147483647)+1
const progress=document.getElementById('progress')
async function loadAssets(){
  const tex=new T.TextureLoader(),loader=new GLTFLoader()
  const tiles={},models={}
  const url=n=>window.SKY_ASSETS?.[n]||'./assets/'+n
  const png='birch brick carved darkbrick dirt fence gold grass_side grass_top leaves log log_top moss oak rock snow spruce wall water'.split(' ')
  const glb='cornerL cornerR jump slide piston collapse gold emerald iron diamond player beast'.split(' ')
  await Promise.all([
    ...png.map(async n=>{
      const img=await tex.loadAsync(url(n+'.png'))
      img.colorSpace=T.SRGBColorSpace
      img.magFilter=T.NearestFilter;img.minFilter=T.NearestMipmapLinearFilter
      img.wrapS=img.wrapT=T.RepeatWrapping
      tiles[n]=img;progress.value++
    }),
    ...glb.map(async n=>{
      const g=await loader.loadAsync(url(n+'.glb'))
      g.scene.traverse(m=>{
        if(m.isMesh){
          m.castShadow=true;m.receiveShadow=true
          if(m.material.map)m.material.map.magFilter=T.NearestFilter
          if(m.material.isMeshStandardMaterial)m.material.metalness=0
        }
      })
      models[n]=g;progress.value++
    })
  ])
  return {tiles,models}
}

async function boot(){
  const canvas=document.getElementById('world')
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false})
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(63,1,.055,165)
  scene.background=new T.Color(0xbcdff9)
  const {tiles,models}=await loadAssets()
  const sun=new T.DirectionalLight(0xffedd2,2.12)
  const fill=new T.HemisphereLight(0xe9f4ff,0xe6be92,1.94)
  scene.add(fill,sun,sun.target)
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
  sun.castShadow=true
  sun.shadow.mapSize.set(768,768)
  Object.assign(sun.shadow.camera,{left:-11,right:11,top:11,bottom:-11,near:.5,far:55})
  sun.shadow.normalBias=.024;sun.shadow.bias=-.0004
  sun.shadow.camera.updateProjectionMatrix()
  let density=1
  function resize(){
    const w=innerWidth,h=innerHeight
    camera.aspect=w/h
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.85,Math.sqrt(1700000/(w*h)))*density)
    renderer.setSize(w,h,false)
  }
  resize();window.addEventListener('resize',resize)
  const valley=createValley(scene,tiles)
  const track=createTrack(scene,tiles,models)
  const actors=createActors(scene,models)
  const fx=makeFX(scene,models)
  const sound=audio()
  const steady=matchMedia('(prefers-reduced-motion: reduce)')
  let shake=0
  let ui
  let run=new Run(seed(),(name,p)=>{
    if(name==='course')track.sync(run.course.segments)
    fx.event(name,p,run);sound.play(name,p,run);ui?.event(name,p)
    if(name==='start')shake=0
    if(!steady.matches){
      if(name==='hit'||name==='over')shake=1
      if(name==='land')shake=Math.max(shake,.23)
      if(name==='lock')shake=Math.max(shake,.16)
      if(name==='hit'&&navigator.vibrate)navigator.vibrate(35)
    }
  })
  function reset(){
    run.reset(seed());track.sync(run.course.segments);fx.event('start');sound.play('home');ui.update(0)
  }
  track.sync(run.course.segments)
  ui=controls(run,sound,reset)
  const camAim=new T.Vector3(),camEye=new T.Vector3()
  let sway=0,bitten=false
  function position(dt){
    const segments=run.course.segments
    const p=project(segments,run.distance,run.lateral)
    const isHome=run.mode==='ready'
    const leave=isHome?0:ease(run.elapsed/.85)
    const caught=run.death==='caught'
    const death=caught?ease(run.deathT/.5):0
    const pressure=caught?1:clamp((run.danger-.37)/.59)*ease((run.elapsed-run.lastHit)/.6)
    actors.player.position.set(p.x,run.height,p.z)
    actors.player.rotation.y=p.yaw
    const beastDist=isHome?2.8:7.2-3.9*pressure-death*2.18
    const freeSide=run.lateral>.45?-1:1
    const q=caught?{x:p.x+Math.sin(p.yaw)*beastDist,z:p.z+Math.cos(p.yaw)*beastDist,yaw:p.yaw}:
      project(segments,run.distance-beastDist,isHome?1.17:run.lateral*.76+freeSide*.88*pressure)
    actors.beast.position.set(q.x,0,q.z)
    actors.beast.rotation.y=q.yaw
    actors.beast.visible=run.death!=='fall'&&(isHome||leave<.72||run.danger>.37||caught)
    const foot=actors.update(dt,run)
    if(!caught)bitten=false
    if(caught&&!bitten&&run.deathT>=.6){
      bitten=true
      fx.event('bite',actors.bitePoint,run)
      sound.play('bite')
    }
    const narrow=clamp((1.32-camera.aspect)*1.25)
    const approach=run.distance
    const turn=project(segments,approach-.38,0,Math.max(2.28,run.speed*.19))
    let down=0,push=0,overlook=0
    for(const seg of segments)for(const ob of seg.obstacles){
      if(ob.variant==='piers'){
        const first=seg.obstacles[0].at,last=seg.obstacles.at(-1).at
        overlook=Math.max(overlook,ease((approach-first+19)/11)*ease((last+12-approach)/10))
        continue
      }
      if(ob.kind!=='slide')continue
      const rel=approach-ob.at
      if(ob.variant==='arrows'){
        if(run.slide>=0&&!run.death&&Math.abs(rel)<7){
          const duck=ease(run.slide/.33)*ease((1-run.slide)/.37)
          down=Math.max(down,.67*duck)
          push=Math.max(push,.52*duck)
        }
        continue
      }
      down=Math.max(down,ease((rel+4.1)/3.6)*ease((6.8-rel)/2.34))
      push=Math.max(push,ease((rel+3.4)/3.4)*ease((8.2-rel)/3.6))
    }
    let angle=turn.yaw+Math.PI*(1-leave)+(.045+.043*Math.cos(run.time*.55))*(1-leave)
    const sin=Math.sin(angle),cos=Math.cos(angle)
    const dist=5.08+narrow*.29-1.89*push+(1-leave)*(.50-.46*narrow)+.32*pressure
    const h=3.43+.6*narrow-(2.48+.6*narrow)*down+Math.max(0,run.height)*.23+overlook*.92
    const dampLane=.24*run.lateral
    const lateral=.64*down+.24*pressure+.61*overlook
    const tx=p.x-dampLane*Math.cos(p.yaw)+.29*(1-leave),tz=p.z+dampLane*Math.sin(p.yaw)
    const y=2.17+(h-2.17)*leave
    camEye.set(tx+sin*dist+cos*lateral,y,tz+cos*dist-sin*lateral)
    const lead=leave*(2.92-1.57*push+.86*overlook)
    const aimY=(1.15+.18*narrow)*(1-leave)+leave*(1.06-.38*down+Math.max(0,run.height)*.12)
    camAim.set(tx-sin*lead,aimY,tz-cos*lead)
    if(run.death==='fall'){
      camAim.y-=Math.min(2.5,run.deathT*2.5)
      camEye.y+=Math.min(1.8,run.deathT*1.8)
    }
    if(caught){
      const shot=ease(run.deathT/.38)
      // Prefer the clear half of the bridge. Follow the beak from the side
      // so the beast's back cannot hide the catch from a portrait camera.
      camEye.x+=shot*(p.x+cos*freeSide*4.15-sin*2.8-camEye.x)
      camEye.z+=shot*(p.z-sin*freeSide*4.15-cos*2.8-camEye.z)
      camEye.y+=shot*(2.48-camEye.y)
      camAim.x+=shot*(p.x+sin*.55-camAim.x)
      camAim.z+=shot*(p.z+cos*.55-camAim.z)
      camAim.y+=shot*(1.14-camAim.y)
    }
    camera.position.copy(camEye)
    camera.lookAt(camAim)
    sway+=(run.turn-sway)*(1-Math.exp(-12*dt))
    if(!steady.matches){
      const impact=shake*shake
      const approachKick=run.danger>.57 && !run.death ? .34*Math.exp(-(((run.elapsed-run.lastHit-.43)/.115)**2)) : 0
      const kick=impact+approachKick
      camera.rotateX(kick*.04*Math.sin(run.time*66))
      camera.rotateY(kick*.031*Math.cos(run.time*52))
      camera.rotateZ(-sway*.036*leave+impact*.059*(run.hitSide||.6))
      camera.translateZ(-kick*.12)
      shake=Math.max(0,shake-dt*2.87)
    }
    const pace=(speedAt(run.distance)-START_SPEED)/(MAX_SPEED-START_SPEED)
    camera.fov=(44+8*narrow)*(1-leave)+(55+13*narrow+3.6*pace+4.4*push+2*run.turn*run.turn+2*pressure)*leave
    camera.updateProjectionMatrix()
    sun.position.set(p.x-8,17,p.z+7);sun.target.position.set(p.x,0,p.z)
    valley.update(dt,p.x,p.z)
    track.update(dt,run.distance,run.speed,run.time,camera)
    fx.update(dt,run,p,camera,foot)
    sound.update(run,foot)
  }
  let prev=performance.now(),cost=0,n=0
  const stats={fps:0,calls:0}
  function frame(now){
    const delta=(now-prev)*.001;prev=now
    const dt=clamp(delta,0,.1)
    if(run.mode!=='paused'){
      let remaining=dt
      while(remaining>1e-7){
        const step=Math.min(remaining,1/100)
        run.tick(step);remaining-=step
      }
      // A resolution change clears WebGL's drawing buffer. Set it before
      // rendering so adaptive quality never presents an empty frame.
      if(delta<.25&&delta>0){cost+=delta;n++}
      if(n>80){
        stats.fps=n/cost
        if(stats.fps<38&&density>.67){density=Math.max(.65,density-.12);resize()}
        if(stats.fps<29)renderer.shadowMap.enabled=false
        n=cost=0
      }
      position(dt)
      renderer.render(scene,camera)
      stats.calls=renderer.info.render.calls
    }
    ui.update(dt)
    requestAnimationFrame(frame)
  }
  if(import.meta.env.DEV)window.skytrail={run,scene,reset,camera,renderer,stats,actors,track}
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();run.pause()})
  canvas.addEventListener('webglcontextrestored',()=>{resize();position(0);renderer.render(scene,camera)})
  frame(prev)
}
boot().catch(error=>{
  console.error(error)
  document.querySelector('#load b').textContent='场景加载失败，请检查浏览器的 3D 支持'
  const el=document.getElementById('retryLoad')
  el.hidden=false;el.onclick=()=>location.reload()
})
