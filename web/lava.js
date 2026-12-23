import * as THREE from 'three'

const SIZE = 16
const COUNT = 32
const FPS = 8
const colors = [
  0xf4810c, 0xff9910, 0xffaf0a, 0xffc20c, 0xffd31b, 0xffe124,
  0xffe937, 0xffef50, 0xfff568, 0xfffa8b, 0xfffdb3, 0xffffdc,
]

// Each lattice wraps on both axes. Independent phases let hot spots swell
// and disappear without moving the block's edges or scrolling the whole pool.
function field(n, seed) {
  const phases = Array.from({ length: n*n }, () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed * Math.PI / 2147483648
  })
  const cells = new Float32Array(n*n)
  return t => {
    for (let i = 0; i < cells.length; i++) cells[i] = Math.sin(t + phases[i])
    return (u, v) => {
      const x = (u+1)*n, y = (v+1)*n
      const i = Math.floor(x), j = Math.floor(y)
      const a = i%n, b = (i+1)%n, c = (j%n)*n, d = ((j+1)%n)*n
      const s = x-i, q = y-j
      return (1-q) * ((1-s)*cells[c+a]+s*cells[c+b]) +
        q * ((1-s)*cells[d+a]+s*cells[d+b])
    }
  }
}

function bake() {
  const pools = field(5, 691), bubbles = field(9, 1043), flecks = field(16, 9387)
  return Array.from({ length: COUNT }, (_, frame) => {
    const pixels = new Uint8Array(SIZE*SIZE*4)
    const angle = frame * 2 * Math.PI / COUNT
    const base = pools(angle), detail = bubbles(-angle), sparkle = flecks(2*angle)
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const u = x/SIZE, v = y/SIZE
        const drift = .055 * Math.sin(angle + v*2*Math.PI)
        const heat = base(u+drift,v)*.7 + detail(u,v-drift)*.58 + sparkle(u,v)*.21
        const color = colors[THREE.MathUtils.clamp(Math.round(6 + heat*6.5), 0, colors.length-1)]
        const p = (y*SIZE+x)*4
        pixels[p] = color >> 16
        pixels[p+1] = color >> 8
        pixels[p+2] = color
        pixels[p+3] = 255
      }
    }
    return pixels
  })
}

export function createLavaMaterial() {
  const frames = bake()
  const map = new THREE.DataTexture(frames[0], SIZE, SIZE)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.magFilter = THREE.NearestFilter
  map.minFilter = THREE.NearestMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  const material = new THREE.MeshBasicMaterial({ map, fog: true })
  material.updateTime = time => {
    const frame = frames[Math.floor(time * FPS) % COUNT]
    if (!frame || map.image.data === frame) return
    map.image.data = frame
    map.needsUpdate = true
  }
  material.addEventListener('dispose', () => map.dispose())
  return material
}
