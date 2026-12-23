import {LANE,RUN_TIME} from './game.js'
import {createGestures} from './gestures.js'
import {dangerOverlay} from './danger.js'

const $=id=>document.getElementById(id)
const letters=['11111 10000 11111 00001 11111','10001 10010 11100 10010 10001','10001 01010 00100 00100 00100','11111 00100 00100 00100 00100','11110 10001 11110 10100 10010','01110 10001 11111 10001 10001','111 010 010 010 111','10000 10000 10000 10000 11111']
const logo=$('skytrail')
let col=0
for(const letter of letters){
  const lines=letter.split(' ')
  lines.forEach((row,y)=>[...row].forEach((n,x)=>{
    if(n==='1'){const e=document.createElementNS('http://www.w3.org/2000/svg','rect')
      for(const [a,v] of Object.entries({x:col+x,y,width:1.04,height:1.04}))e.setAttribute(a,v)
      logo.append(e)}
  }))
  col+=lines[0].length+2
}
logo.setAttribute('viewBox','0 0 '+(col-2)+' 5')
const put=(name,text)=>{const e=$(name);if(e.textContent!==String(text))e.textContent=text}
function mode(value){if(document.body.dataset.mode!==value)document.body.dataset.mode=value}
export function controls(run,sound,reset){
  const updateDanger=dangerOverlay($('warning'),$('stumble'))
  let pointer=null,best=0,z=0
  try{best=Number(localStorage.getItem('skytrail.best'))||0}catch{}
  const setSound=()=>$('sound').setAttribute('aria-pressed',String(sound.enabled))
  setSound()
  function start(){sound.activate();run.start()}
  $('start').onclick=start
  $('sound').onclick=()=>{sound.toggle();setSound()}
  $('pause').onclick=()=>run.pause()
  $('again').onclick=()=>{
    sound.activate()
    if(run.mode==='paused')run.resume()
    else {reset();start()}
  }
  $('home').onclick=()=>reset()
  const canvas=$('world')
  const gestures=createGestures(run,()=>Math.min(innerWidth,innerHeight))
  function release(){
    gestures.cancel()
    pointer=null
  }
  canvas.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button>0||run.mode!=='running')return
    canvas.setPointerCapture(e.pointerId)
    pointer=e.pointerId
    gestures.begin(e.clientX,e.clientY,e.timeStamp)
  })
  canvas.addEventListener('pointermove',e=>{
    if(e.pointerId!==pointer||run.mode!=='running')return
    // Some browsers merge several moves into a frame, including a corner.
    const points=e.getCoalescedEvents?.()
    if(points?.length){
      for(const p of points)gestures.move(p.clientX,p.clientY,p.timeStamp)
    }else gestures.move(e.clientX,e.clientY,e.timeStamp)
  })
  for(const ev of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(ev,e=>{
    if(e.pointerId!==pointer)return
    if(ev==='pointerup'&&run.mode==='running')gestures.end(e.clientX,e.clientY,e.timeStamp)
    release()
  })
  const keyMap={ArrowUp:'jump',KeyW:'jump',Space:'jump',ArrowDown:'slide',KeyS:'slide',ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right'}
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey||e.repeat)return
    const code=e.code
    if(code==='Escape'||code==='KeyP'){run.mode==='paused'?run.resume():run.pause();return}
    if(code==='KeyM'){sound.toggle();setSound();return}
    if(!keyMap[code]&&code!=='Enter'&&code!=='KeyR')return
    if(code==='Enter'&&document.activeElement?.tagName==='BUTTON')return
    e.preventDefault()
    if(run.mode==='ready'){start();return}
    if(run.mode==='paused'){if(code==='Space'||code==='Enter')run.resume();return}
    if(run.mode==='over'||run.mode==='finish'){
      if(code==='Space'||code==='Enter'||code==='KeyR'){reset();start()}
      return
    }
    run.act(keyMap[code])
  })
  window.addEventListener('blur',()=>run.pause())
  document.addEventListener('visibilitychange',()=>{if(document.hidden)run.pause()})
  function event(name,p){
    if(name==='pickup')z=1
    if(name==='over'||name==='finish'){
      best=Math.max(best,Math.floor(run.distance))
      try{localStorage.setItem('skytrail.best',String(best))}catch{}
    }
    if(name==='pause'||name==='start'||name==='over'||name==='resume'||name==='finish')release()
  }
  const mobile=matchMedia('(pointer:coarse)').matches
  const cue=$('cue')
  const shown=new Set()
  try{for(const key of JSON.parse(localStorage.getItem('skytrail.taught')||'[]'))shown.add(key)}catch{}
  let teaching=null
  function hint(){
    const next=run.upcoming
    let lesson='',sign='',label='',target=next
    if(run.canTurn){
      if(!run.queued){
        target=run.segment
        if(run.segment.fork){
          lesson='fork';sign='← →';label='左右任选'
        }else{
          lesson='turn';sign=run.segment.turn===1?'→':'←'
          label=run.segment.turn===1?'右转':'左转'
          if(!mobile)label+='键转弯'
        }
      }
    }else if(next){
      const left=(next.at-run.distance-(next.kind==='edge'?next.len*.5:0))/run.speed
      if(left>0&&left<1.45){
        if(['edge','piston','gate'].includes(next.kind)){
          const dx=(next.kind==='piston'?-next.side:next.side)*LANE-run.target
          if(Math.abs(dx)>.6){
            lesson='move';sign=dx>0?'→':'←';label=dx>0?'靠右':'靠左'
          }
        }else if(next.kind==='slide'){
          if(left<.73&&run.slide<0){lesson='slide';sign='↓';label='滑铲'}
        }else if(left<.76&&run.jump<0){
          lesson='jump';sign='↑';label='起跳'
        }
      }
    }
    // Keep the first hint on screen until the input or the obstacle. Replays,
    // a mirrored lane, or the same gesture on a new shape must not re-teach it.
    if(lesson&&teaching===target)return
    teaching=null
    cue.hidden=true
    if(!lesson||shown.has(lesson))return
    teaching=target
    shown.add(lesson)
    try{localStorage.setItem('skytrail.taught',JSON.stringify([...shown]))}catch{}
    cue.hidden=false
    put('cueSign',sign);put('cueText',label)
  }
  function update(dt){
    const m=run.mode
    updateDanger(run)
    if(m==='over'&&run.deathT<(run.death==='caught'?1.28:.9)){mode('dying');return}
    if(m==='over'||m==='finish'||m==='paused'){
      const paused=m==='paused',success=m==='finish'
      mode(paused?'paused':'result')
      put('caption',paused?'暂时休息':success?'旅途完成':'本局结束')
      put('headline',paused?'已暂停':success?'冲出了山谷':run.burned?'落入岩浆':run.death==='fall'?'跌下云桥':'被追上了')
      put('reason',paused?'准备好后，继续向前跑':success?'坚持了五分半，成功甩开追兵':run.reason)
      put('distanceEnd',Math.floor(run.distance));put('pointsEnd',run.score)
      put('best','矿物点数 '+run.ore+'　·　最远 '+Math.max(best,Math.floor(run.distance))+' 米')
      put('again',paused?'继续奔跑':'再跑一局')
      return
    }
    mode(m)
    if(m!=='running')return
    hint()
    put('metres',Math.floor(run.distance));put('ore',run.ore)
    z=Math.max(0,z-dt*8)
    $('purse').style.transform='scale('+(1+.12*z)+')'
    $('progressBar').style.transform='scaleX('+run.elapsed/RUN_TIME+')'
  }
  return {event,update}
}
