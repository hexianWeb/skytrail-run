// Only the first tap starts Web Audio. Use one decoded, lossless bank so that
// multiple footsteps, pickups and a voice can overlap without networking.
export function audio(){
  const read=async name=>{
    const r=await fetch(window.SKY_ASSETS?.[name]||'./audio/'+name)
    if(!r.ok)throw Error('Missing sound '+name)
    return name.endsWith('json')?r.json():r.arrayBuffer()
  }
  const data=Promise.all([read('cues.json'),read('bank.wav'),read('valley.mp3')]).catch(err=>{
    console.warn('Sound bank unavailable',err)
    return null
  })
  let ctx,bus,bank,cues,music,bed,decoding,enabled=true,running=false,paused=false
  let gem=0,jumps=0,distant=0,beat=-1,musicGain,farGain
  // One trim for both surfaces, including the shoe layer of a landing or stumble.
  const stepGain=.35
  function step(r,foot,level,rate,delay=0,pan=0){
    cue('step-'+(r.segment.wood?'wood':'stone')+(foot+1),level*stepGain,rate,delay,pan)
  }
  const voices=new Set()
  try{enabled=localStorage.getItem('skytrail.silent')!=='yes'}catch{}
  function stop(){
    if(bed){bed.stop();bed.disconnect();bed=musicGain=null}
    for(const v of voices){v.stop();v.disconnect()}
    voices.clear()
    farGain=null
  }
  function startMusic(){
    if(!music||bed||!running||!enabled||paused)return
    bed=ctx.createBufferSource()
    bed.buffer=music;bed.loop=true
    const volume=musicGain=ctx.createGain()
    volume.gain.value=.345
    bed.connect(volume).connect(bus)
    bed.onended=()=>volume.disconnect()
    bed.start()
  }
  function duck(level,hold){
    if(!musicGain)return
    const t=ctx.currentTime,g=musicGain.gain
    g.cancelScheduledValues(t)
    g.setValueAtTime(g.value,t)
    g.linearRampToValueAtTime(level,t+.032)
    g.setValueAtTime(level,t+hold)
    g.linearRampToValueAtTime(.345,t+hold+.42)
  }
  function heartbeat(strength){
    // A short falling pitch on each beat leaves the midrange to the growl.
    for(const delay of [0,.17]){
      const source=ctx.createOscillator(),gain=ctx.createGain(),t=ctx.currentTime+delay
      const vol=(delay ? .17 : .26)*strength
      source.type='triangle'
      source.frequency.setValueAtTime(delay?189:225,t)
      source.frequency.exponentialRampToValueAtTime(delay?72:91,t+.087)
      gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(vol,t+.012)
      gain.gain.exponentialRampToValueAtTime(.0001,t+.155)
      source.connect(gain).connect(bus)
      voices.add(source)
      source.onended=()=>{voices.delete(source);source.disconnect();gain.disconnect()}
      source.start(t);source.stop(t+.16)
    }
  }
  function activate(){
    if(!enabled)return
    try{
      if(!ctx){
        ctx=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'})
        bus=ctx.createDynamicsCompressor()
        bus.threshold.value=-9;bus.knee.value=6;bus.ratio.value=5
        bus.attack.value=.004;bus.release.value=.13
        bus.connect(ctx.destination)
        const unlock=ctx.createBufferSource()
        unlock.buffer=ctx.createBuffer(1,1,ctx.sampleRate)
        unlock.connect(bus);unlock.start()
      }
      if(ctx.state!=='running')ctx.resume().catch(()=>{})
      decoding??=data.then(async files=>{
        if(!files)return
        const [index,fx,tune]=files
        cues=index
        bank=await ctx.decodeAudioData(fx)
        music=await ctx.decodeAudioData(tune)
        startMusic()
      }).catch(err=>console.warn('Audio decoding failed',err))
      startMusic()
    }catch(err){console.warn('Audio unavailable',err)}
  }
  function cue(name,level=1,rate=1,delay=0,pan=0){
    if(!enabled||!bank||paused||(ctx.state==='running'&&voices.size>=26))return
    const [offset,length]=cues[name]
    const src=ctx.createBufferSource(),volume=ctx.createGain()
    src.buffer=bank
    src.playbackRate.value=rate
    volume.gain.value=level
    src.connect(volume)
    const stereo=pan&&ctx.createStereoPanner?ctx.createStereoPanner():null
    if(stereo){stereo.pan.value=pan;volume.connect(stereo).connect(bus)}
    else volume.connect(bus)
    voices.add(src)
    src.onended=()=>{voices.delete(src);src.disconnect();volume.disconnect();stereo?.disconnect()}
    src.start(ctx.currentTime+delay,offset,length)
    return volume.gain
  }
  function play(event,p,r){
    switch(event){
    case 'start':
      stop()
      running=true;paused=false;gem=0;beat=-1
      activate()
      break
    case 'pause':
      paused=true
      ctx?.suspend().catch(()=>{})
      break
    case 'resume':
      paused=false;activate()
      break
    case 'home':
      running=paused=false;stop()
      break
    case 'over':
      running=false;stop()
      if(r.knocked)cue('hit',.69)
      if(r.death==='fall'){
        cue('scream',1.2,.99,r.knocked?.075:.028)
        cue('shaft',.25,.64,.14)
      }else{
        cue('hit',.81,.74)
        cue('snarl',1.02,.84,.075)
      }
      break
    case 'finish':
      running=false;stop()
      for(let i=0;i<4;i++)cue('pickup',.55,[.84,1,1.26,1.5][i],.115*i)
      break
    case 'pickup':{
      const pitch=({gold:1,iron:.82,emerald:1.25,diamond:1.52})[p.kind]
      cue('pickup',.18,pitch*[.83,.86,.91,.86][gem++%4])
      if(p.kind==='diamond')cue('pickup',.14,1.75,.072)
      break
    }
    case 'jump':
      cue('jump',.38,1.16)
      cue(jumps++%2?'hop':'effort',.64,.98+Math.random()*.055)
      break
    case 'slide':
      cue('slide',.54,.80)
      cue('exhale',.67,.92+Math.random()*.04)
      break
    case 'land':cue('land',.57,.94);step(r,0,.55,.85);break
    case 'turn':cue('turn',.5,.94);break
    case 'piston':cue('piston',.65,.83);cue('chop',.3,.86,.15);break
    case 'power':
      cue('relay',.5,1.35);duck(.224,.42)
      break
    case 'push':
      cue('shaft',.63,1.8);cue('piston',.53,1.27)
      break
    case 'lock':
      cue('thunk',.82,.86);cue('clank',.68,.78,.006);cue('relay',.27,1.2,.057)
      break
    case 'volley':
      cue('piston',.5,1.15)
      for(let i=0;i<5;i++)cue('knifeSlice',.36,1.52+i*.035,i*.225,i%2?.72:-.72)
      break
    case 'primeArrows':cue('relay',.53,1.46);break
    case 'upVolley':
      cue('piston',.52,1.23)
      for(let i=0;i<9;i++)cue('knifeSlice',.28,1.45+(i%3)*.12,.18*i,(i%2?.21:-.21)-p*.34)
      break
    case 'farRoar':
      farGain=cue(distant++%2?'far2':'far',p ? .29 : .37,.94+Math.random()*.12,0,distant%2?-.34:.34)
      break
    case 'hit':
      farGain?.setTargetAtTime(0,ctx.currentTime,.026)
      cue('hit',.96);step(r,1,.44,.83,.11)
      cue('near',1.16,.98,.19,r.lateral>.45?-.24:.24)
      duck(.095,1.5);beat=-1
      break
    case 'bite':cue('chop',.68,.81);cue('hit',.47,.64,.027);break
    }
  }
  function update(r,foot){
    if(!enabled||!bank||r.mode!=='running')return
    const n=Math.floor((r.elapsed-r.lastHit)/.78)
    if(r.danger>.57&&n!==beat){
      heartbeat(.65+.35*r.danger);beat=n
    }
    if(foot!==undefined)step(r,foot,r.segment.wood ? .52 : .6,.98+Math.random()*.05,0,foot ? -.19 : .19)
  }
  return {activate,play,update,get enabled(){return enabled},toggle(){
    enabled=!enabled
    try{localStorage.setItem('skytrail.silent',enabled?'no':'yes')}catch{}
    if(enabled&&!paused){activate();cue('pickup',.38,1.29)}
    else stop()
  }}
}
