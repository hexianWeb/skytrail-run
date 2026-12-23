// Test the first live fork using real browser touch events on both exits.
// Start the Vite dev server on 127.0.0.1:5178, then run node tools/fork-review.mjs.
import { chromium } from 'playwright'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { Course, speedAt, FORK_APRON } from '../web/game.js'

const dir='output/preview/controls/', seed=1
mkdirSync(dir,{recursive:true})
const course=new Course(seed,true)
for(let d=0;d<500&&!course.segments.some(s=>s.fork);d+=20)course.ensure(d)
const fork=course.segments.find(s=>s.fork)
assert.equal(fork.id,2)
const corner=fork.start+fork.length
const distance=corner-10
let elapsed=0
for(let d=0;d<distance;d+=.1)elapsed+=Math.min(.1,distance-d)/speedAt(d)
const initial={seed,distance,corner,elapsed,speed:speedAt(distance),apron:FORK_APRON}
const report={initial,errors:[],runs:[]}
const frames={}
const browser=await chromium.launch({
  executablePath:existsSync(chromium.executablePath())?undefined:'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args:['--enable-webgl','--enable-unsafe-swiftshader','--disable-background-timer-throttling']
})

function prepare(){
  localStorage.setItem('skytrail.silent','yes')
  const raf=window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame=callback=>{
    if(callback.name!=='frame')return raf(callback)
    window.advance=callback
    return 0
  }
}

function instruments({seed,distance,corner,elapsed,speed,apron}){
  const {run,scene,actors,camera,renderer,track}=window.skytrail
  let now=performance.now(), junction
  window.advance(now)
  const timestamp=()=> (performance.timeOrigin+now)/1000
  const world=document.getElementById('world')
  for(const name of ['pointerdown','pointermove','pointerup','pointercancel']){
    world.addEventListener(name,e=>window.touches.push({
      name,x:e.clientX,y:e.clientY,trusted:e.pointerType==='touch'&&e.isTrusted,id:e.pointerId,t:e.timeStamp
    }),true)
  }
  window.resetFork=()=>{
    window.touches=[]
    run.reset(seed)
    for(let d=0;d<distance;d+=20)run.course.ensure(d)
    run.course.ensure(distance)
    junction=run.course.segments.find(s=>s.fork&&s.id===2)
    if(!junction||junction.start+junction.length!==corner)throw Error('Browser layout differs from test seed')
    for(const seg of run.course.segments){
      for(const o of seg.obstacles)if(o.at<distance)o.done=true
      for(const p of seg.pickups)if(p.at<distance)p.taken=true
    }
    Object.assign(run,{segment:junction,distance,elapsed,time:elapsed,speed,
      travelled:distance,turnCount:junction.id,danger:0})
    track.sync(run.course.segments)
    document.getElementById('start').click()
    window.advance(now+=1)
    return timestamp()
  }
  window.stepFork=(ms=25)=>{
    window.advance(now+=ms)
    const forward=camera.getWorldDirection(camera.position.clone())
    const g=renderer.info.render
    return {
      timestamp:timestamp(),at:run.distance,remaining:corner-run.distance,mode:run.mode,
      eligible:run.canTurn,queued:run.queued,choice:junction.choice,id:run.segment.id,
      wood:run.segment.wood,woodSide:junction.woodSide,turns:run.turnCount,
      death:run.death,lastHit:run.lastHit,stumble:run.stumble,wrong:run.wrong,
      target:run.target,lateral:run.lateral,player:actors.player.position.toArray(),
      yaw:actors.player.rotation.y,view:forward.toArray(),calls:g.calls,triangles:g.triangles,
      segments:run.course.segments.map(s=>s.id),generated:run.course.serial,
      spans:scene.getObjectByName('Bridges').children.filter(c=>c.name.startsWith('Span ')).length
    }
  }
  // Inspect the actual visible, instanced unit cubes. Each transverse deck row
  // must contain five distinct cells, including the joint to the generated span.
  window.inspectDeck=side=>{
    const rows=new Map()
    for(const m of scene.getObjectByName('Bridges').children){
      if(!m.isInstancedMesh||!m.visible)continue
      const {width,height,depth}=m.geometry.parameters
      if(width!==1||height!==1||depth!==1)continue
      const a=m.instanceMatrix.array
      for(let i=0;i<m.count;i++){
        const k=i*16
        if(Math.abs(a[k+13]+.5)>.01)continue
        const x=Math.round(a[k+12]-junction.x),z=Math.round(a[k+14]-junction.z+junction.length)
        if(Math.abs(z)>2||Math.abs(x)>apron+3)continue
        const key=x+','+z
        rows.set(key,(rows.get(key)||0)+1)
      }
    }
    const bad=[]
    for(let x=-apron;x<=apron;x++)for(let z=-2;z<=2;z++){
      if(rows.get(x+','+z)!==1)bad.push([x,z])
    }
    if(side)for(let d=apron+1;d<=apron+3;d++)for(let z=-2;z<=2;z++){
      if(rows.get(side*d+','+z)!==1)bad.push([side*d,z])
    }
    return {expected:5*(2*apron+1+(side?3:0)),bad}
  }
}

