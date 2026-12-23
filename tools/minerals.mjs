// Generate the three redrawn collectible sprites and their thin glTF meshes.
// Run from any directory with node tools/minerals.mjs.
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import pngjs from 'pngjs'

const { PNG } = pngjs
const out = fileURLToPath(new URL('../output/minerals/', import.meta.url))
const assets = fileURLToPath(new URL('../public/assets/', import.meta.url))
mkdirSync(out, { recursive: true })

// Hand-drawn 16 px silhouettes. The two alloys share a mould and differ in
// reflected light, the cap, and the colour of the occluded edge.
const ingot = [
  '....111.........',
  '...1777111......',
  '..17888777111...',
  '.18887777777711.',
  '1899777777777861',
  '1866999777789761',
  '1754556999987651',
  '.00444455567651.',
  '...00054445650..',
  '......0005550...',
  '.........000....',
]
const diamond = [
  '......1111......',
  '.....198861.....',
  '....18987761....',
  '...1899634561...',
  '...1995687761...',
  '..189579998561..',
  '..176399987351..',
  '.16823888753251.',
  '.16733877543251.',
  '.15622455432261.',
  '.04542233322650.',
  '..036622224750..',
  '...0356777750...',
  '....00244300....',
  '......0000......',
]
const sprites = {
  gold: [ingot, '522d12 985017 b96a0d be7509 dc9210 f2b720 ffd946 ffeb65 fff7a0 fffff1'],
  iron: [ingot, '24283a 495364 565e70 626e82 8993a3 afb8c8 d1d8e0 e6eaf0 f2f7fc ffffff'],
  diamond: [diamond, '092d43 09516a 087590 13a0b7 16c1cb 37dcd9 57f2e1 8affee c1fff7 f6ffff'],
}
const rgb = hex => [0, 2, 4].map(j => Number.parseInt(hex.slice(j, j + 2), 16))
function sprite(name, rows, palette) {
  if (rows.length > 16 || rows.some(r => !/^[.0-9]{16}$/.test(r))) throw Error(name + ': bad pixel row')
  const image = new PNG({ width: 16, height: 16 })
  const colors = palette.split(' ').map(rgb)
  const top = Math.floor((16 - rows.length) / 2)
  rows.forEach((row, y) => [...row].forEach((cell, x) => {
    if (cell !== '.') image.data.set([...colors[+cell], 255], 4 * (16 * (y + top) + x))
  }))
  return image
}

