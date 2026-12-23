import * as THREE from 'three'
import {makeBlockArt} from './block-art.js'
import {makeGravel} from './gravel.js'

// Unit grid on the bridge. Ends follow the axis of the log, including the
// forward branch. Only the broken parapet uses a half-height slab.
function fallenTree(box) {
  for(let x=-2;x<=2;x++)box('log',x,.5,0,1,1,1,0xffffff,x===2?'z':'x')
  box('log',-2,.5,1,1,1,1,0xffffff,'z')
  box('leaves',-3,.5,0)
  box('leaves',-3,1.5,0)
  box('leaves',3,.5,0)
  box('leaves',2,.5,-1)
}

function brokenArch(box) {
  // Keep the two-metre half-opening and a full block of slide clearance.
  for(const side of [-1,1]){
    box('moss',side*2.5,.5,0)
    box('brick',side*2.5,1.5,0)
    box('moss',side*2.5,2.25,0,1,.5,1)
    box('moss',side,1.5,0)
    box('brick',side*1.75,1.5,0,.5,1,1)
  }
  box('carved',0,1.5,0,1,1,1.125,0xffedcf)
  box('moss',-1.5,2.25,0,1,.5,1)
  box('leaves',-2.5,3,0)
  box('leaves',1.5,2.25,0,1,.5,1)
  box('brick',2.5,2.75,0,1,.5,1)
}

function rockfall(box) {
  // The intact pile stays on the metre grid. Smaller chips and slabs spill
  // towards the player (+Z), never past the open lane boundary at x = -.5.
  const dark=0xb6bfca, slate=0xd9e1eb, pale=0xf9fcff
  for(const [x,y,z,tile,tint] of [
    [0,0,0,'gravel',slate],[0,1,-1,'shale',dark],
    [1,0,0,'shale',dark],[1,1,0,'gravel',slate],[1,2,0,'turf'],
    [2,0,0,'shale',slate],[2,1,0,'gravel',pale],
    [0,0,-1,'shale',slate],[2,0,-1,'gravel',dark],[2,1,-1,'turf']
  ])box(tile,x,y+.5,z,1,1,1,tint)
  box('shale',0,.25,1,1,.5,1,pale)
  box('gravel',1,.5,1,1,1,1,dark)
  box('shale',1.75,.25,.75,.5,.5,.5,slate)
  box('gravel',2.25,.125,.75,.5,.25,.5,pale)
  box('shale',2,.125,1.25,.5,.25,.5,pale)
}

export function createVariants(tiles) {
  const local=makeBlockArt()
  const recipes = { 'jump/log': fallenTree, 'slide/arch': brokenArch, 'piston/rubble': rockfall }
  const cache = new Map()
  const materials = new Map()
  const unit = new THREE.BoxGeometry()
  const { position, normal, uv } = unit.attributes

  function bake(key, recipe) {
    if(recipe===rockfall){
      local.gravel=makeGravel(true)
      local.shale=makeGravel(false)
    }
    const buffers = new Map()
    const tint = new THREE.Color()
    function box(tile, x, y, z, w=1, h=1, d=1, color = 0xffffff, grain) {
      tint.setHex(color)
      for (let face = 0; face < 6; face++) {
        const axis = 'xyz'[face >> 1]
        const end = grain === axis
        const name = tile==='turf' ? (face===2?'grass_top':face===3?'dirt':'grass_side')
          : end ? 'log_top' : tile
        if (!buffers.has(name)) buffers.set(name, { pos: [], norm: [], uv: [], rgb: [], idx: [] })
        const buf = buffers.get(name)
        const start = buf.pos.length/3
        const uSize = axis === 'x' ? d : w
        const vSize = axis === 'y' ? d : h
        const rotate = grain === 'x' || (grain === 'z' && axis === 'x')
        for (let j = 0; j < 4; j++) {
          const i = face*4+j
          buf.pos.push(x+w*position.getX(i), y+h*position.getY(i), z+d*position.getZ(i))
          buf.norm.push(normal.getX(i), normal.getY(i), normal.getZ(i))
          // Carvings and sawn faces get a full tile; bricks retain world scale.
          const full = end || name === 'carved'
          const u = uv.getX(i) * (full ? 1 : uSize)
          const v = uv.getY(i) * (full ? 1 : vSize)
          if (name==='gravel'||name==='shale') {
            // Offset by whole texels so adjacent rocks do not repeat a stamp.
            buf.uv.push(u+Math.floor(5*x+9*y+3*face)/16,v+Math.floor(7*z-5*y+face)/16)
          } else if (rotate && !end) buf.uv.push(v, u)
          else buf.uv.push(u, v)
          const shade=normal.getY(i)<-.5?.6:normal.getY(i)>.5?1.0:.9
          buf.rgb.push(tint.r*shade, tint.g*shade, tint.b*shade)
        }
        for (let j = 0; j < 6; j++) buf.idx.push(start+unit.index.getX(face*6+j)-face*4)
      }
    }
    recipe(box)
    const group = new THREE.Group()
    group.name = key
    for (const [name, buf] of buffers) {
      if (!materials.has(name)) {
        materials.set(name, new THREE.MeshLambertMaterial({
          map: local[name]||tiles[name], vertexColors: true, alphaTest: name === 'leaves' ? .5 : 0
        }))
      }
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3))
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(buf.norm, 3))
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uv, 2))
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(buf.rgb, 3))
      geometry.setIndex(buf.idx)
      const mesh = new THREE.Mesh(geometry, materials.get(name))
      mesh.castShadow = mesh.receiveShadow = true
      group.add(mesh)
    }
    cache.set(key, group)
  }

  function build(kind, variant, side) {
    const key = kind + '/' + variant
    if (!recipes[key]) return null
    if (!cache.has(key)) bake(key, recipes[key])
    const model = cache.get(key).clone(true)
    if (kind === 'piston' && side === -1) model.scale.x = -1
    return model
  }

  function dispose() {
    for (const group of cache.values()) {
      for (const mesh of group.children) mesh.geometry.dispose()
    }
    for (const mat of materials.values()) mat.dispose()
    unit.dispose()
    for(const map of Object.values(local))map.dispose()
    cache.clear()
    materials.clear()
  }
  return { build, dispose }
}
