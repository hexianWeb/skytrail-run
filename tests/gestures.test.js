import test from 'node:test'
import assert from 'node:assert/strict'
import { createGestures } from '../web/gestures.js'
import { LANE } from '../web/game.js'

function setup() {
  const events=[]
  const run={
    target:0,canTurn:false,
    move:d=>events.push(d),act:a=>events.push(a),drag:x=>events.push(['drag',x])
  }
  return { run,events,g:createGestures(run,()=>390) }
}

test('a held finger can trace several squares and reverse without lifting',()=>{
  const {events,g}=setup()
  g.begin(200,400,0)
  for(let t=0;t<480;t+=240){
    g.move(200,340,t+60)
    g.move(135,341,t+120)
    g.move(135,399,t+180)
    g.move(200,400,t+240)
  }
  assert.deepEqual(events,['jump',-1,'slide',1,'jump',-1,'slide',1])
  g.move(153,398,530)
  g.end(195,400,580)
  assert.deepEqual(events.slice(-2),[-1,1])
})

test('short steady samples turn at the corner and support vertical reversals',()=>{
  const {events,g}=setup()
  g.begin(20,100,0)
  for(let i=1;i<=24;i++)g.move(20+4*i,100+i,i*7)
  for(let i=1;i<=8;i++)g.move(116+i,124-4*i,168+i*7)
  g.move(124,130,280)
  g.move(124,80,330)
  assert.deepEqual(events,[1,'jump','slide','jump'])
})

test('diagonal travel, small jitter and slow lift recoil do not re-fire',()=>{
  const {events,g}=setup()
  g.begin(20,100,0)
  for(let i=1;i<=30;i++)g.move(20+8*i,100+6*i,8*i)
  g.move(258,289,278)
  g.move(263,283,300)
  g.end(226,281,580)
  assert.deepEqual(events,[1])
})

test('a slow horizontal drag follows the initial lane and stays continuous',()=>{
  const {events,g,run}=setup()
  run.target=-LANE
  g.begin(140,100,0)
  g.move(170,100,220)
  g.move(220,102,310)
  g.end(180,102,425)
  assert.deepEqual(events,[30,80,40].map(x=>['drag',-LANE+x/(390*.235)*LANE]))
})

test('dragging back sets the pivot for a jump without lifting the finger',()=>{
  const {events,g}=setup()
  g.begin(100,400,0)
  g.move(128,400,205)
  g.move(206,401,342)
  g.move(112,400,516)
  g.move(113,369,555)
  g.end(113,369,570)
  assert.deepEqual(events.map(e=>Array.isArray(e)?e[0]:e),['drag','drag','drag','jump'])
})

test('cancel clears a stroke, tap is inert, final event and junctions work',()=>{
  const {events,g,run}=setup()
  g.begin(40,30,12)
  g.cancel()
  g.move(40,200,34)
  g.end(100,200,45)
  g.begin(100,200,60)
  g.end(103,197,80)
  g.begin(100,200,90)
  g.end(128,199,103)
  run.canTurn=true
  g.begin(100,200,120)
  g.end(66,204,340)
  g.move(65,140,360)
  assert.deepEqual(events,[1,-1])
})
