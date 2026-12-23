import {chromium} from 'playwright'
import {existsSync, readFileSync,writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
// Capture this page's Web Audio mix alone, without accessing a microphone.
const browser=await chromium.launch({executablePath:existsSync(chromium.executablePath())?undefined:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--enable-webgl','--enable-unsafe-swiftshader']})
try{
const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
page.setDefaultTimeout(6500)
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.on('console',m=>{if(m.type()==='error'||m.text().includes('decoding failed'))errors.push(m.text().slice(0,180))})
await page.addInitScript(()=>{
  window.played=[]
  window.levels=[]
  const targets=new WeakMap()
  const start=AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start=function(t,o,len){
    if(this.buffer.length>1){
      window.played.push(this.loop?'music':o)
      if(!this.loop)window.levels.push([o,targets.get(this)?.gain.value])
    }
    return start.apply(this,arguments)
  }
  const connect=AudioNode.prototype.connect
  AudioNode.prototype.connect=function(dest){
    if(this instanceof AudioBufferSourceNode&&dest instanceof GainNode)targets.set(this,dest)
    if(dest===this.context.destination&&this instanceof DynamicsCompressorNode){
      const ctx=window.mix=this.context
      const dest=ctx.createMediaStreamDestination()
      const recording=window.rec=new MediaRecorder(dest.stream)
      const chunks=[]
      recording.ondataavailable=e=>chunks.push(e.data)
      recording.start()
      window.done=()=>new Promise(resolve=>{
        recording.onstop=async()=>resolve(Array.from(new Uint8Array(await new Blob(chunks).arrayBuffer())))
        recording.stop()
      })
      connect.call(this,dest)
    }
    return connect.apply(this,arguments)
  }
})
const url=process.env.GAME_URL||pathToFileURL(path.resolve('output/Skytrail.html')).href
await page.goto(url)
await page.waitForSelector('body[data-mode="ready"]')
await page.tap('#start')
await page.waitForFunction(()=>window.played.includes('music'),null,{timeout:9000})
await page.waitForFunction(()=>window.played.length>=3)
await page.keyboard.press('ArrowDown')
await page.waitForTimeout(450)
await page.keyboard.press('ArrowUp')
await page.waitForTimeout(860)
await page.keyboard.press('ArrowUp')
await page.waitForTimeout(620)
const samples=JSON.parse(readFileSync('public/audio/cues.json'))
const played=await page.evaluate(()=>window.played)
const sounds=Object.keys(samples).filter(name=>played.includes(samples[name][0]))
console.log('Mix',sounds,'loops',played.filter(x=>x==='music').length)
for(const cue of ['exhale','effort','hop','pickup','jump','slide'])assert.ok(sounds.includes(cue),'played '+cue)
assert.ok(sounds.some(cue=>cue.startsWith('step-stone')))
const steps=(await page.evaluate(()=>window.levels)).filter(([o])=>[samples['step-stone1'][0],samples['step-stone2'][0]].includes(o)).map(([,v])=>v)
assert.ok(steps.every(level=>level<=.21001)&&steps.some(level=>Math.abs(level-.21)<1e-5))
console.log('Shoe layer levels',steps.map(n=>n.toFixed(3)).join(', '))
await page.tap('#pause')
await page.waitForFunction(()=>window.mix.state==='suspended')
await page.tap('#sound')
assert.equal(await page.getAttribute('#sound','aria-pressed'),'false')
await page.tap('#sound')
assert.equal(await page.getAttribute('#sound','aria-pressed'),'true')
await page.tap('#again')
await page.waitForFunction(()=>window.mix.state==='running')
const bytes=await page.evaluate(()=>window.done())
assert.ok(bytes.length>3700)
writeFileSync('output/preview/game/mix.webm',Buffer.from(bytes))
assert.deepEqual(errors,[])
console.log('Music, samples, pause/resume & mute check passed in',url.startsWith('file:')?'offline build':'LAN build')
}finally{await browser.close()}