async function board(){
  const page=await browser.newPage({viewport:{width:1250,height:1000}})
  const panels=[['approach','接近岔路','左右任选'],['left','左划转弯',fork.woodSide===-1?'木桥':'石桥'],
    ['right','右划转弯',fork.woodSide===1?'木桥':'石桥']]
  await page.setContent(`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
  <style>
    *{margin:0;box-sizing:border-box}body{background:#122230;color:#f6f8fb;font:700 25px "Microsoft YaHei",sans-serif}
    header,main,footer{display:flex;justify-content:space-between;align-items:center}
    header,main{padding:0 20px}header{height:78px}h1{font-size:31px}b{color:#ffcf56;padding-right:16px}
    p{font-size:19px;color:#becfdd;font-weight:500}img{display:block;width:390px;height:844px}
    footer{background:#1e3346;height:61px;padding:0 24px}strong{color:#ffce57}
  </style>
  <header><h1><b>云桥疾行</b>双向岔路</h1><p>第 ${corner} 米　·　同一路口，两种选择</p></header>
  <main>${panels.map(([id,label,material])=>`<article><img src="data:image/jpeg;base64,${frames[id].toString('base64')}">
  <footer>${label}<strong>${material}</strong></footer></article>`).join('')}</main></html>`)
  await page.screenshot({path:dir+'fork.jpg',quality:96})
  await page.close()
}

try{
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  page.on('pageerror',e=>report.errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text())})
  await page.route('**/@vite/client*',route=>route.fulfill({contentType:'text/javascript',body:'export {}'}))
  await page.addInitScript(prepare)
  await page.goto('http://127.0.0.1:5178/')
  await page.waitForFunction(()=>!!(window.skytrail?.run&&window.advance)||!document.getElementById('retryLoad')?.hidden,
    null,{timeout:8000})
  assert.deepEqual(report.errors,[])
  await page.evaluate(instruments,initial)
  const cdp=await page.context().newCDPSession(page)
  async function shot(id){
    frames[id]=await page.screenshot({path:dir+'fork-'+id+'.jpg',quality:96})
  }
  for(const late of [false,true])for(const side of [-1,1]){
    const name=side===-1?'left':'right'
    const log={name,side,late,states:[]}
    report.runs.push(log)
    await page.evaluate(()=>window.resetFork())
    let state
    const step=async(ms=25)=>{
      state=await page.evaluate(dt=>window.stepFork(dt),ms)
      log.states.push(state)
      assert.equal(state.mode,'running')
      assert(state.lastHit<0&&state.stumble<0&&!state.death&&!state.wrong)
      assert.equal(state.spans,state.segments.length)
      assert.equal(state.target,0)
    }
    const touch=(type,n)=>cdp.send('Input.dispatchTouchEvent',{
      type,timestamp:state.timestamp,touchPoints:type==='touchEnd'?[]:[
        {x:195+side*n*20,y:570,id:1,radiusX:3,radiusY:3,force:1}]
    })
    await step()
    while(state.remaining>7.8)await step()
    assert(state.eligible&&state.id===2&&!state.choice)
    log.before=await page.evaluate(()=>window.inspectDeck(0))
    if(!late&&side===-1)await shot('approach')
    if(late)while(state.remaining>3.4)await step()
    await touch('touchStart',0)
    for(let i=1;i<=5;i++){
      await step(16)
      await touch('touchMove',i)
    }
    await touch('touchEnd',5)
    await step()
    assert.equal(state.queued,side)
    log.input=await page.evaluate(()=>window.touches)
    assert.equal(log.input.length,7)
    assert(log.input.every(e=>e.trusted))
    let pivot=false
    while(state.remaining> -7.4){
      await step()
      if(!late&&!pivot&&state.remaining<0){
        pivot=true
        await shot(name+'-pivot')
      }
    }
    if(!late)await shot(name)
    log.after=await page.evaluate(dir=>window.inspectDeck(dir),side)
    assert.equal(state.id,3)
    assert.equal(state.turns,3)
    assert.equal(state.choice,side)
    assert.equal(state.wood,side===fork.woodSide)
    assert(Math.abs(state.yaw+side*Math.PI/2)<.001 && side*state.view[0]>.85)
    const keys={approach:log.states[0],queued:log.states.find(s=>s.queued),
      committed:log.states.find(s=>s.choice),pivot:log.states.find(s=>s.id===3),exit:state}
    log.summary=Object.fromEntries(Object.entries(keys).map(([k,s])=>[k,
      {at:s.at,calls:s.calls,triangles:s.triangles,segments:s.segments.length,generated:s.generated}]))
    log.peakCalls=Math.max(...log.states.map(s=>s.calls))
    console.log(name,late?'late':'early',state.wood?'timber':'stone',log.summary,'peak',log.peakCalls,
      'deck errors',log.before.bad.length,log.after.bad.length)
  }
  await board()
  assert.deepEqual(report.errors,[])
  for(const run of report.runs){
    assert.deepEqual(run.before.bad,[])
    assert.deepEqual(run.after.bad,[])
  }
}finally{
  writeFileSync(dir+'fork-report.json',JSON.stringify(report,null,2))
  await browser.close()
}
