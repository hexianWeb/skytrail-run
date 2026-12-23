import {clamp,ease} from './game.js'

// One small, deterministic texture. The pattern stays still during the pulse
// and keeps its square pixels across phone rotations.
function paintRim(canvas,w,h){
  canvas.width=w
  canvas.height=h
  const ctx=canvas.getContext('2d')
  if(!ctx)return
  let seed=925
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const unit=Math.min(w,h)
  function strip(width,...transform){
    ctx.setTransform(...transform)
    for(let x=0;x<width;){
      const span=1+Math.floor(random()*4)
      const corner=1-ease(Math.min(x,width-x)/(.31*unit))
      const depth=1+Math.floor(random()*(1.5+4*corner))
      ctx.fillStyle=random()<.28?'#ff7247':'#fa2831'
      ctx.globalAlpha=.53+.35*random()
      ctx.fillRect(x,0,span,depth)
      ctx.fillStyle='#ec1230'
      ctx.globalAlpha=.25+.3*random()
      ctx.fillRect(x,depth,span,1+Math.floor(random()*(1+3*corner)))
      // Isolated chips fade inwards and cluster near the four corners.
      const reach=unit*(.085+.085*corner)
      for(let i=0;i<1+3*corner;i++){
        const y=depth+1+Math.floor(random()*Math.max(0,reach-depth-2))
        ctx.globalAlpha=.78*clamp(1-y/reach)
        ctx.fillStyle=random()<.25?'#ff9b67':'#ff2637'
        ctx.fillRect(x+Math.floor(span*random()),y,1+Math.floor(random()*2),1)
      }
      x+=span
    }
  }
  strip(w,1,0,0,1,0,0)
  strip(w,-1,0,0,-1,w,h)
  strip(h,0,1,-1,0,w,0)
  strip(h,0,-1,1,0,0,h)
}

function pulse(age){
  const phase=age%.78
  const beat=t=>1-ease(Math.abs(t)/(t<0 ? .062 : .154))
  return beat(phase>.39?phase-.78:phase)+.65*beat(phase-.17)
}

function opacity(node,value){
  const next=String(Math.round(100*clamp(value))/100)
  if(node.style.opacity!==next)node.style.opacity=next
}

export function dangerOverlay(rim,label){
  const canvas=rim.querySelector('canvas')
  const impact=rim.querySelector('i')
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let lastDanger=-1,intensity=0
  return run=>{
    const running=run.mode==='running'
    const danger=running&&run.danger>.57
    if(!danger&&rim.hidden)return
    const text=danger?'追兵逼近':''
    if(label.textContent!==text)label.textContent=text
    if(!danger){
      const fade=running?1-ease((run.time-lastDanger)/.29):0
      opacity(rim,intensity*fade)
      if(!fade){
        rim.hidden=true
        opacity(impact,0)
      }
      return
    }
    const width=innerWidth,height=innerHeight
    const scale=Math.min(88/Math.min(width,height),240/Math.max(width,height))
    const w=Math.round(width*scale),h=Math.round(height*scale)
    if(canvas.width!==w||canvas.height!==h)paintRim(canvas,w,h)
    if(rim.hidden)rim.hidden=false
    lastDanger=run.time
    const level=clamp((run.danger-.57)/.43)
    const flash=reduced.matches?0:clamp(run.flash/.31)
    const beat=reduced.matches?0:pulse(Math.max(0,run.elapsed-run.lastHit))
    intensity=.4+.12*level+.21*beat+.3*flash*flash
    opacity(rim,intensity)
    const side=String(run.hitSide||0)
    if(flash&&rim.dataset.side!==side)rim.dataset.side=side
    opacity(impact,flash*flash)
  }
}
