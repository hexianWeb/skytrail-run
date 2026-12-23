// Capture the two gameplay outcomes through real Chromium touch input, WebGL
// and Web Audio. Run with the Skytrail dev server listening on port 5178.
import { chromium } from 'playwright'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { strict as assert } from 'node:assert'

const out='output/preview/pursuit-web/', fps=24, rate=48000
const shots=[{name:'caught',frames:87},{name:'fall',frames:84}]
const url='http://127.0.0.1:5178/'
mkdirSync(out,{recursive:true})

function setup(seconds){
  const raf=window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame=callback=>{
    if(callback.name!=='frame')return raf(callback)
    window.advance=callback
    window.t0??=performance.now()
    return 0
  }
  window.filmTime=0
  window.events=[]
  window.voices=[]
  window.vibrations=[]
  const vibrate=navigator.vibrate?.bind(navigator)
  if(vibrate) navigator.vibrate=ms=>{
    window.vibrations.push([window.filmTime,ms])
    return vibrate(ms)
  }
  window.AudioContext=class extends OfflineAudioContext{
    constructor(){
      super(2,Math.round(seconds*48000),48000)
      window.contextForFilm=this
    }
    get currentTime(){return window.filmTime}
    resume(){return Promise.resolve()}
    suspend(){return Promise.resolve()}
  }
  // The game stops active Web Audio sources on death. With a deferred render
  // a plain stop() would silence the past. Schedule it on the film clock,
  // preserving any earlier automatic stop, including on heartbeat oscillators.
  for(const type of [AudioBufferSourceNode,OscillatorNode]){
    const proto=type.prototype
    const {start,stop,disconnect}=proto
    const endings=new WeakMap()
    proto.start=function(time=window.filmTime,...args){
      if(this.loop)window.musicReady=true
      else if(this instanceof OscillatorNode) window.voices.push(['pulse',time])
      else if(args.length) window.voices.push([args[0],time])
      return start.call(this,time,...args)
    }
    proto.stop=function(time=window.filmTime){
      const end=Math.min(time,endings.get(this)??Infinity)
      endings.set(this,end)
      return stop.call(this,end)
    }
    proto.disconnect=function(...args){
      if(window.rendering)return disconnect.apply(this,args)
    }
  }
}

function startRun(kind){
  const {run,track}=window.skytrail
  run.reset(9)
  if(kind==='fall'){
    // Seek to the second bridge by playing the opening in the normal physics
    // simulation. Skip only the sound and particles outside this shot.
    const original=run.emit
    run.emit=()=>{}
    run.start()
    const volley=run.course.segments[1].obstacles.find(o=>o.variant==='arrows')
    while(volley.at-run.distance>1.07*run.speed&&run.mode==='running'){
      const first=run.upcoming
      if(run.canTurn&&!run.queued)run.act(run.segment.turn>0?'right':'left')
      if(first?.variant==='floorArrows'&&first.side&&run.target===0&&first.at-run.distance<12)run.move(first.side)
      if(first?.kind==='jump'&&run.jump<0&&first.at-run.distance<run.speed*.38)run.act('jump')
      if(first?.kind==='edge'&&first.at-run.distance<12&&run.target===0)run.act('left')
      if(first===volley&&run.target<0)run.act('right')
      run.tick(.01)
    }
    if(run.mode!=='running'||run.lastHit!==-10)throw new Error('Approach failed')
    run.emit=original
    run.mode='ready'
  }
  track.sync(run.course.segments)
  const emit=run.emit
  run.emit=(event,p)=>{
    if(['hit','over','slide','jump','clear'].includes(event)){
      window.events.push([event,window.filmTime,run.distance,typeof p==='string'?p:p?.kind||''])
    }
    emit(event,p)
  }
  document.getElementById('start').click()
}

async function swipe(client,dx,dy){
  const send=(type,t)=>client.send('Input.dispatchTouchEvent',{
    type,touchPoints:type==='touchEnd'?[]:[{x:174+dx*t,y:532+dy*t,id:1}]
  })
  await send('touchStart',0)
  await send('touchMove',1)
  await send('touchEnd',1)
}

async function renderSound(){
  window.rendering=true
  const audio=await window.contextForFilm.startRendering()
  const int16=new Int16Array(audio.length*2)
  for(let ch=0;ch<2;ch++){
    const data=audio.getChannelData(ch)
    for(let i=0;i<data.length;i++){
      int16[i*2+ch]=Math.max(-32767,Math.min(32767,Math.round(data[i]*32767)))
    }
  }
  const bytes=new Uint8Array(int16.buffer)
  let str=''
  for(let i=0;i<bytes.length;i+=16384)str+=String.fromCharCode(...bytes.subarray(i,i+16384))
  return btoa(str)
}

