// Run with the development server at http://127.0.0.1:5178/.
// All movement is driven by Chromium's touch input, one live contact per stroke.
import { chromium } from 'playwright'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { LANE } from '../web/game.js'

const output = 'output/preview/controls/'
const viewport = { width: 390, height: 844 }
mkdirSync(output, { recursive: true })
const report = { viewport, errors: [], checks: [], cases: {} }
const check = (condition, name) => {
  report.checks.push({ name, pass: !!condition })
  console.log(condition ? 'PASS' : 'FAIL', name)
}
const browser = await chromium.launch({
  executablePath: existsSync(chromium.executablePath()) ? undefined : 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--enable-webgl','--enable-unsafe-swiftshader','--disable-background-timer-throttling']
})

function prepare() {
  localStorage.setItem('skytrail.taught', JSON.stringify(['jump','slide','turn','move']))
  localStorage.setItem('skytrail.silent','yes')
  const raf = window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame = callback => {
    if (callback.name !== 'frame') return raf(callback)
    window.advance = callback
    return 0
  }
}

function observe() {
  const {run} = window.skytrail
  // Align game time, performance.now() and CDP timestamps. Screenshot latency
  // must not make a fast sweep look like the start of an intentional drag.
  let clock = performance.now()
  const origin = performance.timeOrigin
  window.advance(clock)
  Object.defineProperty(performance,'now',{ value: () => clock })
  let start = clock
  window.step = ms => {
    for (let left = ms; left > 0; left -= 40) window.advance(clock += Math.min(40,left))
    return (origin + clock) / 1000
  }
  window.state = () => ({
    ms:Math.round(clock-start), mode:run.mode, distance:run.distance, lateral:run.lateral, target:run.target,
    jump:run.jump, height:run.height, slide:run.slide, stumble:run.stumble, lastHit:run.lastHit, death:run.death
  })
  window.clearLog = () => {
    window.log = { touch:[], actions:[], internal:[] }
    start = clock
    return (origin + clock) / 1000
  }
  window.clearLog()
  const canvas = document.getElementById('world')
  for (const type of ['pointerdown','pointermove','pointerup','pointercancel']) {
    canvas.addEventListener(type,e => {
      window.log.touch.push({
        type, x:e.clientX, y:e.clientY, id:e.pointerId, trusted:e.isTrusted && e.pointerType==='touch',
        ms:Math.round(clock-start), timeStamp:e.timeStamp
      })
    },true)
  }
  // The landing tick may queue a slide internally. Record it separately
  // from finger input, and count horizontal act -> move chains only once.
  let depth = 0
  for (const method of ['act','move']) {
    const original = run[method]
    run[method] = function(...args) {
      const name = method==='move' ? (args[0] > 0 ? 'right' : 'left') : args[0]
      const e = window.event
      const touch = e?.isTrusted && e.pointerType==='touch'
      if (depth===0) window.log[touch?'actions':'internal'].push({ method,name,...window.state() })
      depth++
      try { return Reflect.apply(original,this,args) } finally { depth-- }
    }
  }
}

async function board(frames) {
  const page = await browser.newPage({ viewport:{width:1664,height:1058} })
  const parts = frames.map(({image,label,ms},i) => {
    const steps = ['M54 50V12','M54 12H16','M16 12V50','M16 50H54']
    return `<article>
      <img src="data:image/png;base64,${image.toString('base64')}">
      <footer>
        <svg viewBox="0 0 68 62"><path d="M54 50V12H16V50H54" stroke="#405467"/>
          <path d="${steps.slice(0,i+1).join('')}" stroke="#f2bc47"/>
          <circle cx="${[54,16,16,54][i]}" cy="${[12,12,50,50][i]}" r="6" fill="#fff9db"/>
        </svg>
        <span>${label}</span><small>${ms} ms</small>
      </footer>
    </article>`
  }).join('')
  await page.setContent(`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
    <style>
      *{margin:0;box-sizing:border-box}
      body{background:#11202e;color:#f4fbff;padding:0 28px;font:700 24px "Microsoft YaHei",sans-serif}
      header,main,footer{display:flex;align-items:center;justify-content:space-between}
      header{height:102px}h1{font-size:35px}b{color:#ffc950;margin-right:18px}
      p,small{color:#c3d8e7;font-weight:500;font-size:21px}
      img{display:block;width:390px;height:844px}
      footer{height:91px;background:#1b3041;padding:0 20px 0 12px}
      svg{width:62px;fill:none;stroke-width:5;stroke-linecap:round}
      span{flex:1;padding-left:14px}small{font:500 20px Consolas,monospace}
    </style>
    <header><h1><b>云桥疾行</b>单指连续滑动</h1><p>全程不抬手　·　每段 96 毫秒　·　画面时间从落指算起</p></header>
    <main>${parts}</main></html>`)
  await page.screenshot({ path:output+'gesture.jpg',quality:96 })
  await page.close()
}

