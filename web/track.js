import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { createGateKit } from './gate.js'
import { createVariants } from './variants.js'
import { createArrowKit } from './arrow-trap.js'
import { createFloorArrowKit } from './floor-arrows.js'
import { applyMasonry } from './block-art.js'
import { FORK_APRON } from './game.js'
import { createLavaMaterial } from './lava.js'
import { torchBatch,torchEffects } from './torches.js'

// A pale crystal centre, faceted aqua surround and stepped marine-green rim.
// Both the posts and the two threshold tiles use this unlit, readable pattern.
function makeLantern(){
  const pixels=new Uint8Array(16*16*4)
  const palette=[0x237378,0x459e9e,0x55bcc3,0x82dfe4,0xa6f0ed,0xccfff9,0xeaffff,0xfafffa]
  for(let j=0;j<16;j++)for(let i=0;i<16;i++){
    const x=Math.min(i,15-i),y=Math.min(j,15-j),r=Math.min(x,y)
    const flicker=(i*7+j*5+i*j)%11<4?1:0
    const k=r===0?(x+y<4?0:1):r===1?(x+y<5?1:2+flicker):x+y<7?3+flicker:r===2?4+flicker:r===3?5+flicker:6+flicker
    const v=palette[k]
    pixels.set([v>>16,(v>>8)&255,v&255,255],(j*16+i)*4)
  }
  const map=new THREE.DataTexture(pixels,16,16)
  map.colorSpace=THREE.SRGBColorSpace
  map.minFilter=map.magFilter=THREE.NearestFilter
  map.needsUpdate=true
  return new THREE.MeshBasicMaterial({map})
}

// The authored models contain 24–36 texture primitives each. A distant, idle
// mechanism needs only one draw. Bake its *rest pose* into one textured mesh
// per kind, but retain the original GLB for signals and moving parts nearby.
export function makeRestPose(model) {
  if (typeof document === 'undefined') return null
  const source = model.scene.clone(true)
  source.updateMatrixWorld(true)
  const meshes = []
  source.traverse(node => { if (node.isMesh) meshes.push(node) })
  if (!meshes.length || meshes.some(m => !m.material.map?.image?.width ||
    !m.geometry.attributes.uv || m.material.map.isDataTexture)) return null
  const images = [...new Set(meshes.map(m => m.material.map.image))]
  const cols = Math.ceil(Math.sqrt(images.length))
  const canvas = document.createElement('canvas')
  const size = Math.max(...images.map(image => image.width))
  canvas.width = canvas.height = cols * size
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.imageSmoothingEnabled = false
  images.forEach((img, i) => ctx.drawImage(img, (i % cols) * size,
    Math.floor(i / cols) * size, size, size))
  const parts = meshes.map(m => {
    const g = m.geometry.clone().applyMatrix4(m.matrixWorld)
    const slot = images.indexOf(m.material.map.image)
    const uv = g.attributes.uv
    for (let j = 0; j < uv.count; j++) {
      const u = THREE.MathUtils.clamp(uv.getX(j), .0001, .9999)
      const v = THREE.MathUtils.clamp(uv.getY(j), .0001, .9999)
      uv.setXY(j, ((slot % cols) + u) / cols, (Math.floor(slot / cols) + v) / cols)
    }
    return g
  })
  const geometry = mergeGeometries(parts)
  for (const part of parts) part.dispose()
  if (!geometry) return null
  const map = new THREE.CanvasTexture(canvas)
  map.flipY = false // glTF UV convention
  map.colorSpace = THREE.SRGBColorSpace
  map.minFilter = map.magFilter = THREE.NearestFilter
  map.generateMipmaps = false
  return new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ map }))
}

