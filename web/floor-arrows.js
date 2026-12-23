import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { LANE, clamp, ease } from './game.js'
import { stoneAtlas, redstoneDust, flightArrow } from './dispenser-art.js'

const WARN = 2, FIRE = 1.52
const DECK = .018, SHAFT = 1.2, PERIOD = .36

// Four flush dispensers. The bore in the face tile is two pixels below
// centre. Rotate the two rows in opposite directions to stagger their fire.
function layout(open, stone, idle) {
  const plates = [], traces = [], ports = []
  for (const lane of [-1,0,1]) {
    if (lane === open) continue
    const x = lane * LANE
    for (const row of [-1,1]) {
      const plate = new THREE.PlaneGeometry()
        .rotateX(-Math.PI/2).rotateY(row*Math.PI/2).translate(x,DECK,row*.5)
      const uv = plate.attributes.uv
      for (let i=0; i<uv.count; i++) uv.setX(i, (.001 + uv.getX(i)*.998)/4)
      plates.push(plate)
      ports.push({x:x+row*.125, z:row*.5, delay:row>0 ? 0 : PERIOD*.5})
    }
    // Short dust traces along the two edges, connected across the near lip.
    traces.push(new THREE.PlaneGeometry(1.125,.625).rotateX(-Math.PI/2).translate(x,.024,1.3125))
    for (const sign of [-1,1]) {
      const wire = new THREE.PlaneGeometry(.125,2.375)
        .rotateX(-Math.PI/2).translate(x+sign*.5625,.022,.1875)
      const uv = wire.attributes.uv
      // Run the central, unbroken dust streak lengthwise along the plates.
      for (let i=0; i<uv.count; i++) uv.setXY(i,uv.getY(i),.438+.124*uv.getX(i))
      traces.push(wire)
    }
  }
  const group = new THREE.Group()
  group.name = 'FloorArrows'
  const mouths = new THREE.Mesh(mergeGeometries(plates),stone)
  mouths.name = 'Dispensers'
  mouths.receiveShadow = true
  const signal = new THREE.Mesh(mergeGeometries(traces),idle)
  signal.name = 'Signal'
  group.add(mouths,signal)
  for (const part of [...plates,...traces]) part.dispose()
  return {group,ports}
}

// Two arrows per bore, each formed by two crossed strips. Clip the tail and
// its UV together below the plate, then fade the arrow as it flies overhead.
function volley(ports, material) {
  const geometry = new THREE.BufferGeometry()
  const vertices = ports.length*2*8
  function buffer(name,size,initial=0) {
    const attr = new THREE.BufferAttribute(new Float32Array(vertices*size).fill(initial),size)
    geometry.setAttribute(name,attr.setUsage(THREE.DynamicDrawUsage))
    return attr
  }
  const pos=buffer('position',3), uv=buffer('uv',2), color=buffer('color',4,1)
  const indices=[]
  for (let i=0; i<vertices; i+=4) indices.push(i,i+1,i+2,i+2,i+1,i+3)
  geometry.setIndex(indices)
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0,2.5,0),3.25)
  const mesh = new THREE.Mesh(geometry,material)
  mesh.name = 'Rising arrows'
  mesh.visible = false
  const radius = SHAFT * Math.SQRT1_2 / 8
  function fire(age) {
    let i=0
    for (const port of ports) {
      const since = age-port.delay
      if (since<0) continue
      const {x,z}=port
      for (let shot=0; shot<2; shot++) {
        if (since<shot*PERIOD) break
        const t=since%PERIOD+shot*PERIOD
        const head=.045+t*(10.4-4.9*t)
        const upper=DECK+head, lower=Math.max(DECK,upper-SHAFT)
        const start=clamp(1-head/SHAFT)
        const opacity=1-ease((t-.53)/.19)
        for (let sign=-1; sign<=1; sign+=2) {
          const dz=sign*radius
          pos.setXYZ(i,   x-radius,lower,z-dz)
          pos.setXYZ(i+1, x-radius,upper,z-dz)
          pos.setXYZ(i+2, x+radius,lower,z+dz)
          pos.setXYZ(i+3, x+radius,upper,z+dz)
          uv.setXY(i,   start,0)
          uv.setXY(i+1, 1,0)
          uv.setXY(i+2, start,1)
          uv.setXY(i+3, 1,1)
          for (let k=0; k<4; k++) color.setW(i+k,opacity)
          i+=4
        }
      }
    }
    mesh.visible = i>0
    geometry.setDrawRange(0,i/4*6)
    pos.needsUpdate=uv.needsUpdate=color.needsUpdate=true
  }
  return {mesh,fire}
}

export function createFloorArrowKit() {
  const stone = new THREE.MeshLambertMaterial({map:stoneAtlas()})
  const lit = new THREE.MeshBasicMaterial({map:redstoneDust(),alphaTest:.5})
  const idle = lit.clone()
  idle.color.set(0x761f23)
  const flight = new THREE.MeshBasicMaterial({
    map:flightArrow(),side:THREE.DoubleSide,vertexColors:true,
    transparent:true,alphaTest:.015,forceSinglePass:true
  })
  const layouts = new Map(), live = new Set()
  function add(anchor,obstacle) {
    const {side,d,at} = obstacle
    if (!layouts.has(side)) layouts.set(side,layout(side,stone,idle))
    const {group,ports} = layouts.get(side)
    const model = group.clone()
    model.position.z = -d
    anchor.add(model)
    const signal = model.getObjectByName('Signal')
    const arrows = volley(ports,flight)
    model.add(arrows.mesh)
    const geometry = arrows.mesh.geometry
    live.add(geometry)
    function release() {
      if (live.delete(geometry)) geometry.dispose()
      anchor.removeEventListener('removed',release)
    }
    anchor.addEventListener('removed',release)
    let firedAt
    return (distance,velocity,time) => {
      const left=at-distance
      if (left < -1.65) {
        arrows.mesh.visible=false
        signal.material=idle
        model.visible=left > -5.5
        return
      }
      const eta=left/Math.max(.01,velocity)
      if (eta<=WARN) signal.material=lit
      // A newly visible span can already be in the firing window. Start at
      // the corresponding phase and latch the clock through speed changes.
      if (eta<=FIRE) firedAt ??= time-(FIRE-eta)
      if (firedAt!==undefined) arrows.fire(time-firedAt)
    }
  }
  function dispose() {
    for (const geometry of live) geometry.dispose()
    for (const {group} of layouts.values()) for (const mesh of group.children) mesh.geometry.dispose()
    for (const m of [stone,lit,flight]) m.map.dispose()
    for (const m of [stone,lit,idle,flight]) m.dispose()
    live.clear()
    layouts.clear()
  }
  return {add,dispose}
}
