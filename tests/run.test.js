import test from 'node:test'
import {strict as assert} from 'node:assert'
import {Run,Course,project,LANE,RUN_TIME,speedAt,START_SPEED,MAX_SPEED,safeLane,GATE_DELAY,GATE_STROKE,gateStroke} from '../web/game.js'
test('pace is distance based with an early ramp, a long climb and a cap',()=>{
  const r=new Run(34)
  r.start()
  assert.equal(r.speed,START_SPEED)
  for(let n=0;n<100;n++)r.tick(.01)
  assert.ok(r.distance>=9.63&&r.distance<9.69)
  assert.ok(Math.abs(START_SPEED-Math.sqrt(7.6**2+2*4.6/285*1000))<.005)
  assert.equal(r.jumpSec,.78)
  assert.equal(r.slideSec,.71)
  r.elapsed=295
  const d=r.distance
  r.tick(.01)
  assert.equal(r.speed,speedAt(d))
  for(const d of [10,50,100,300,1000,3500]){
    const previousGain=2.15*(1-Math.exp(-d/130))+2.71*(1-Math.exp(-d/1450))
    assert.ok(Math.abs(speedAt(d)-START_SPEED-2*previousGain)<1e-10)
  }
  for(let m=1;m<=4500;m++){
    assert.ok(speedAt(m)>speedAt(m-1)&&speedAt(m)<MAX_SPEED)
    assert.ok(speedAt(m)-speedAt(m-1)<.037)
  }
  assert.ok(speedAt(3000)>18.4&&speedAt(1000000)<=MAX_SPEED)
  r.mistake('hit')
  r.tick(.01)
  assert.ok(r.speed<START_SPEED)
  for(let n=0;n<65;n++)r.tick(.01)
  assert.ok(Math.abs(r.speed-speedAt(r.distance))<.005)
  r.reset(34)
  assert.equal(r.speed,START_SPEED)
})