// Dimensions follow the model kit. Distances in the generator grow towards -Z.
function buildSpan(seg, block) {
  const { length, obstacles, wood } = seg
  let seed = (seg.id + 1) | 0
  const random = () => ((seed = Math.imul(1664525, seed) + 1013904223 | 0) >>> 0) / 4294967296
  const brick = () => random() < .13 ? 'moss' : 'brick'
  const holes = new Set()
  const edges = new Map()
  const pools = new Map()
  const blocked = new Set()
  const blockBoth = d => { blocked.add(d); blocked.add(-d) }
  const lips = new Set()
  const landings = new Set()
  const piers=obstacles.filter(o=>o.variant==='piers')
  const caps=new Set(),terraces=new Set()
  for(let i=0;i<piers.length;i++){
    const gap=piers[i]
    const a=gap.d-gap.len/2+.5,b=gap.d+gap.len/2-.5
    for(let j=a;j<=b;j++)holes.add(j)
    caps.add(b+1)
    const next=piers[i+1]
    if(next){
      const last=next.d-next.len/2-.5
      for(let j=b+1;j<=last;j++)terraces.add(j)
      const depth=last-b,z=-(b+1+last)/2
      block('brick',0,-2,z,3,2,depth)
      block('darkbrick',0,-14,z,3,22,depth)
      for(const side of [-1,1])block('moss',side,-1.5,-b-.991,1,1,1)
    }
  }
  for (const { d, kind, side, len, variant, banks } of obstacles) {
    if(variant==='piers')continue
    if(kind==='lava'){
      for(let j=d-.5-banks;j<=d+.5+banks;j++)pools.set(j,Math.abs(j-d)<1?'pool':'bank')
    }else if (kind === 'edge') {
      const half = (len - 1) / 2
      for (let j = d - half; j <= d + half; j++) edges.set(j, side)
    } else if (kind === 'gap' || kind === 'collapse') {
      holes.add(d - .5)
      holes.add(d + .5)
      landings.add(d + 1.5)
      // The collapse model already has redstone torches at its near lip.
      if (kind === 'gap') lips.add(d - 1.5)
      else blockBoth(d - 1.5)
    } else if (variant==='log') {
      blockBoth(d)
      blocked.add(-(d-1))
      blocked.add(d+1)
    } else if (kind === 'jump') {
      holes.add(d)
      blockBoth(d - 1)
    } else if (kind === 'slide' || (kind === 'gate'&&variant!=='floorArrows')) {
      blockBoth(d)
    } else if (kind === 'piston') {
      // Signed row indices distinguish the two railings.
      for (let j = d - 1; j <= d + 1; j++) blocked.add(side * j)
    }
  }

  function pier(d) {
    block('darkbrick', 0, -14.5, -d, 2.94, 23, 2.94)
    block('darkbrick', 0, -2.5, -d, 3.75, 1, 3.75)
    block('brick', 0, -1.5, -d, 4.5, 1, 4.5)
  }
  for (let d = seg.fromFork ? FORK_APRON+1 : 3; d <= length - 3; d++) {
    if (holes.has(d)) continue
    if(terraces.has(d)){
      for(let x=-1;x<=1;x++)block(x===0&&caps.has(d)?'gold':'carved',x,-.5,-d)
      continue
    }
    const edge = edges.get(d)
    const pool=pools.get(d)
    for (let x = -2; x <= 2; x++) {
      if (edge && x * edge <= 0) continue
      if(pool){
        if(Math.abs(x)===2)block('brick',x,-.5,-d)
        else if(pool==='bank'&&x===0)block(brick(),x,-.5,-d)
        else block('lava',x,-.57,-d)
        continue
      }
      const mat = caps.has(d)&&Math.abs(x)<=1 ? x?'carved':'gold'
        : landings.has(d) && Math.abs(x) === 1 ? 'gold'
        : wood ? (random() < .09 ? 'oak' : 'birch') : brick()
      block(mat, x, -.5, -d)
    }
    if (edge) block('log', .77 * edge, -1.21, -d, .48, .42, 1)
    for (const side of [-1, 1]) {
      if (blocked.has(side*d) || (edge && side !== edge)) continue
      const timber=wood&&!pool
      const x = side * (timber ? 2.2 : 2.12)
      const torch = !edge && (lips.has(d) || (d % 13 === 6 && d < length - 5))
      if (timber) {
        block('fence', x, .48, -d, .25, .96, .25)
        for (const y of [.43,.79]) block('fence', x, y, -d, .126, .164, 1)
      } else if (torch) {
        block('carved', x, .49, -d, .54, .98, 1)
      } else {
        block(brick(), x, .36, -d, .37, .72, 1)
      }
      if(torch)block('torch',x,(timber ? .96 : .98)+.3125,-d)
    }
    // Even the widest cap must not poke into a break or a moving trapdoor.
    if (d % 16 === 9 && length - d > 7 &&
        !obstacles.some(o => Math.abs(o.d - d) < 3 + (o.len || 1) / 2)) pier(d)
  }
  pier(length)
  if(seg.fork){
    // A five-wide landing with a closed far edge, two different exit surfaces
    // and identical lights. All tiles share the existing bridge instances.
    for(let x=-2;x<=2;x++){
      for(let z=-2;z<=2;z++){
        const lamp=z===0 && Math.abs(x)>0
        block(lamp?'crystal':x===0&&z===0?'carved':brick(),x,-.5,z-length)
      }
      block('brick',x,.36,-length-2.12,1,.72,.37)
      if(Math.abs(x)===2){
        block('carved',x,.85,-length-2.12,.8,.5,.8)
        block('crystal',x,1.48,-length-2.12,.78,.78,.78)
      }
    }
    for(const side of [-1,1]){
      const timber=side===seg.woodSide
      for(let d=3;d<=FORK_APRON;d++){
        const x=side*d
        for(let z=-2;z<=2;z++)block(timber?'birch':brick(),x,-.5,z-length)
        for(const rail of [-1,1]){
          const z=rail*(timber?2.2:2.12)-length
          if(timber){
            block('fence',x,.48,z,.25,.96,.25)
            for(const y of [.43,.79])block('fence',x,y,z,1,.164,.126)
          }else block(brick(),x,.36,z,1,.72,.37)
        }
      }
    }
  }
}

