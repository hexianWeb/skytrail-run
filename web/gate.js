import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { LANE, ease, GATE_WARN, gateStroke } from './game.js'

// Three variants share the slide trap's pixel textures. Only the two loaded
// pistons move. Their lamps double as the blocks that close the passage.
export function createGateKit(slide, bake) {
  const materials = new Map()
  slide.scene.traverse(node => {
    if (node.isMesh) materials.set(node.material.name.split(' / ').pop(), node.material)
  })
  const templates = new Map()
  const geometries = new Set()
  const atlases = new Set()

  function part(name, boxes) {
    const group = new THREE.Group()
    for (const [key, x, y, width, height, depth = 1, z = 0] of boxes) {
      const geometry = new THREE.BoxGeometry(width, height, depth).translate(x, y, z)
      // BoxGeometry's top edge is v=1, whereas the GLB uses v=0.
      const uv = geometry.attributes.uv
      for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i))
      group.add(new THREE.Mesh(geometry, materials.get(key)))
    }
    const first = group.children[0].material
    const uniform = group.children.every(mesh => mesh.material === first)
    const packed = uniform
      ? new THREE.Mesh(mergeGeometries(group.children.map(mesh => mesh.geometry)), first)
      : bake({ scene: group })
    if (packed) {
      for (const mesh of group.children) mesh.geometry.dispose()
      if (!uniform) atlases.add(packed.material)
    }
    const result = packed || group
    result.name = name
    result.traverse(node => {
      if (!node.isMesh) return
      node.receiveShadow = true
      geometries.add(node.geometry)
    })
    return result
  }

  function build(open) {
    const frame = [], plates = [], rods = [], lamps = []
    for (const side of [-1, 1]) {
      const x = side * (1.5 * LANE + .36)
      for (let row = 0; row < 4; row++) {
        frame.push([row ? 'brick' : 'moss', x, (row + .5) * .875, .72, .875])
      }
    }
    for (const lane of [-1, 0, 1]) {
      const x = lane * LANE
      frame.push(['rs_caseD', x, 3, LANE, 1])
      const plate = ['rs_stickyD', x, 2.375, LANE - .008, .25]
      if (lane === open) {
        frame.push(plate, ['rs_grip', x, 2.246, LANE - .012, .008, .996])
        continue
      }
      plates.push(plate)
      rods.push(['rs_rodD', x, -.5, .31, 1, .31])
      lamps.push(['rs_lamp', x, 1.665, LANE - .014, 1.17, .996])
    }
    const root = new THREE.Group()
    root.name = 'Gate'
    const shaft = part('Shafts', rods)
    shaft.position.y = 2.5
    shaft.visible = false
    const head = part('Heads', plates)
    head.add(part('Loads', lamps))
    root.add(part('Frame', frame), shaft, head)
    return root
  }

  function add(anchor, obstacle) {
    const { side, d, at } = obstacle
    if (!templates.has(side)) templates.set(side, build(side))
    const gate = templates.get(side).clone()
    gate.position.z = -d
    anchor.add(gate)
    const head = gate.getObjectByName('Heads')
    const lamps = gate.getObjectByName('Loads')
    const rods = gate.getObjectByName('Shafts')
    return (distance, velocity, time) => {
      const left = at - distance
      // Once crossed, clear the camera ray before the lintel fills the view.
      gate.visible = left > -.65
      if (!gate.visible) return
      const age=obstacle.poweredAt===undefined?GATE_WARN-left/velocity:time-obstacle.poweredAt
      if (age>=0) lamps.material = materials.get('rs_litlamp')
      const stroke=left>=0?gateStroke(age):1-ease(-left/.65)
      head.position.y = -stroke
      rods.visible = stroke > 0
      rods.scale.y = Math.max(.001, stroke)
    }
  }

  function dispose() {
    for (const geometry of geometries) geometry.dispose()
    for (const material of atlases) {
      material.map.dispose()
      material.dispose()
    }
    templates.clear()
    geometries.clear()
    atlases.clear()
  }
  return { add, dispose }
}