test('same seed gives the same path and turns stay connected',()=>{
  const segments=seed=>new Course(seed).segments
  assert.deepEqual(segments(22),segments(22))
  assert.notDeepEqual(segments(22),segments(309))
  const course=new Course(124)
  for(let d=0;d<3600;d+=2){
    course.ensure(d)
    const p=project(course.segments,d)
    assert.ok(Number.isFinite(p.x+p.z+p.yaw))
    const q=project(course.segments,d+.01)
    assert.ok(Math.hypot(q.x-p.x,q.z-p.z)<.012)
    assert.ok(course.segments.length<=8)
  }
})
test('slide is cancellable and paused game ignores swipes',()=>{
  const r=new Run(29)
  r.start();r.act('slide');r.tick(.06)
  assert.ok(r.slide>0)
  r.act('jump');r.tick(.05)
  assert.ok(r.jump>0&&r.slide===-1)
  r.pause();const d=r.distance
  r.act('right');r.tick(.4);assert.equal(r.distance,d);assert.equal(r.target,0)
  r.resume();r.act('left');assert.equal(r.target,-LANE)
})
test('an idle player falls, a replay starts with a clean state',()=>{
  const r=new Run(25)
  r.start()
  for(let i=0;i<600;i++)r.tick(1/60)
  assert.equal(r.death,'fall');assert.equal(r.mode,'over')
  r.reset(904);r.start();assert.equal(r.ore,0);assert.equal(r.death,null)
  assert.equal(r.queued,0);assert.equal(r.distance,0)
})
test('a separate outward swipe stumbles, a repeat gets caught, corners take priority',()=>{
  for(const side of [-1,1]){
    const r=new Run(12)
    r.start();r.move(side);r.move(side)
    for(let n=0;n<38;n++)r.tick(.01)
    assert.equal(r.stumble,-1)
    r.move(side)
    assert.equal(r.hitSide,side);assert.equal(r.stumble,0)
    r.move(side);assert.equal(r.mode,'running')
    for(let n=0;n<32;n++)r.tick(.01)
    r.move(side)
    assert.equal(r.death,'caught')
    r.reset(12);r.start()
    r.target=r.lateral=side*LANE
    r.distance+=r.remaining-4
    r.move(side)
    assert.equal(r.stumble,-1)
    r.move(r.segment.turn)
    assert.equal(r.queued,r.segment.turn)
  }
})
test('a vertical volley always opens the first bridge, with one seeded safe lane',()=>{
  const lanes=new Set()
  for(let seed=1;seed<=240;seed++){
    const cues=[]
    const r=new Run(seed,e=>{if(['primeArrows','upVolley','hit','clear'].includes(e))cues.push(e)})
    const o=r.upcoming
    assert.equal(o.variant,'floorArrows')
    assert.ok(o.at>=22&&o.at<=24)
    lanes.add(o.side)
    r.start()
    for(let i=0;i<165;i++){
      if(i===81&&o.side)r.move(o.side)
      r.tick(1/60)
    }
    assert.deepEqual(cues,['primeArrows','upVolley','clear'])
    assert.equal(r.upcoming.kind,'jump')
    r.reset(seed)
    r.start()
    r.lateral=o.side?0:LANE
    r.distance=o.at
    r.check(r.upcoming)
    assert.equal(r.stumble,0)
  }
  assert.deepEqual(lanes,new Set([-1,0,1]))
})
test('island chains keep four solid rows between holes, including at top speed',()=>{
  let chains=0
  for(let seed=1;seed<=24;seed++){
    const course=new Course(seed)
    for(let m=0;m<6100;m+=40){
      course.ensure(m)
      for(const seg of course.segments){
        if(seg.start<m||seg.start>=m+40||seg.obstacles[0].variant!=='piers')continue
        chains++
        const gaps=seg.obstacles
        for(let i=1;i<gaps.length;i++){
          const a=gaps[i-1],b=gaps[i]
          assert.equal((b.d-b.len/2)-(a.d+a.len/2),4)
          assert.ok(Number.isInteger(b.d-b.len/2+.5))
        }
      }
    }
  }
  assert.ok(chains>100)
})
test('gates leave exactly one lane open even during jumps and slides',()=>{
  for(const side of [-1,0,1])for(const lane of [-1,0,1]){
    const r=new Run(9);r.start()
    r.lateral=lane*LANE;r.height=1.35
    r.check({kind:'gate',side,at:0,done:false})
    assert.equal(r.stumble<0,lane===side)
  }
})
test('gate cues fire once on power, push and lock with a short mechanical rebound',()=>{
  const events=[]
  const r=new Run(91,e=>{
    if(['power','push','lock'].includes(e))events.push([e,r.time])
  })
  r.start()
  r.segment.obstacles=[{at:19,d:54,kind:'gate',side:0,len:1}]
  for(let n=0;n<420;n++)r.tick(.005)
  assert.deepEqual(events.map(([e])=>e),['power','push','lock'])
  const t=events.map(([,s])=>s-events[0][1])
  assert.ok(Math.abs(t[1]-GATE_DELAY)<.0051)
  assert.ok(Math.abs(t[2]-GATE_DELAY-GATE_STROKE)<.0051)
  assert.equal(gateStroke(GATE_DELAY),0)
  assert.ok(gateStroke(GATE_DELAY+GATE_STROKE)>.999)
  const bounce=gateStroke(GATE_DELAY+GATE_STROKE*1.3)
  assert.ok(bounce>=.96&&bounce<1)
  assert.equal(gateStroke(.4),1)
})
test('a crossfire covers all lanes, sliding works and jumping does not',()=>{
  for(const lane of [-1,0,1])for(const action of ['jump','run','slide']){
    const r=new Run(904);r.start();r.lateral=lane*LANE
    r.act(action);r.tick(.01)
    r.check({kind:'slide',variant:'arrows',at:0,done:false})
    if(action==='slide'){assert.equal(r.mode,'running');continue}
    assert.equal(r.death,'fall')
    for(let i=0;i<40;i++)r.tick(.01)
    assert.ok(Math.abs(r.lateral)>2.5)
    r.reset(50);assert.equal(r.knocked,0)
  }
})
test('timed input completes a full run across seeds without hits or unresponsive turns',()=>{
  const covered=new Set(),gates=new Set(),shapes=new Set()
  for(let seed=1;seed<=24;seed++){
    const failed=[],calls=[],r=new Run(seed,(e,p)=>{
      if(e==='hit'||e==='over')failed.push([e,p,r.distance])
      if(e==='farRoar')calls.push(r.elapsed)
    })
    r.start()
    let lastSwipe=-1
    const step=1/60
    for(let i=0;i<60*(RUN_TIME+1)&&r.mode==='running';i++){
      const o=r.upcoming
      if(r.canTurn&&!r.queued){r.move(r.segment.turn);lastSwipe=r.elapsed}
      if(o&&!o.testDone){
        const t=(o.at-r.distance)/r.speed
        const lane=safeLane(o)
        if(lane!==null){
          const direction=Math.sign(lane*LANE-r.target)
          if(t<1.36&&r.elapsed-lastSwipe>.16&&!r.canTurn&&direction){
            r.move(direction);lastSwipe=r.elapsed
          }
          if(r.target===lane*LANE)o.testDone=true
          if(o.kind==='gate')gates.add(o.side)
        }else if(t<.39){
          r.act(o.kind==='slide'?'slide':'jump')
          o.testDone=true
        }
        if(o.testDone)covered.add(o.kind)
        if(o.variant)shapes.add(o.variant)
      }
      r.tick(step)
    }
    assert.deepEqual(failed,[],'seed '+seed+' '+JSON.stringify(failed))
    assert.equal(r.mode,'finish')
    assert.ok(r.turnCount>40&&r.ore>0)
    assert.ok(calls.length>=36&&calls.every((time,i)=>{
      const period=time-(calls[i-1]??0)
      return period>=6-1e-8&&period<=9+step
    }))
  }
  assert.deepEqual(covered,new Set(['edge','slide','piston','gap','jump','collapse','gate','lava']))
  assert.equal(gates.size,3)
  assert.deepEqual(shapes,new Set(['arch','log','rubble','arrows','piers','floorArrows']))
})