try {
  const page = await browser.newPage({viewport, hasTouch:true, isMobile:true})
  page.on('pageerror',e=>report.errors.push(e.message))
  await page.route('**/@vite/client*',r=>r.fulfill({contentType:'text/javascript',body:'export {}'}))
  await page.addInitScript(prepare)
  await page.goto('http://127.0.0.1:5178/')
  await page.waitForFunction(()=>!!(window.skytrail?.run && window.advance))
  await page.evaluate(observe)
  const client = await page.context().newCDPSession(page)
  let timestamp, x, y
  const state = () => page.evaluate(()=>window.state())
  const advance = async ms => { timestamp=await page.evaluate(n=>window.step(n),ms) }
  async function reset() {
    timestamp = await page.evaluate(()=>{
      const {run,track}=window.skytrail
      run.reset(9)
      track.sync(run.course.segments)
      document.getElementById('start').click()
      window.step(960)
      return window.clearLog()
    })
  }
  const touch = type => client.send('Input.dispatchTouchEvent',{
    type,timestamp,touchPoints:type==='touchEnd'||type==='touchCancel'?[]:[{x,y,id:1,radiusX:3,radiusY:3,force:1}]
  })
  const begin = (px,py) => {x=px; y=py; return touch('touchStart')}
  const lift = () => touch('touchEnd')
  async function line(dx,dy,steps=6,ms=16) {
    const x0=x,y0=y
    for(let i=1;i<=steps;i++) {
      await advance(ms)
      x=x0+dx*i/steps
      y=y0+dy*i/steps
      await touch('touchMove')
    }
  }
  async function collect(name) {
    const result = await page.evaluate(()=>({...window.log,final:window.state()}))
    report.cases[name]=result
    return result
  }
  const inputs = log=>log.actions.map(a=>a.name).join(',')
  const clear = s=>s.mode==='running' && !s.death && s.lastHit<0 && s.stumble<0
  const centred = s=>Math.abs(s.lateral)<.06 && Math.abs(s.target)<.01
  const frames=[]
  async function capture(name,label) {
    const s=await state()
    const image=await page.screenshot({path:output+name+'.png'})
    frames.push({image,label,ms:s.ms})
    return s
  }

  await reset()
  await begin(258,588)
  await line(0,-126)
  const jumping=await capture('jump','上划起跳')
  await line(-126,0)
  const left=await capture('left','空中左移')
  await line(0,126)
  const down=await state()
  await line(126,0)
  const sliding=await capture('slide','下划滑铲')
  await advance(256)
  const middle=await capture('centre','右划回中')
  await lift()
  await advance(125)
  const loop=await collect('loop')
  loop.samples={jumping,left,down,sliding,middle}
  const times=loop.actions.map(a=>a.ms)
  console.log('Single-contact input',inputs(loop),times)
  check(loop.touch.every(e=>e.trusted) && new Set(loop.touch.map(e=>e.id)).size===1 &&
    loop.touch.filter(e=>e.type==='pointerdown').length===1 &&
    loop.touch.filter(e=>e.type==='pointerup').length===1 &&
    loop.touch.filter(e=>e.type==='pointermove').length===24 &&
    loop.touch[0].type==='pointerdown' && loop.touch.at(-1).type==='pointerup' &&
    loop.touch.at(-1).ms>=middle.ms,'One trusted finger, continuous movement, one release')
  check(inputs(loop)==='jump,left,slide,right','One command per direction in order')
  check(times.length===4 && times.slice(1).every((t,i)=>t-times[i]>=80 && t-times[i]<=105),'Corner timing')
  check(jumping.jump>0 && jumping.height>.15 && left.height>.25 && left.lateral<-.2 &&
    left.target<-.95*LANE,'Jump then move left while airborne')
  check(down.height<left.height*.7 && down.lateral<-.75*LANE &&
    sliding.height<.04 && sliding.slide>=0 && sliding.jump<0,
    'Down swipe forces a quick landing into the slide')
  check(centred(middle) && centred(loop.final) && clear(loop.final) && loop.final.slide>0,
    'Right swipe returns to centre without a hit or release repeat')
  check(loop.internal.every(a=>a.name==='slide') && loop.internal.length<=1,'No duplicate internal commands')

  await reset()
  await begin(53,575)
  await line(270,0,18,20)
  await advance(100)
  await lift()
  await advance(64)
  const long=await collect('long')
  check(inputs(long)==='right' && clear(long.final) && Math.abs(long.final.lateral-LANE)<.03,
    'A long straight swipe only moves one lane')
  await begin(145,575)
  await line(115,0)
  await lift()
  await advance(40)
  const again=await collect('reswipe')
  check(inputs(again)==='right,right' && again.final.lastHit>=0 && again.final.stumble>=0 && !again.final.death,
    'A fresh outward swipe after release causes exactly one rail hit')

  await reset()
  await begin(210,575)
  await line(0,-9,2)
  await page.keyboard.press('Escape')
  await advance(32)
  const paused=await state()
  await page.keyboard.press('Escape')
  await advance(32)
  await line(0,-118)
  await lift()
  await advance(32)
  const cancelled=await collect('pause')
  check(paused.mode==='paused' && clear(cancelled.final) && inputs(cancelled)==='' && cancelled.final.jump<0,
    'Pause cancels the unfinished gesture even after resuming')
  await begin(210,575)
  await line(0,-115)
  await lift()
  await advance(60)
  const resumed=await collect('resume')
  check(inputs(resumed)==='jump' && resumed.final.height>.2,'New contact works after resuming')
  check(!report.errors.length,'No browser errors')
  if(report.checks.every(c=>c.pass)) await board(frames)
  else console.error('See',output+'report.json')
  assert.deepEqual(report.checks.filter(c=>!c.pass).map(c=>c.name),[])
} finally {
  writeFileSync(output+'report.json',JSON.stringify(report,null,2))
  await browser.close()
}
