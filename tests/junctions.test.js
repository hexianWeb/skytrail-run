import test from 'node:test'
import {strict as assert} from 'node:assert'
import {Run, random, safeLane, speedAt, LANE, RUN_TIME, FORK_APRON} from '../web/game.js'

const laneLead=1.36
const routes={
  left:()=>-1,
  right:()=>1,
  alternate:index=>index%2 ? 1 : -1,
  random:(_,roll)=>roll()<.5 ? -1 : 1
}

test('every fork strategy clears full runs, including lava approaches and exits',t=>{
  let forks=0,wood=0,lava=0,banks=0,maxLive=0,ordinary=0
  const spacing=[],exits=new Set()
  for(const [name,choose] of Object.entries(routes))for(const seed of [1,2,7,19,47,109]){
    const roll=random(seed^0x75941)
    const r=new Run(seed,(event,o)=>{
      if(event==='hit'||event==='over')assert.fail(`${name} seed ${seed} at ${r.distance.toFixed(1)}m: ${o}`)
      if(event==='clear'&&o.kind==='lava'){
        lava++
        // Keep the entire hot area outside both landings.
        const first=o.d-o.len/2-o.banks
        assert.ok(first>=(r.segment.fromFork?FORK_APRON:2)+.5)
        assert.ok(r.segment.length-o.d-o.len/2-o.banks>2.5)
        if(o.banks){
          banks++
          assert.equal(r.segment.obstacles[0],o)
          const next=r.segment.obstacles[1]
          if(next)assert.ok(next.d-o.d-o.banks-o.len/2>laneLead*speedAt(o.at))
        }
      }
    })
    let handled,probed,lastSwipe=-1,previous,choice,count=0
    r.start()
    for(let i=0;i<=60*(RUN_TIME+1)&&r.mode==='running';i++){
      const s=r.segment,o=r.upcoming
      if(r.canTurn&&!r.queued&&r.elapsed-lastSwipe>.16){
        if(s.fork){
          choice=choose(count,roll)
          r.move(choice)
          assert.equal(r.queued,choice)
        }else if(probed!==s){
          // Try the forbidden direction first, then correct on a fresh swipe.
          r.move(-s.turn)
          assert.equal(r.queued,0)
          assert.ok(r.wrong>0)
          probed=s
          ordinary++
        }else{
          r.move(s.turn)
          assert.equal(r.queued,s.turn)
        }
        lastSwipe=r.elapsed
      }
      if(o&&o!==handled){
        const time=(o.at-r.distance)/r.speed,lane=safeLane(o)
        if(lane!==null){
          const dir=Math.sign(lane*LANE-r.target)
          if(dir&&time<laneLead&&!r.canTurn&&r.elapsed-lastSwipe>.16){
            r.move(dir)
            lastSwipe=r.elapsed
          }
          if(r.target===lane*LANE)handled=o
        }else if(time<.39){
          r.act(o.kind==='slide'?'slide':'jump')
          handled=o
        }
      }
      r.tick(1/60)
      maxLive=Math.max(maxLive,r.course.segments.length)
      if(s!==r.segment&&s.fork){
        assert.equal(s.choice,choice)
        assert.equal(r.segment.yaw,s.yaw-choice*Math.PI/2)
        assert.equal(r.segment.wood,choice===s.woodSide)
        if(previous){
          assert.ok([4,6].includes(s.id-previous.id))
          spacing.push(r.segment.start-previous.end)
        }
        previous={id:s.id,end:r.segment.start}
        exits.add(choice)
        if(r.segment.wood)wood++
        count++
        forks++
      }
    }
    assert.equal(r.mode,'finish')
    assert.ok(count>1&&r.elapsed>=RUN_TIME)
  }
  assert.ok(ordinary&&maxLive<=8&&wood&&wood<forks&&exits.size===2&&banks&&lava>banks)
  t.diagnostic(`${forks} forks (${wood} wood, ${forks-wood} stone), ${Math.min(...spacing)}–${Math.max(...spacing)} m apart, ${ordinary} one-way bends, ${lava} lava pools (${banks} with banks), peak ${maxLive} live spans`)
})