export function createTrack(scene, tiles, models) {
  const root = new THREE.Group()
  root.name = 'Bridges'
  scene.add(root)
  const live = new Map()
  const materials = new Map()
  const batches = new Map()
  const restPoses = new Map()
  let gateKit,arrowKit,floorArrows
  const masonry=applyMasonry(models,tiles)
  const variants=createVariants(tiles)
  const lantern=makeLantern()
  const wick=torchBatch()
  const embers=torchEffects(root)
  batches.set('torch',wick)
  materials.set('torch',wick.material)
  const beacon=new THREE.BoxGeometry(.79,.79,.79)

  // All spans share one instanced draw per distinct block type. Repack only
  // when spans enter/leave the active set; animation never rebuilds the road.
  function batchFor(tile, w, h, depth) {
    if(tile==='torch')return wick
    const key = [tile, w, h, depth].join('/')
    if (batches.has(key)) return batches.get(key)
    if (!materials.has(tile)) {
      const mat = tile === 'lava' ? createLavaMaterial() : tile === 'crystal' ? lantern
        : new THREE.MeshLambertMaterial({ map: tiles[tile] })
      materials.set(tile, mat)
    }
    const geometry = new THREE.BoxGeometry(w,h,depth)
    // Preserve the metre-sized tile scale even on a narrow wall or tall pier.
    const {uv,normal} = geometry.attributes
    for (let i = 0; i < uv.count; i++) {
      const u = normal.getX(i) ? depth : w
      const v = normal.getY(i) ? depth : h
      uv.setXY(i, uv.getX(i)*u, uv.getY(i)*v)
    }
    const batch = { geometry, material: materials.get(tile), mesh: null }
    batches.set(key, batch)
    return batch
  }

  function repack() {
    for (const batch of batches.values()) {
      let count = 0
      for (const span of live.values()) count += (span.blocks.get(batch)?.length || 0) / 16
      let mesh = batch.mesh
      if (!count) {
        if (mesh) mesh.visible = false
        continue
      }
      if (!mesh || mesh.instanceMatrix.count < count) {
        if (mesh) { root.remove(mesh); mesh.dispose() }
        mesh = batch.mesh = new THREE.InstancedMesh(
          batch.geometry, batch.material, THREE.MathUtils.ceilPowerOfTwo(count))
        if(batch===wick)mesh.name='Bridge torches'
        mesh.receiveShadow = true
        root.add(mesh)
      }
      let offset = 0
      for (const span of live.values()) {
        const data = span.blocks.get(batch)
        if (!data) continue
        mesh.instanceMatrix.array.set(data, offset)
        offset += data.length
      }
      mesh.visible = true
      mesh.count = count
      mesh.instanceMatrix.needsUpdate = true
      mesh.computeBoundingSphere()
    }
  }

  function addSegment(seg) {
    const anchor = new THREE.Group()
    anchor.name = 'Span ' + seg.id
    anchor.position.set(seg.x, 0, seg.z)
    anchor.rotation.y = seg.yaw
    anchor.updateMatrix()
    root.add(anchor)
    const blocks = new Map()
    const tmp = new THREE.Matrix4()
    buildSpan(seg, (tile,x,y,z,w=1,h=1,depth=1) => {
      const key = batchFor(tile, w, h, depth)
      if (!blocks.has(key)) blocks.set(key, [])
      const data = blocks.get(key)
      tmp.makeTranslation(x,y,z).premultiply(anchor.matrix).toArray(data, data.length)
    })
    if(!seg.fork){
      const corner = (seg.turn === 1 ? models.cornerR : models.cornerL).scene.clone(true)
      corner.traverse(node=>{
        if(!node.isMesh)return
        const mat=node.material.name.split(' / ').pop()
        if(mat.startsWith('rs_'))node.visible=false
        if(mat==='gold')node.material=lantern
      })
      for(const side of [-1,1]){
        const light=new THREE.Mesh(beacon,lantern)
        light.position.set(side*2,1.375,-2.18)
        corner.add(light)
      }
      corner.position.z = -seg.length
      anchor.add(corner)
    }
    const traps = []
    const mechanisms = []
    const natural = []
    for (const obstacle of seg.obstacles) {
      const { d, kind, side } = obstacle
      if (kind === 'gap' || kind === 'edge'||kind==='lava') continue
      if(obstacle.variant==='floorArrows'){
        floorArrows??=createFloorArrowKit()
        mechanisms.push(floorArrows.add(anchor,obstacle))
        continue
      }
      if(obstacle.variant==='arrows'){
        arrowKit??=createArrowKit(tiles.moss)
        mechanisms.push(arrowKit.add(anchor,obstacle))
        continue
      }
      if(obstacle.variant){
        const object=variants.build(kind,obstacle.variant,side)
        object.position.z=-d
        anchor.add(object)
        natural.push({object,obstacle})
        continue
      }
      if (kind === 'gate') {
        gateKit ??= createGateKit(models.slide, makeRestPose)
        mechanisms.push(gateKit.add(anchor, obstacle))
        continue
      }
      const model = models[kind]
      const object = model.scene.clone(true)
      if (!restPoses.has(kind)) restPoses.set(kind, makeRestPose(model))
      const idle = restPoses.get(kind)?.clone()
      object.position.z = -d
      if (kind === 'piston' && side === -1) object.scale.x = -1
      anchor.add(object)
      if (idle) {
        idle.position.copy(object.position)
        idle.scale.copy(object.scale)
        idle.visible = false
        anchor.add(idle)
      }
      const mixer = new THREE.AnimationMixer(object)
      const clip = model.animations[0]
      mixer.clipAction(clip).play()
      mixer.setTime(0)
      traps.push({ object, idle, mixer, at: seg.start + d, duration: clip.duration, time: 0 })
    }
    live.set(seg.id, { segment: seg, anchor, blocks, traps, mechanisms, natural })
  }

  function removeSegment(id) {
    const span = live.get(id)
    root.remove(span.anchor)
    for (const { object, mixer } of span.traps) {
      mixer.stopAllAction()
      mixer.uncacheRoot(object)
    }
    // GLB geometry, materials and textures are owned by the asset loader.
    live.delete(id)
  }

  function sync(segments) {
    // A replay starts numbering at zero again, but can have a different seed.
    const wanted = new Map(segments.map(s => [s.id, s]))
    let dirty = false
    for (const [id, span] of live) {
      if (wanted.get(id) !== span.segment) { removeSegment(id); dirty = true }
    }
    for (const seg of segments) {
      if (!live.has(seg.id)) { addSegment(seg); dirty = true }
    }
    if (dirty) repack()
  }

  function update(dt, distance, speed, time, camera) {
    materials.get('lava')?.updateTime(time)
    embers.update(wick.mesh,time,camera)
    // Scrub the two-second source clips by time-to-impact. The authored
    // crossing pose is frame 66 at 60 fps, counting from frame 1.
    const velocity = Math.max(.01, speed)
    for (const { traps, mechanisms, natural } of live.values()) {
      for (const mechanism of mechanisms) mechanism(distance, velocity, time)
      for(const {object,obstacle} of natural){
        // The camera sits outside the playable lane when looking around debris.
        object.visible=obstacle.kind!=='piston'||distance-obstacle.at<.9
      }
      for (const trap of traps) {
        const left = trap.at - distance
        const localTime = (1.15 - left/velocity) * (65/60/1.15)
        const time = localTime > 0 && localTime < trap.duration ? localTime : 0
        if (trap.idle) {
          trap.idle.visible = !time && Math.abs(left) > 14
          trap.object.visible = !trap.idle.visible
        }
        if (time !== trap.time) {
          trap.mixer.setTime(time)
          trap.time = time
        }
      }
    }
  }

  function dispose() {
    for (const id of live.keys()) removeSegment(id)
    root.removeFromParent()
    gateKit?.dispose()
    arrowKit?.dispose()
    floorArrows?.dispose()
    embers.dispose()
    for(const map of Object.values(masonry))map.dispose()
    variants.dispose()
    beacon.dispose()
    lantern.map.dispose()
    lantern.dispose()
    for (const { mesh, geometry } of batches.values()) {
      mesh?.dispose()
      geometry.dispose()
    }
    for (const mat of materials.values()) if(mat!==lantern)mat.dispose()
    for (const mesh of restPoses.values()) {
      if (!mesh) continue
      mesh.geometry.dispose()
      mesh.material.map.dispose()
      mesh.material.dispose()
    }
    restPoses.clear()
    materials.clear()
    batches.clear()
    root.clear()
  }

  return { sync, update, dispose }
}
