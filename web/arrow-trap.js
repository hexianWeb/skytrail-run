import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { stoneAtlas, redstoneDust, flightArrow } from './dispenser-art.js'

// +Z faces the approaching player. The two planes of fire are offset so
// the arrows pass each other inside the lane, not through one another.
const MOUTH = 1.95
const WARN = 1.8
const FIRE = 1.15
const SHAFT = 1.20
const PERIOD = .23
const TRAVEL = 2 * PERIOD
const clamp = THREE.MathUtils.clamp

function pair(stone, idle) {
  const group = new THREE.Group()
  group.name = 'Crossfire'
  const blocks = [], wires = []
  for (const side of [-1, 1]) {
    const x = side * (MOUTH + .5)
    for (const y of [.5, 1.5]) {
      const cube = new THREE.BoxGeometry().translate(x, y, 0)
      const { uv, normal } = cube.attributes
      for (let i = 0; i < uv.count; i++) {
        // Only the face looking into the roadway has a firing port.
        const tile = y < 1 ? 3 : normal.getX(i) === -side ? 0 : normal.getY(i) ? 2 : 1
        uv.setX(i, (tile + .001 + .998 * uv.getX(i)) / 4)
      }
      blocks.push(cube)
    }
    wires.push(new THREE.PlaneGeometry().rotateX(-Math.PI/2).translate(x,2.002,0))
  }
  const boxes = new THREE.Mesh(mergeGeometries(blocks), stone)
  boxes.name = 'Dispensers'
  boxes.castShadow = boxes.receiveShadow = true
  const dust = new THREE.Mesh(mergeGeometries(wires), idle)
  dust.name = 'Signal'
  group.add(boxes, dust)
  for (const g of [...blocks,...wires]) g.dispose()
  return group
}

// Four arrows in one draw. Each one uses two crossed pixel strips. Clipping
// the coordinates and UVs together leaves the visible part at full scale.
function volley(material) {
  const geometry = new THREE.BufferGeometry()
  const pos = new THREE.BufferAttribute(new Float32Array(32*3),3).setUsage(THREE.DynamicDrawUsage)
  const uv = new THREE.BufferAttribute(new Float32Array(32*2),2).setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('position', pos)
  geometry.setAttribute('uv', uv)
  const indices = []
  for (let i=0; i<32; i+=4) indices.push(i,i+1,i+2,i+2,i+1,i+3)
  geometry.setIndex(indices)
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0,1.375,0), MOUTH + .05)
  const mesh = new THREE.Mesh(geometry,material)
  mesh.name = 'Bolt'
  mesh.visible = false
  const radius = SHAFT * (4/32) * Math.SQRT1_2
  let count = 0
  function arrow(side, progress) {
    const tip = progress * (MOUTH*2 + SHAFT)
    const front = Math.min(MOUTH*2,tip)
    const back = Math.max(0,tip-SHAFT)
    if (front-back <= .001) return
    const start = 1 - (tip-back)/SHAFT
    const end = 1 - (tip-front)/SHAFT
    const x0 = side * (MOUTH-back), x1 = side * (MOUTH-front)
    const y = 1.375 + side*.02, z = -side*.125
    for (let r=-1; r<=1; r+=2) {
      const i = 4 * count++
      const offset = radius*r
      pos.setXYZ(i,   x0,y-radius,z-offset)
      pos.setXYZ(i+1, x1,y-radius,z-offset)
      pos.setXYZ(i+2, x0,y+radius,z+offset)
      pos.setXYZ(i+3, x1,y+radius,z+offset)
      uv.setXY(i,   start,0)
      uv.setXY(i+1, end,0)
      uv.setXY(i+2, start,1)
      uv.setXY(i+3, end,1)
    }
  }
  function flush() {
    mesh.visible = count > 0
    geometry.setDrawRange(0,count*6)
    if (count) pos.needsUpdate = uv.needsUpdate = true
    count = 0
  }
  return { mesh, arrow, flush }
}

export function createArrowKit(baseTile) {
  const stone = new THREE.MeshLambertMaterial({ map: stoneAtlas(baseTile) })
  const lit = new THREE.MeshBasicMaterial({ map: redstoneDust(), alphaTest:.5 })
  const idle = lit.clone()
  idle.color.set(0x761f23)
  const flight = new THREE.MeshBasicMaterial({
    map: flightArrow(), alphaTest:.5, side: THREE.DoubleSide
  })
  const towers = pair(stone, idle)
  const live = new Set()

  function add(anchor, obstacle) {
    const model = towers.clone()
    model.position.z = -obstacle.d
    anchor.add(model)
    const signal = model.getObjectByName('Signal')
    const bolts = volley(flight)
    model.add(bolts.mesh)
    const geometry = bolts.mesh.geometry
    live.add(geometry)
    // The track retires entire spans. Only this tiny vertex buffer is unique.
    function release() {
      if (live.delete(geometry)) geometry.dispose()
      anchor.removeEventListener('removed',release)
    }
    anchor.addEventListener('removed',release)

    let warnedAt, firedAt
    return (distance, velocity, time) => {
      const left = obstacle.at - distance
      model.visible = left > -2.1
      if (!model.visible) return
      const eta = left / Math.max(.01, velocity)
      if (eta <= WARN) warnedAt ??= time
      if (warnedAt === undefined) return
      if (eta <= FIRE) firedAt ??= time
      signal.material = lit
      const ready = clamp((time-warnedAt)/.22,0,1)
      for (let side=-1; side<=1; side+=2) {
        for (let shot=0; shot<2; shot++) {
          let progress
          if (firedAt === undefined) progress = shot ? 0 : ready*.107
          else {
            const elapsed = time-firedAt-shot*PERIOD-(side === 1 ? .055 : 0)
            progress = elapsed < 0 ? (shot ? 0 : .107) : (elapsed/TRAVEL+.107)%1
          }
          bolts.arrow(side,progress)
        }
      }
      bolts.flush()
    }
  }

  function dispose() {
    for (const g of live) g.dispose()
    live.clear()
    for (const mesh of towers.children) mesh.geometry.dispose()
    for (const m of [stone,lit,flight]) m.map.dispose()
    for (const m of [stone,lit,idle,flight]) m.dispose()
  }
  return { add, dispose }
}