function makeGlb(name, image, png) {
  const solid = (x, y) => x >= 0 && x < 16 && y >= 0 && y < 16 && image.data[(y * 16 + x) * 4 + 3]
  let x0 = 16, y0 = 16, x1 = 0, y1 = 0
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (solid(x, y)) {
    x0 = Math.min(x0, x); y0 = Math.min(y0, y)
    x1 = Math.max(x + 1, x1); y1 = Math.max(y + 1, y1)
  }
  const unit = .65 / Math.max(x1 - x0, y1 - y0)
  const verts = [], normals = [], coords = [], indices = []
  function quad(corners, normal, center) {
    const i = verts.length / 3
    for (const [x, y, z] of corners) {
      verts.push((x - (x0 + x1) / 2) * unit, ((y0 + y1) / 2 - y) * unit, z * unit)
      normals.push(...normal)
      const [u,v] = center || [x,y]
      coords.push(u / 16, v / 16)
    }
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  // A quad per solid horizontal run keeps the outline exact even in viewers
  // that ignore the alpha-cutout flag. No internal walls between texels.
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (solid(x,y)) {
    if (!solid(x-1,y)) {
      let end = x+1
      while (solid(end,y)) end++
      for (const s of [1,-1]) {
        const z = s*.5
        const strip = [[x,y,z], [x,y+1,z], [end,y+1,z], [end,y,z]]
        quad(s > 0 ? strip : strip.reverse(), [0,0,s])
      }
    }
    function edge(ax, ay, bx, by) {
      quad([[ax,ay,.5],[ax,ay,-.5],[bx,by,-.5],[bx,by,.5]], [ay-by,ax-bx,0], [x+.5,y+.5])
    }
    if (!solid(x-1,y)) edge(x,y,x,y+1)
    if (!solid(x+1,y)) edge(x+1,y+1,x+1,y)
    if (!solid(x,y-1)) edge(x+1,y,x,y)
    if (!solid(x,y+1)) edge(x,y+1,x+1,y+1)
  }
  const dimensions = [(x1-x0)*unit*.5, (y1-y0)*unit*.5, unit*.5].map(Math.fround)
  const blocks = [verts, normals, coords].map(a => Buffer.from(new Float32Array(a).buffer))
  blocks.push(Buffer.from(new Uint16Array(indices).buffer), png)
  let length = 0
  const views = blocks.map((data, i) => {
    const view = { buffer: 0, byteOffset: length, byteLength: data.length }
    if (i < 4) view.target = i === 3 ? 34963 : 34962
    length += data.length
    return view
  })
  const doc = {
    asset: { version: '2.0', generator: 'Skytrail • Pixel foundry' },
    scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name, mesh: 0 }],
    meshes: [{ name, primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3, material: 0 }] }],
    materials: [{ name, alphaMode: 'MASK', alphaCutoff: .5,
      pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: .85 } }],
    images: [{ name, mimeType: 'image/png', bufferView: 4 }],
    textures: [{ source: 0, sampler: 0 }],
    samplers: [{ magFilter: 9728, minFilter: 9728, wrapS: 33071, wrapT: 33071 }],
    buffers: [{ byteLength: length }], bufferViews: views,
    accessors: ['VEC3','VEC3','VEC2','SCALAR'].map((type,i) => ({
      bufferView: i, componentType: i === 3 ? 5123 : 5126,
      type, count: i === 3 ? indices.length : verts.length / 3,
      ...(i === 0 && { min: dimensions.map(x => -x), max: dimensions }),
    })),
  }
  const words = (...values) => Buffer.from(new Uint32Array(values).buffer)
  function chunk(type, data, fill) {
    const pad = Buffer.alloc((4 - data.length % 4) % 4, fill)
    return Buffer.concat([words(data.length + pad.length, type), data, pad])
  }
  const json = chunk(0x4e4f534a, Buffer.from(JSON.stringify(doc)), 32)
  const bin = chunk(0x004e4942, Buffer.concat(blocks), 0)
  return Buffer.concat([words(0x46546c67, 2, 12 + json.length + bin.length), json, bin])
}

function showcase(images) {
  const width = 384*images.length, height = 432, pitch = 16
  const frame = new PNG({ width, height })
  const rect = (x, y, w, h, color) => {
    for (let i = y; i < y + h; i++) for (let j = x; j < x + w; j++)
      frame.data.set([...color,255], (i*width+j)*4)
  }
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const r = Math.hypot((x % 384 - 192) / 252, (y - 180) / 250)
    const t = Math.max(0, 1-r) ** 2 * 37 + (1-y/height)*14
    const noise = ((x >> 3) * 47 ^ (y >> 3) * 19) % 5
    const k = t + noise*.55
    frame.data.set([18+k, 26+k, 38+k, 255], (y*width+x)*4)
  }
  images.forEach((item, i) => {
    const cx = i*384 + 192
    if (i) rect(cx-192, 106, 1, 220, rgb('35414e'))
    for (const shadow of [true,false]) {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const p = 4*(y*16+x)
        if (item.data[p+3]) rect(cx + (x-8)*pitch, 82+y*pitch+(shadow?12:0),
          pitch,pitch,shadow ? rgb('101823') : item.data.subarray(p,p+3))
      }
    }
  })
  return PNG.sync.write(frame)
}

const images = []
for (const [name, [rows,palette]] of Object.entries(sprites)) {
  const image = sprite(name, rows, palette)
  const png = PNG.sync.write(image)
  const glb = makeGlb(name, image, png)
  writeFileSync(join(out, name+'.png'), png)
  writeFileSync(join(out, name+'.glb'), glb)
  writeFileSync(join(assets, name+'.glb'), glb)
  images.push(image)
}
writeFileSync(join(out, 'mineral-lineup.png'), showcase(images))
// The emerald deliberately keeps its original faceted Blender mesh.
const source=join(out,'../ridge/modules/Emerald.glb')
if(existsSync(source))copyFileSync(source,join(assets,'emerald.glb'))
copyFileSync(join(assets,'emerald.glb'),join(out,'emerald.glb'))
