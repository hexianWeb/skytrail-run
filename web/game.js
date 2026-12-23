// The simulation is independent of render frame rate. Distances are measured along
// the bridge centreline. A positive lateral offset always means the runner's right.
export const RUN_TIME=330, LANE=1.38
// First part of each exit is part of the junction, not a second running level.
export const FORK_APRON=16
const JUMP_SECONDS=.78
const PIER_LENGTH=4
const distantCallDelay=roll=>6+3*roll()
export const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x))
export const ease=x=>{x=clamp(x);return x*x*(3-2*x)}
export const weight={iron:1,gold:2,emerald:4,diamond:8}
// A short opening ramp, then a much gentler climb throughout the valley.
// The generator, runner and camera use the same centreline distance.
// Match 1 km of the previous phone build: v² = 7.6² + 2 · (4.6/285) · 1000.
export const START_SPEED=9.49, MAX_SPEED=19.21
export const GATE_WARN=1.87,GATE_DELAY=.20,GATE_STROKE=.105
export const stepRate=speed=>clamp(1+(speed-START_SPEED)*.052,.82,1.46)
export function speedAt(metres){
  const d=Math.max(0,metres)
  return Math.min(MAX_SPEED,START_SPEED+2*(2.15*(-Math.expm1(-d/130))+2.71*(-Math.expm1(-d/1450))))
}
export function gateStroke(age){
  if(age<=GATE_DELAY)return 0
  const t=(age-GATE_DELAY)/GATE_STROKE
  // The push is hard and fast, with a tiny mechanical rebound after the stop.
  if(t<1)return t*(.65+.35*t)
  if(t<1.6)return 1-.032*Math.sin((t-1)*Math.PI/.6)
  return 1
}
const gapType=o=>o.kind==='gap'||o.kind==='collapse'||o.kind==='lava'
export function safeLane(o){
  if(o.kind==='piston')return -o.side
  if(o.kind==='edge'||o.kind==='gate')return o.side
  return null
}
export function random(seed){
  let a=seed|0
  return ()=>{a=(a+0x6D2B79F5)|0;let n=a;n=Math.imul(n^n>>>15,n|1);n^=n+Math.imul(n^n>>>7,n|61);return ((n^n>>>14)>>>0)/4294967296}
}
export function onLine(seg,d,lateral=0) {
  const c=Math.cos(seg.yaw),s=Math.sin(seg.yaw)
  return {x:seg.x-s*d+c*lateral,z:seg.z-c*d-s*lateral,yaw:seg.yaw}
}
export function project(segments,distance,lateral=0,radius=1.65) {
  let i=0
  while(i<segments.length-1 && segments[i+1].start<distance-radius)i++
  const seg=segments[i],next=segments[i+1],d=distance-seg.start
  if(!next||d<seg.length-radius)return onLine(seg,d,lateral)
  const t=clamp((d-seg.length+radius)/(2*radius))
  const p=onLine(seg,seg.length-radius*(1-t)**2,seg.turn*radius*t*t)
  p.yaw=seg.yaw-Math.PI*.5*seg.turn*ease(t)
  p.x+=lateral*Math.cos(p.yaw);p.z-=lateral*Math.sin(p.yaw)
  return p
}
export class Course{
  constructor(seed,interactive=false){
    this.seed=seed;this.interactive=interactive
    this.forkRandom=random(seed^0x23504e71)
    this.nextFork=2
    this.islands=random(seed^0x2e58af3b)
    this.nextIslands=3
    this.lastGate=null
    this.rng=random(seed);this.serial=0;this.segments=[];this.last=''
    this.art=random(seed^0x752abc13);this.variants={}
    this.ensure(0)
  }
  pick(items){return items[Math.floor(this.rng()*items.length)]}
  next(){
    const prev=this.segments.at(-1),id=this.serial++
    if(prev?.fork){
      // Reproducible, genuinely different branches without a growing route tree.
      const key=this.seed^Math.imul(id,0x73952b1b)^(prev.turn===1?0xab135da1:0x40b23ac7)
      this.rng=random(key);this.art=random(key^0x752abc13)
      this.variants={};this.lastSlide=null;this.last=prev.obstacles.at(-1).kind
    }
    const r=this.rng
    const start=prev?prev.start+prev.length:-35
    const begin=prev?onLine(prev,prev.length):{x:0,z:35}
    // Each east or west leg links two northbound stretches. This leaves each
    // subsequent elbow in an unoccupied half-plane, including very long runs.
    const yaw=prev?prev.yaw-prev.turn*Math.PI/2:0
    const turn=Math.abs(yaw)<.001?(r()<.5?1:-1):Math.sign(yaw)
    // Only northbound spans can branch. Either choice returns north at the
    // next elbow, so an arm cannot double back into the previous bridge.
    const fork=id===this.nextFork
    const woodSide=fork?(this.forkRandom()<.5?1:-1):0
    if(fork)this.nextFork+=this.forkRandom()<.5?4:6
    const difficulty=clamp(start/1800)
    const speed=speedAt(start+15)
    const obstacles=[]
    const add=(kind,d,side=r()<.5?1:-1,len=1)=>{
      if(kind==='gap'||kind==='collapse'||kind==='lava'){d=Math.floor(d)+.5;len=2}
      else d=Math.round(d)
      const alt={jump:'log',piston:'rubble'}[kind]
      // Change silhouettes independently of route layout.
      let variant=null
      if(kind==='gate'){
        variant=this.lastGate==='floorArrows'?null:'floorArrows'
        this.lastGate=variant
      }
      if(alt){
        const previous=this.variants[kind]
        const natural=(id>1||kind==='jump')&&(previous===undefined?this.art()<.45:(this.art()<.82?!previous:previous))
        this.variants[kind]=natural
        if(natural)variant=alt
      }
      if(kind==='slide'){
        // Introduce a volley early. Cycling shuffled visual choices prevents
        // the same downward gesture from always looking like a low beam.
        const choices=['arch','arrows',null].filter(v=>v!==this.lastSlide)
        variant=id===1?'arrows':choices[Math.floor(this.art()*choices.length)]
        this.lastSlide=variant
      }
      // Side channels only on a fresh straight, after the turn has centred
      // the runner. A two-block pool in the middle always requires a jump.
      const banks=kind==='lava'&&!obstacles.length&&(id===4||this.art()<.52)
        ? Math.min(Math.floor(d)-(prev?.fork?FORK_APRON:3)-1,Math.ceil(speed*.49)) : 0
      obstacles.push({kind,d,side,len,variant,at:start+d,done:false,banks})
      this.last=kind
      return d
    }
    let length
    if(id===0){
      // Show the two floor launchers before the first turn on every seed.
      const arrows=add('gate',57+Math.floor(3*r()),this.pick([-1,0,1]))
      const first=add('jump',arrows+21+Math.floor(3*r()))
      length=first+15+Math.floor(3*r())
    }else if(id===1){
      const edge=add('edge',16+Math.floor(3*r()),-1,5)
      const low=add('slide',edge+16+Math.floor(r()*3))
      length=Math.round(add(this.seed%3===1?'lava':'gap',low+10)+14)
    }else if(id===this.nextIslands){
      // A chain of independent piers. Scale gaps by flight time, and the
      // distance between them by the time to land and take off again.
      this.nextIslands+=6+Math.floor(this.islands()*5)
      const count=id===3?3:3+Math.floor(r()*2)
      // Fixed 3 x 4 stone decks. Only the air between decks scales with speed,
      // keeping one flight per span when jump is buffered on approach.
      const first=Math.ceil(Math.max(speed*1.77,prev.fork?FORK_APRON+10:21)+r()*3)
      let edge=first-Math.round(speed*.27)-.5
      for(let i=0;i<count;i++){
        const pace=speedAt(start+edge+speed*.3)
        const pitch=Math.round(JUMP_SECONDS*pace)
        const width=pitch-PIER_LENGTH,d=edge+width/2
        obstacles.push({kind:'gap',variant:'piers',len:width,d,at:start+d,done:false})
        edge+=pitch
      }
      this.last='gap'
      length=Math.ceil(obstacles.at(-1).d+speed*1.64+r()*3)
    }else{
      const count=Math.max(id===4 ? 2 : 1,1+Math.floor(r()*(difficulty>.45?4:3)))
      let cursor=Math.max(9+speed*.35,speed*1.18)+r()*3
      if(prev.fork)cursor=Math.max(cursor,FORK_APRON+6)
      for(let j=0;j<count;j++){
        let kind=id===2&&j===0?'gate':id===4&&j===0?'lava':id===4&&j===1?'gate'
          :this.pick(['slide','piston','jump','edge','gap','collapse','gate','piston','gate'])
        if(kind==='gap'&&this.art()<.49)kind='lava'
        if(kind===this.last&&r()<.76)kind=this.pick(kind==='slide'?['gap','jump']:['piston','slide'])
        const edge=kind==='edge'
        if(kind==='gate'){
          const previous=obstacles.at(-1)
          cursor=Math.max(cursor,(previous?.d||0)+(previous?.len||0)/2+speed*2.08)
        }
        if((kind==='slide'||kind==='lava')&&!j)cursor=Math.max(cursor,speed*1.57)
        const len=edge?this.pick([5,7]):1
        const d=add(kind,cursor,kind==='gate'?this.pick([-1,0,1]):undefined,len)
        const combo=id>3&&(kind==='gap'||kind==='slide'||kind==='jump')&&r()<.18+.25*difficulty
        if(combo && j+1<count){
          cursor=add(this.pick(['gap','jump']),d+Math.ceil(speed*(1.16-.10*difficulty)))+Math.ceil(speed*1.55)
          j++
        }else{
          cursor=d+Math.ceil(speed*(1.73-.42*difficulty+r()*.48))+(edge?4:0)
          // Finish the narrow landing before asking for a lateral dodge.
          const banks=obstacles.at(-1).banks
          if(banks)cursor=Math.max(cursor,d+banks+1+Math.ceil(speed*1.58))
        }
      }
      const last=obstacles.at(-1)
      const exit=safeLane(last)===null?1.42-difficulty*.19:1.53
      length=Math.ceil(last.d+last.len*.5+speed*exit+r()*4)
    }
    const wood=prev?.fork ? prev.turn===prev.woodSide : id===1||(id>1&&r()<.49)
    const seg={id,start,x:begin.x,z:begin.z,yaw,length,turn,wood,obstacles,pickups:[],
      fork,woodSide,choice:0,fromFork:!!prev?.fork}
    const offset=d=>{
      let x=0
      for(const o of obstacles){
        const width=o.len*.5
        const safe=safeLane(o)
        if(!safe)continue
        const reach=o.kind==='gate'&&d<o.d?speed*.84:4.1
        const t=clamp((Math.abs(d-o.d)-width-1.05)/reach)
        x+=safe*LANE*(1-ease(t))
      }
      return clamp(x,-LANE,LANE)
    }
    for(let d=id===0?37.5:3.1;d<length-1.9;d+=1.63){
      if(obstacles[0].variant==='piers'&&d>obstacles[0].d-6&&d<obstacles.at(-1).d+5)continue
      const lane=offset(d)
      let y=.83,kind=Math.abs(lane)>.7?'emerald':r()<.19?'iron':'gold'
      for(const obs of obstacles){
        const rel=Math.abs(d-obs.d)
        const arc=speedAt(obs.at)*.36
        if(rel>Math.max(3.55,arc))continue
        if(obs.kind==='slide'){y=.4;kind='iron'}
        if(obs.kind==='gate')kind='emerald'
        if(gapType(obs)||obs.kind==='jump'){
          y+=1.19*clamp(1-(rel/arc)**2)
          if(obs.kind==='lava')kind='gold'
          else if(rel<.8&&gapType(obs))kind='diamond'
        }
      }
      const p=onLine(seg,d,lane)
      seg.pickups.push({...p,at:start+d,lane,kind,y,taken:false})
    }
    this.segments.push(seg)
  }
  ensure(distance){
    let change=false
    while(this.segments.length>1&&this.segments[1].start<distance-(this.segments[0].fork?FORK_APRON+9:16)){this.segments.shift();change=true}
    while(!this.segments.length||this.segments.at(-1).start+this.segments.at(-1).length<distance+84){
      const tail=this.segments.at(-1)
      if(this.interactive&&tail?.fork&&!tail.choice&&distance<=tail.start+tail.length)break
      this.next();change=true
    }
    return change
  }
}
export class Run{
  constructor(seed=1,onEvent=()=>{}){
    this.emit=onEvent
    this.reset(seed)
  }
  reset(seed){
    this.course=new Course(seed,true)
    this.calls=random(seed^0x2adadf7)
    this.nextRoar=distantCallDelay(this.calls)
    this.seed=seed
    this.segment=this.course.segments[0]
    Object.assign(this,{mode:'ready',speed:speedAt(0),elapsed:0,time:0,distance:0,lateral:0,target:0,strafe:0,turn:0,
      jump:-1,slide:-1,stumble:-1,height:0,death:null,deathT:0,knocked:0,burned:false,danger:.24,queued:0,late:0,
      reason:'',ore:0,counts:{iron:0,gold:0,emerald:0,diamond:0},protectedUntil:0,lastHit:-10,buffer:0,
      jumpSec:JUMP_SECONDS,slideSec:.71,flash:0,wrong:0,steps:0,turnCount:0,travelled:0,slideAfter:false,hitSide:0})
  }
  get remaining(){return this.segment.start+this.segment.length-this.distance}
  get turnWindow(){return Math.max(6.6,this.speed*1.28)}
  get canTurn(){return this.remaining<=this.turnWindow}
  get score(){return Math.floor(this.distance)+this.ore*5}
  get upcoming(){return this.segment.obstacles.find(o=>!o.done)}
  start(){if(this.mode==='ready'){this.mode='running';this.emit('start')}}
  pause(){if(this.mode==='running'){this.mode='paused';this.emit('pause')}}
  resume(){if(this.mode==='paused'){this.mode='running';this.emit('resume')}}
  move(direction,drag=false){
    if(this.mode!=='running')return
    if(this.canTurn&&!drag){
      if((this.segment.fork&&!this.segment.choice)||direction===this.segment.turn){
        this.queued=direction;this.wrong=0;this.emit('turnReady',direction)
      }
      else{this.wrong=.28;this.emit('wrong')}
      return
    }
    if(!drag&&direction*this.target>LANE-.12&&direction*this.lateral>LANE-.18){
      // Only a new outward swipe counts. A held drag or a double swipe
      // across two lanes is never treated as scraping the rail.
      if(this.elapsed-this.lastHit>.20)this.mistake('撞到了桥栏',direction,true)
      return
    }
    this.target=clamp(Math.round(this.target/LANE)+direction,-1,1)*LANE
  }
  drag(x){
    if(this.mode!=='running')return
    this.target=clamp(x,-LANE,LANE)
  }
  act(what){
    if(this.mode!=='running')return
    if(what==='jump'){
      if(this.jump>=0){
        if(this.segment.obstacles[0].variant==='piers'&&this.jump>=.5)this.buffer=.42
        else if(this.jump>.78||this.slideAfter)this.buffer=.18
        return
      }
      const gate=this.segment.obstacles.find(o=>o.kind==='slide'&&Math.abs(o.at-this.distance)<.87)
      if(gate&&this.slide>=0){this.buffer=.22;return}
      this.jump=0;this.slide=-1;this.stumble=-1;this.buffer=0
      this.emit('jump')
    }else if(what==='slide'){
      if(this.jump>=0){
        if(this.slideAfter)return
        // Mirror the current point onto the descending half of the parabola.
        // A downstroke at takeoff must never yank the runner up to the apex.
        this.jump=Math.max(this.jump,1-this.jump)
        this.slideAfter=true;this.buffer=0
        this.emit('slide')
        return
      }
      this.slide=0;this.buffer=0;this.stumble=-1;this.emit('slide')
    }else if(what==='left'||what==='right')this.move(what==='left'?-1:1)
  }
  end(reason,death='caught'){
    if(this.mode!=='running')return
    this.mode='over';this.death=death;this.deathT=0;this.reason=reason;this.danger=1
    this.emit('over',reason)
  }
  mistake(reason,side=0,swipe=false){
    if(!swipe&&this.elapsed<this.protectedUntil)return
    if(this.danger>.57){this.end(reason);return}
    this.danger=1;this.protectedUntil=this.elapsed+.75;this.stumble=0;this.lastHit=this.elapsed;this.flash=.31
    this.hitSide=side
    this.slide=-1;this.slideAfter=false;this.buffer=0
    this.emit('hit',reason)
  }
  check(obs){
    if(obs.done)return
    const d=this.distance-obs.at
    if(obs.variant==='piers'){
      const edge=obs.len*.5-.30
      if(d< -edge)return
      if(d>edge){obs.done=true;this.emit('clear',obs)}
      else if(this.height<.13)this.end('没跳上下一座石台','fall')
      return
    }
    if(obs.kind==='lava'){
      const limit=obs.len/2+(obs.banks||0)-.12
      if(d< -limit)return
      const hot=Math.abs(d)<obs.len/2-.12||Math.abs(this.lateral)>.55
      if(d<=limit&&hot&&this.height<.16){
        this.burned=true;this.emit('burn')
        this.end('落入了岩浆池','fall')
      }else if(d>limit){
        obs.done=true;this.emit('clear',obs)
      }
      return
    }
    if(obs.kind==='edge'){
      if(d< -obs.len*.5+.16)return
      if(d>obs.len*.5-.16){obs.done=true;return}
      if(this.lateral*obs.side<.51&&this.height<.21)this.end('踏出了窄桥','fall')
      return
    }
    if(d<0)return
    obs.done=true
    if(gapType(obs)&&this.height<.33)this.end(obs.kind==='gap'?'没跳过断口':'错过了起跳点','fall')
    else if(obs.variant==='arrows'&&this.slide<0){
      this.knocked=this.lateral<0?-1:1
      this.hitSide=-this.knocked;this.hitHeight=this.height
      this.emit('hit','中箭')
      this.end('被横射的箭矢击落','fall')
    }
    else if(obs.kind==='slide'&&this.slide<0)this.mistake(obs.variant==='arch'?'撞到了石拱':'撞到了低梁')
    else if(obs.kind==='piston'&&this.lateral*obs.side>-.79)this.mistake(obs.variant?'撞到了落石':'撞到了侧推活塞',obs.side)
    else if(obs.kind==='gate'&&Math.abs(this.lateral-obs.side*LANE)>.54){
      this.mistake(obs.variant==='floorArrows'?'被地面箭矢击中':'撞到了活塞门',Math.sign(this.lateral-obs.side*LANE))
    }
    else if(obs.kind==='jump'&&this.height<.72)this.mistake(obs.variant?'绊到了树干':'撞到了上推活塞')
    else this.emit('clear',obs)
  }
  tick(dt){
    if(this.mode==='paused')return
    this.time+=dt
    if(this.mode==='over'){
      this.deathT+=dt
      if(this.burned){
        this.height=.26*Math.sin(Math.min(1,this.deathT/.28)*Math.PI)-2.3*ease(this.deathT/.86)
      }else if(this.knocked){
        const t=this.deathT
        this.lateral=this.knocked*Math.min(3.58,Math.abs(this.lateral)+8.9*dt)
        this.height=Math.max(-14,this.hitHeight+8.45*t-16.9*t*t)
      }else if(this.death==='fall')this.height=Math.max(-14,this.height-dt*(2+18*this.deathT))
      return
    }
    if(this.mode!=='running')return
    this.elapsed+=dt
    this.flash=Math.max(0,this.flash-dt)
    this.wrong=Math.max(0,this.wrong-dt)
    this.danger=Math.max(0,this.danger-dt*.074)
    if(this.elapsed>=this.nextRoar){
      // Keep the rhythm through dense combinations. Only the close pursuit
      // replaces the distant call; warnings soften it without deferring it.
      if(this.danger<=.57){
        const o=this.upcoming
        this.emit('farRoar',this.canTurn||!!(o&&o.at-this.distance<this.speed*1.25))
      }
      this.nextRoar=this.elapsed+distantCallDelay(this.calls)
    }
    this.speed=speedAt(this.distance)*(this.stumble>=0?(.56+.44*ease(this.stumble*1.76)):1)
    this.buffer=Math.max(0,this.buffer-dt)
    if(this.jump>=0){
      this.jump+=dt/(this.slideAfter ? .21 : this.jumpSec)
      this.height=5.62*this.jump*(1-this.jump)
      if(this.jump>=1){this.jump=-1;this.height=0;this.emit('land')
        if(this.slideAfter){this.slideAfter=false;this.slide=.075;this.stumble=-1}}
    }
    if(this.slide>=0){
      this.slide+=dt/this.slideSec
      if(this.slide>=1)this.slide=-1
    }
    if(this.buffer&&this.jump<0&&!this.segment.obstacles.some(o=>o.kind==='slide'&&Math.abs(o.at-this.distance)<.87))this.act('jump')
    if(this.stumble>=0){this.stumble+=dt/.83;if(this.stumble>1)this.stumble=-1}
    const quick=this.jump>=0||this.slide>=0
    const maxShift=quick?12:9.8
    const dx=clamp((this.target-this.lateral)*(quick?24:19),-maxShift,maxShift)
    this.lateral+=dx*dt
    this.strafe+=(dx/maxShift-this.strafe)*(1-Math.exp(-dt*28))
    // A second swipe can correct a fork choice until the camera starts turning.
    if(this.queued&&this.segment.fork&&!this.segment.choice&&this.remaining<Math.max(5.5,this.speed*.46)){
      this.segment.choice=this.segment.turn=this.queued
      if(this.course.ensure(this.distance))this.emit('course')
    }
    const before=this.distance
    this.distance+=this.speed*dt
    if(this.remaining<=0){
      const current=this.segment
      if(!this.queued){
        this.late+=dt
        this.distance=current.start+current.length
        if(this.late>=.16){this.end(current.fork?'岔路口需要向左或向右转':current.turn===1?'路口向右划':'路口向左划','fall');return}
      }else{
        this.turnCount++;this.emit('turn',this.queued)
        this.segment=this.course.segments.find(s=>s.id===current.id+1)
        this.queued=0;this.late=0;this.target=0
      }
    }
    this.travelled+=this.distance-before
    if(this.course.ensure(this.distance))this.emit('course')
    const pose=project(this.course.segments,this.distance)
    this.turn=clamp((pose.yaw-project(this.course.segments,this.distance+1.4).yaw)*1.35,-1,1)
    for(const o of this.segment.obstacles){
      if(!o.done&&!o.sounded){
        const when=o.variant==='floorArrows'?2:o.kind==='gate'?GATE_WARN:o.variant==='arrows'?1.15:1.02
        if(o.at-this.distance<=this.speed*when){
          o.sounded=true
          if(o.variant==='floorArrows')this.emit('primeArrows')
          else if(o.kind==='gate'){o.poweredAt=this.time;this.emit('power',o)}
          else if(o.variant==='arrows')this.emit('volley')
          else if(!o.variant&&!['gap','edge','lava'].includes(o.kind))this.emit('piston')
        }
      }
      if(o.variant==='floorArrows'&&!o.volley&&!o.done&&o.at-this.distance<=1.52*this.speed){
        o.volley=true;this.emit('upVolley',o.side)
      }
      if(o.poweredAt!==undefined){
        const age=this.time-o.poweredAt
        if(!o.pushed&&age>=GATE_DELAY){o.pushed=true;this.emit('push',o)}
        if(!o.locked&&age>=GATE_DELAY+GATE_STROKE){o.locked=true;this.emit('lock',o)}
      }
      this.check(o)
      if(this.mode!=='running')return
    }
    for(const p of this.segment.pickups){
      if(p.taken||Math.abs(p.at-this.distance)>.56||Math.abs(p.lane-this.lateral)>.79)continue
      if(Math.abs(p.y-this.height-(this.slide>=0?.44:.88))>1.02)continue
      p.taken=true;this.counts[p.kind]++;this.ore+=weight[p.kind];this.emit('pickup',p)
    }
    if(this.elapsed>=RUN_TIME){this.mode='finish';this.emit('finish')}
  }
}