async function take(browser,{name,frames}){
  const caught=name==='caught'
  const page=await browser.newPage({viewport:{width:392,height:844},deviceScaleFactor:1.5,hasTouch:true,isMobile:true})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'||m.text().includes('decoding failed'))errors.push(m.text())})
  await page.route('**/@vite/client*',route=>route.fulfill({contentType:'text/javascript',body:'export {}'}))
  await page.addInitScript(setup,frames/fps)
  await page.goto(url)
  await page.waitForFunction(()=>window.skytrail?.run&&window.advance,null,{timeout:15000})
  const cues=await page.evaluate(async()=>await (await fetch('./audio/cues.json')).json())
  await page.evaluate(startRun,name)
  await page.waitForFunction(()=>window.musicReady,null,{timeout:7000})
  const client=await page.context().newCDPSession(page)
  const encoder=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-framerate',String(fps),
    '-c:v','mjpeg','-i','pipe:0','-c:v','libx264','-preset','veryfast','-crf','16','-pix_fmt','yuv420p',out+name+'.mp4'],
    {stdio:['pipe','ignore','inherit'],windowsHide:true})
  const done=once(encoder,'exit')
  let snap=false,fallShot=false,swiped=false,last
  const states=[]
  try{
    for(let i=0;i<frames;i++){
      const ahead=await page.evaluate(t=>{
        window.filmTime=t
        const r=window.skytrail.run
        return r.upcoming?.kind==='slide'?(r.upcoming.at-r.distance)/r.speed:null
      },i/fps)
      if(caught&&[10,19,48].includes(i))await swipe(client,84,0)
      if(!caught&&!swiped&&ahead!==null&&ahead<.36){
        await swipe(client,0,86)
        swiped=true
      }
      last=await page.evaluate(()=>{
        window.advance(window.t0+window.filmTime*1000)
        const {run:r,actors,camera}=window.skytrail
        const rim=document.getElementById('warning')
        return {frame:Math.round(window.filmTime*24),mode:r.mode,distance:r.distance,lane:r.lateral,
          danger:r.danger,rim:rim.hidden?0:Number(rim.style.opacity),label:document.getElementById('stumble').textContent,
          flash:r.flash,age:r.elapsed-r.lastHit,death:r.death,dt:r.deathT,height:r.height,
          beast:actors.beast.visible,player:actors.player.children[0].visible,roll:camera.rotation.z}
      })
      states.push(last)
      const {data}=await client.send('Page.captureScreenshot',{format:'jpeg',quality:96,fromSurface:true})
      const picture=Buffer.from(data,'base64')
      if(!encoder.stdin.write(picture))await once(encoder.stdin,'drain')
      if(i%24===0)console.log(name,i,last.mode,last.distance.toFixed(2),last.death)
      if(caught&&i===19)writeFileSync(out+'impact.jpg',picture)
      if(caught&&i===37){writeFileSync(out+'danger.jpg',picture);snap=true}
      if(caught&&i===57)writeFileSync(out+'catch.jpg',picture)
      if(!caught&&!fallShot&&last.death==='fall'&&last.dt>.23){
        writeFileSync(out+'fall.jpg',picture)
        fallShot=true
      }
    }
    encoder.stdin.end()
    assert.equal((await done)[0],0)
    const report=await page.evaluate(()=>({events:window.events,vibrations:window.vibrations,voices:window.voices}))
    report.voices=report.voices.map(([v,t])=>[Object.keys(cues).find(k=>cues[k][0]===v)??v,t])
    console.log(name,report.events,report.vibrations)
    writeFileSync(out+name+'.json',JSON.stringify({...report,states,errors},null,2))
    assert.equal(last.death,name)
    assert.deepEqual(errors,[])
    const hasVoice=n=>report.voices.some(([v])=>v===n)
    if(caught){
      assert(snap&&report.events.some(([v])=>v==='hit'))
      assert(states.some(s=>s.beast&&s.rim>0&&s.label&&s.flash>0))
      assert(states.some(s=>!s.player&&s.beast))
      assert(hasVoice('pulse')&&hasVoice('near')&&hasVoice('snarl'))
    }else{
      assert(fallShot&&report.events.some(([v])=>v==='slide'))
      assert(hasVoice('scream'))
    }
    const pcm=Buffer.from(await page.evaluate(renderSound),'base64')
    assert.equal(pcm.length,frames/fps*rate*4)
    writeFileSync(out+name+'.s16',pcm)
  }finally{
    if(!encoder.stdin.writableEnded)encoder.stdin.end()
    await page.close()
  }
}

const browser=await chromium.launch({executablePath:existsSync(chromium.executablePath())?undefined:'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args:['--enable-webgl','--enable-unsafe-swiftshader','--disable-background-timer-throttling']})
try{
  for(const shot of shots){
    if(process.argv[2]&&process.argv[2]!==shot.name)continue
    try{await take(browser,shot)}catch(error){
      if(!/Execution context was destroyed|navigat|reloaded/i.test(error.message))throw error
      console.warn('Page reloaded. Retaking',shot.name)
      await take(browser,shot)
    }
  }
}finally{await browser.close()}

const samples=Buffer.concat(shots.map(shot=>readFileSync(out+shot.name+'.s16')))
const final='output/Skytrail-Pursuit.mp4'
execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',out+'caught.mp4','-i',out+'fall.mp4',
  '-f','s16le','-ar',String(rate),'-ac','2','-i','pipe:0','-filter_complex',
  '[0:v][1:v]concat=n=2:v=1:a=0[v]','-map','[v]','-map','2:a','-c:v','libx264','-preset','fast','-crf','16',
  '-pix_fmt','yuv420p','-c:a','aac','-b:a','160k','-af','afade=t=out:st=6.99:d=0.13',
  '-movflags','+faststart',final],{input:samples,windowsHide:true})
execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',final,'-vf',
  'select=eq(n\\,10)+eq(n\\,19)+eq(n\\,27)+eq(n\\,37)+eq(n\\,48)+eq(n\\,57)+eq(n\\,64)+eq(n\\,110)+eq(n\\,122)+eq(n\\,140),scale=236:-2,tile=5x2',
  '-frames:v','1',out+'contact.jpg'],{windowsHide:true})
console.log('Saved',final)
