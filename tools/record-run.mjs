// Deterministic playthrough. Real game rendering + Web Audio, no device recording.
import {chromium} from 'playwright'
import {existsSync, mkdirSync} from 'node:fs'
import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {strict as assert} from 'node:assert'
const fps=24,seconds=27.5,dir='output/preview/game/'
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({executablePath:existsSync(chromium.executablePath())?undefined:'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args:['--enable-webgl','--enable-unsafe-swiftshader','--disable-background-timer-throttling']})
const encoder=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-framerate',String(fps),'-c:v','mjpeg','-i','-','-c:v','libx264','-preset','veryfast','-crf','17','-pix_fmt','yuv420p',dir+'route-silent.mp4'],{stdio:['pipe','ignore','inherit'],windowsHide:true})
const done=once(encoder,'exit')
try{
  const page=await browser.newPage({viewport:{width:392,height:844},deviceScaleFactor:1.5,hasTouch:true,isMobile:true})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
  page.on('console',m=>{if(m.type()==='error'||m.text().includes('decoding failed'))console.log(m.text().slice(0,180))})
  await page.addInitScript(seconds=>{
    const raf=window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame=cb=>{
      if(cb.name!=='frame')return raf(cb)
      window.advance=cb
    window.t0??=performance.now()
      return 0
    }
    window.filmTime=0
    window.AudioContext=class extends OfflineAudioContext{
      constructor(){
        super(2,Math.ceil(seconds*48000),48000)
        window.renderAudio=this
      }
      get currentTime(){return window.filmTime}
      resume(){return Promise.resolve()}
      suspend(){return Promise.resolve()}
    }
    const start=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args){
      if(this.loop)window.audioReady=true
      return start.apply(this,args)
    }
  },seconds)
  await page.goto('http://127.0.0.1:5178/')
  await page.waitForFunction(()=>window.skytrail?.run&&window.advance!==undefined)
  await page.evaluate(()=>{
    const {run,track}=window.skytrail
    run.reset(1)
    track.sync(run.course.segments)
    document.getElementById('start').click()
  })
  await page.waitForFunction(()=>window.audioReady===true,null,{timeout:5500})
  const client=await page.context().newCDPSession(page)
  for(let i=0;i<fps*seconds;i++){
    const s=await page.evaluate(t=>{
      window.filmTime=t
      const r=window.skytrail.run,o=r.upcoming
      if(r.canTurn&&!r.queued&&r.remaining/r.speed<.67)r.act(r.segment.turn>0?'right':'left')
      if(o&&!o.input){
        const left=(o.at-r.distance)/r.speed
        if(['edge','piston','gate'].includes(o.kind)){
          const lane=o.kind==='piston'?-o.side:o.side
          if(left<1.02){
            const sign=Math.sign(lane*1.38-r.target)
            if(sign) r.act(sign>0?'right':'left')
            o.input=true
          }
        }else if(left<(o.kind==='slide'?.35:.397)){
          r.act(o.kind==='slide'?'slide':'jump')
          o.input=true
        }
      }
      if(!r.canTurn&&r.segment.obstacles.some(k=>k.kind==='edge'&&r.distance>k.at+4.6&&r.distance<k.at+6)&&r.target!==0)r.act(r.target<0?'right':'left')
      window.advance(window.t0+1000*t)
      return [r.mode,r.distance,r.lastHit,r.turnCount]
    },i/fps)
    assert.equal(s[0],'running');assert.equal(s[2],-10)
    const {data}=await client.send('Page.captureScreenshot',{format:'jpeg',quality:94,fromSurface:true})
    if(!encoder.stdin.write(Buffer.from(data,'base64')))await once(encoder.stdin,'drain')
    if(i%96===0)console.log(i,s)
  }
  encoder.stdin.end()
  assert.equal((await done)[0],0)
  const pcm=await page.evaluate(async()=>{
    const audio=await window.renderAudio.startRendering()
    const int16=new Int16Array(audio.length*2)
    for(let i=0;i<2;i++){
      const channel=audio.getChannelData(i)
      for(let j=0;j<audio.length;j++)int16[2*j+i]=Math.min(32767,Math.max(-32767,Math.round(channel[j]*32767)))
    }
    const bytes=new Uint8Array(int16.buffer)
    let str=''
    for(let k=0;k<bytes.length;k+=16384)str+=String.fromCharCode(...bytes.subarray(k,k+16384))
    return btoa(str)
  })
  execFileSync('ffmpeg',['-loglevel','error','-y','-i',dir+'route-silent.mp4','-f','s16le','-ar','48000','-ac','2','-i','pipe:0','-c:v','copy','-c:a','aac','-b:a','160k','-af','afade=t=out:st='+(seconds-.4)+':d=0.39','-movflags','+faststart','output/Skytrail-Run.mp4'],{input:Buffer.from(pcm,'base64')})
  assert.equal(errors.length,0)
  console.log('Preview saved.')
}finally{if(!encoder.stdin.writableEnded)encoder.stdin.end();await browser.close()}
