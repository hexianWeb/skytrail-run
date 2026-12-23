// Render real seeded layouts at fixed simulation times in the local dev build.
import {chromium} from 'playwright'
import {existsSync, mkdirSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {Course, speedAt} from '../web/game.js'
const out='output/preview/game/'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({executablePath:existsSync(chromium.executablePath())?undefined:'C:/Program Files/Google/Chrome/Application/chrome.exe',
 args:['--enable-webgl','--enable-unsafe-swiftshader','--disable-background-timer-throttling']})
try{
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
  const errors=[]
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
  await page.addInitScript(()=>{
    const raf=window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame=callback=>{
      if(callback.name!=='frame')return raf(callback)
      window.advance=callback
      window.ms??=performance.now()
      return 0
    }
    window.frameBy=delta=>window.advance(window.ms+=delta)
    localStorage.setItem('skytrail.taught',JSON.stringify(['move','jump','slide','turn']))
  })
  await page.goto('http://127.0.0.1:5178/')
  await page.waitForFunction(()=>window.skytrail?.run&&window.advance!==undefined)
  const shot=async name=>page.screenshot({path:out+name+'.png',timeout:10000})
  const reset=()=>page.evaluate(()=>{window.skytrail.reset();document.getElementById('start').click();window.frameBy(1)})
  const step=dt=>page.evaluate(dt=>{while(dt>0){const n=Math.min(80,dt);window.frameBy(n);dt-=n}},dt)
  const shots={}
  for(let seed=1;seed<=10;seed++){
    const c=new Course(seed)
    for(let d=0;d<1200;d+=30){
      c.ensure(d)
      for(const s of c.segments)for(const o of s.obstacles){
        const key=o.banks?'channel':o.kind==='gate'?(o.variant||'gate')+o.side:o.variant||o.kind
        if(o.variant==='floorArrows'&&s.id!==0)continue
        if(!shots[key]&&o.at<1200)shots[key]={seed,at:o.at,kind:o.kind,speed:speedAt(o.at-5)}
      }
    }
  }
  const seek=p=>page.evaluate(p=>{
      const {run,track}=window.skytrail
      run.reset(p.seed)
      run.start()
      const d=p.at-(p.ahead??(p.kind==='edge'?7.5:p.kind==='slide'?5.8:5.5))
      for(let i=0;i<d;i+=30)run.course.ensure(i)
      run.course.ensure(d)
      run.segment=run.course.segments.find(s=>s.start<=d&&s.start+s.length>d)
      track.sync(run.course.segments)
      for(const o of run.segment.obstacles)if(o.at<d)o.done=true
      for(const seg of run.course.segments)for(const pickup of seg.pickups)pickup.taken=pickup.at<d
      run.distance=d;run.elapsed=run.time=d/p.speed;run.danger=0
      run.speed=p.speed
      // Teleporting skips the earlier trigger. Show the gate in its settled
      // state at the same distance where a continuous run would see it.
      for(const o of run.segment.obstacles)if(o.kind==='gate'&&!o.variant&&o.at>d&&o.at-d<1.5*run.speed){
        o.poweredAt=run.time-.6
        o.sounded=o.pushed=o.locked=true
      }
      window.frameBy(33)
    },p)
  for(const item of ['log','arch','rubble','gate1','gate0','gate-1','edge','gap','jump','slide','piston','collapse','lava','channel']){
    if(!shots[item])throw Error(item)
    await seek({...shots[item],ahead:item==='channel'?8.8:item==='lava'?7.6:undefined})
    await shot(item)
  }
  const touch=await page.context().newCDPSession(page)
  const swipe=async(dx,dy)=>{
    const xy=(x,y)=>[{x,y,id:1,radiusX:3,radiusY:3,force:1}]
    // Keep swipe duration independent of screenshot/renderer delays in CI.
    let timestamp=Date.now()/1000-.062
    for(const [type,touchPoints] of [['touchStart',xy(195,570)],['touchMove',xy(195+dx,570+dy)],['touchEnd',[]]]){
      await touch.send('Input.dispatchTouchEvent',{type,touchPoints,timestamp})
      timestamp+=.03
    }
  }
  for(const lane of [-1,0,1]){
    const p=shots['floorArrows'+lane]
    assert.ok(p&&p.at>=22&&p.at<=24)
    await seek({...p,ahead:p.speed*.82})
    await step(195)
    await shot('floorArrows'+lane)
    if(lane)await swipe(lane*104,0)
    await step(680)
    assert.ok(await page.evaluate(()=>window.skytrail.run.mode==='running'&&window.skytrail.run.lastHit<0))
  }
  const piers=shots.piers
  await seek({...piers,ahead:piers.speed*.67})
  await shot('piers')
  let taps=0,lastPier,buffered=0
  for(let i=0;i<98;i++){
    const state=await page.evaluate(()=>{
      const r=window.skytrail.run,o=r.upcoming
      return [r.mode,o?.variant,o?(o.at-r.distance)/r.speed:0,r.jump,o?.at]
    })
    assert.equal(state[0],'running')
    if(state[1]!=='piers')break
    if(lastPier!==state[4]&&state[2]<(taps?.55:.4)&&state[2]>.12){
      if(state[3]>=0)buffered++
      await swipe(0,-101)
      lastPier=state[4];taps++
    }
    await step(44)
    if(i===15)await shot('pier-flight')
    if(i===23)await shot('pier-landing')
  }
  assert.equal(taps,3)
  assert.equal(buffered,2)
  await seek({...piers,ahead:piers.speed*.5})
  await step(600)
  assert.equal(await page.evaluate(()=>window.skytrail.run.death),'fall')
  await seek({seed:1,at:10,ahead:4,speed:speedAt(6)})
  await page.evaluate(()=>{
    const {scene,actors,camera,renderer,track,run}=window.skytrail
    const a=scene.getObjectByName('Bridge torches').instanceMatrix.array
    let idx=0,least=Infinity
    for(let j=0;j<a.length;j+=16){
      const d=Math.abs(a[j+14]+8)+Math.abs(a[j+12]-2.12)
      if(d<least){least=d;idx=j}
    }
    const detail=camera.clone()
    const t=actors.player.position.clone().set(a[idx+12],a[idx+13]+.095,a[idx+14])
    detail.position.copy(t).add(t.clone().set(-.58,.3,1.05))
    detail.lookAt(t);detail.fov=56;detail.updateProjectionMatrix()
    track.update(0,run.distance,run.speed,1.33,detail)
    renderer.render(scene,detail)
  })
  await shot('torch')
  for(const type of ['lava','channel']){
    const p=shots[type]
    await seek({...p,ahead:p.speed*.42})
    await swipe(0,-110)
    await step(365);await shot(type+'-jump')
    await step(650)
    assert.equal(await page.evaluate(()=>window.skytrail.run.mode),'running')
  }
  await seek({...shots.lava,ahead:shots.lava.speed*.4})
  await step(470);await shot('lava-impact')
  assert.ok(await page.evaluate(()=>window.skytrail.run.burned&&window.skytrail.run.mode==='over'))
  const approach=()=>page.evaluate(p=>{
    const {run,track}=window.skytrail
    run.reset(p.seed);run.start()
    const d=p.at-1.18*p.speed
    run.course.ensure(d);run.segment=run.course.segments.find(s=>s.start<=d&&s.start+s.length>d)
    track.sync(run.course.segments)
    for(const o of run.segment.obstacles)if(o.at<d)o.done=true
    for(const seg of run.course.segments)for(const pickup of seg.pickups)pickup.taken=pickup.at<d
    run.distance=d;run.elapsed=run.time=d/p.speed;run.danger=0;run.speed=p.speed
    window.frameBy(5)
  },shots.arrows)
  await approach()
  await step(525);await shot('arrow-approach')
  await page.evaluate(()=>{
    const {scene,actors,camera,renderer}=window.skytrail
    const origin=actors.player.position,probe=origin.clone()
    let trap,dist=Infinity
    scene.traverse(obj=>{
      if(obj.name!=='Crossfire'||!obj.visible)return
      const gap=obj.getWorldPosition(probe).distanceTo(origin)
      if(gap<dist){dist=gap;trap=obj}
    })
    const detail=camera.clone()
    trap.localToWorld(detail.position.set(-.68,2.17,1.62))
    detail.lookAt(trap.localToWorld(probe.set(2.29,1.16,0)))
    detail.fov=58;detail.updateProjectionMatrix()
    renderer.render(scene,detail)
  })
  await shot('dispenser-face')
  await step(310);await swipe(0,110);await step(252)
  await shot('arrow-slide')
  await step(190)
  assert.equal(await page.evaluate(()=>window.skytrail.run.mode),'running')
  await approach();await step(1470);await shot('arrow-fall')
  assert.equal(await page.evaluate(()=>window.skytrail.run.death),'fall')
  await reset()
  await page.evaluate(()=>{window.skytrail.run.elapsed=1.2})
  await swipe(90,0);await step(350)
  assert.ok(await page.evaluate(()=>window.skytrail.run.lateral>1.28))
  await swipe(90,0);await step(185);await shot('stagger')
  assert.ok(await page.evaluate(()=>window.skytrail.run.stumble>0))
  await step(285);await swipe(90,0)
  assert.equal(await page.evaluate(()=>window.skytrail.run.death),'caught')
  await step(380);await shot('caught')
  await step(243);await shot('snap')
  await step(760)
  assert.equal(await page.evaluate(()=>document.body.dataset.mode),'result')
  await reset()
  await swipe(0,100);await step(105)
  assert.ok(await page.evaluate(()=>window.skytrail.run.slide>0))
  await swipe(0,-100);await step(200)
  assert.ok(await page.evaluate(()=>window.skytrail.run.jump>0&&window.skytrail.run.slide<0))
  assert.equal(errors.length,0)
  console.log('Mechanism, arrow and catch shots saved. CDP swipes passed.')
}finally{await browser.close()}
