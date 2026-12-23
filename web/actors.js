import * as THREE from 'three'
import { stepRate } from './game.js'

const { clamp, smoothstep } = THREE.MathUtils
const ramp = (t, a, b) => smoothstep(t, a, b)
const damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt)
// The run clip plants a foot just before frames 3 and 17 of its 28-frame cycle.
const supportFoot = phase => Math.floor((phase + .405) * 2) % 2

// The courier and the longarm have rigid joints and share exactly the same
// channels across takes within each GLB. Sample directly at the game's clock,
// including on the very first frame of a touch or an interrupted action.
function sampler(model) {
  const slots = model.animations[0].tracks.map(track => {
    const { nodeName, propertyName } = THREE.PropertyBinding.parseTrackName(track.name)
    const node = model.scene.getObjectByName(nodeName)
    const value = node[propertyName]
    return {
      name: track.name, node, value,
      previous: value.clone(), target: value.clone(),
      mix: value.isQuaternion ? 'slerp' : 'lerp'
    }
  })
  const takes = {}
  for (const clip of model.animations) {
    const tracks = new Map(clip.tracks.map(t => [t.name, t]))
    takes[clip.name] = slots.map(s => tracks.get(s.name).createInterpolant())
  }
  return {
    slots, takes,
    save() {
      for (const s of slots) s.previous.copy(s.value)
    },
    enter(weight) {
      if (weight >= 1) return
      for (const s of slots) s.value[s.mix](s.previous, 1 - weight)
    },
    sample(name, seconds, weight = 1) {
      if (weight <= 0) return
      const pose = takes[name]
      for (let i = 0; i < slots.length; i++) {
        const s = slots[i]
        const data = pose[i].evaluate(seconds)
        if (weight >= 1) s.value.fromArray(data)
        else s.value[s.mix](s.target.fromArray(data), weight)
      }
    }
  }
}

// Turns are authored on top of the same gait, starting half a stride apart.
// Extract the local differences once so any foot phase can enter a corner.
// The game's path owns the full yaw. Only gaze, shoulders and bank are added.
function turnLayers(rig, hips) {
  const layers = {}
  const base = new THREE.Quaternion()
  const offset = new THREE.Quaternion()
  for (const name of ['TurnL', 'TurnR']) {
    const layer = layers[name] = []
    rig.slots.forEach(({ value, node }, i) => {
      if (node === hips || !value.isQuaternion) return
      const samples = rig.takes[name][i]
      const times = samples.parameterPositions
      const keys = new Float32Array(times.length * 4)
      for (let f = 0; f < times.length; f++) {
        const phase = (f + (name === 'TurnR' ? 14 : 0)) % 28
        base.fromArray(rig.takes.Run[i].evaluate(phase / 60)).invert()
        base.multiply(offset.fromArray(samples.evaluate(times[f]))).toArray(keys, f * 4)
      }
      const delta = new THREE.QuaternionKeyframeTrack('turn', times, keys)
      layer.push({ value, sample: delta.createInterpolant() })
    })
  }
  return (name, t, weight) => {
    for (const joint of layers[name]) {
      offset.fromArray(joint.sample.evaluate(t))
      joint.value.multiply(base.identity().slerp(offset, weight))
    }
  }
}

function shadowMap() {
  const n = 32
  const pixel = new Uint8Array(n * n * 4)
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const d = ((2*x + 1)/n - 1)**2 + ((2*y + 1)/n - 1)**2
      pixel[(y*n + x)*4 + 3] = 255 * (1 - ramp(d, 0, 1))**2
    }
  }
  const tex = new THREE.DataTexture(pixel, n, n)
  tex.minFilter = tex.magFilter = THREE.LinearFilter
  tex.needsUpdate = true
  return tex
}

// Resolve the exact support plane of the lower legs after blending quaternions.
// All transforms here are local. The camera, the lane and the jump arc stay
// outside this calculation. There is no per-frame scan of mesh vertices.
function groundFeet(hips) {
  const legs = hips.children.filter(c => c.name.includes('Thigh')).map(thigh => {
    const shin = thigh.children[0]
    if (!shin.geometry.boundingBox) shin.geometry.computeBoundingBox()
    return { thigh, shin, box: shin.geometry.boundingBox }
  })
  const m = new THREE.Matrix4()
  return () => {
    let minimum = 0
    for (const { thigh, shin, box } of legs) {
      thigh.updateMatrix()
      shin.updateMatrix()
      const a = m.multiplyMatrices(thigh.matrix, shin.matrix).elements
      const low = a[13] + a[1]*(a[1] > 0 ? box.min.x : box.max.x)
        + a[5]*(a[5] > 0 ? box.min.y : box.max.y)
        + a[9]*(a[9] > 0 ? box.min.z : box.max.z)
      minimum = Math.min(minimum, low)
    }
    hips.position.y = Math.max(hips.position.y, -minimum)
  }
}

// Stumble was recorded falling to the right. Reflect its local rotations and
// exchange matching limbs so either shoulder can take the first impact.
function impactPose(hips, coat) {
  const face = coat.children.find(o => o.name.endsWith('Face'))
  const limbs = []
  for (const parent of [coat, hips]) {
    const l = parent.children.find(o => o.position.x < -.1)
    const r = parent.children.find(o => o.position.x > .1)
    limbs.push([l, r], [l.children[0], r.children[0]])
  }
  const [left, right] = limbs[0]
  const saved = new THREE.Quaternion()
  const reflect = (q, src) => q.set(src.x, -src.y, -src.z, src.w)
  return (t, hitSide) => {
    if (hitSide > 0) {
      reflect(coat.quaternion, coat.quaternion)
      reflect(face.quaternion, face.quaternion)
      for (const [l, r] of limbs) {
        saved.copy(l.quaternion)
        reflect(l.quaternion, r.quaternion)
        reflect(r.quaternion, saved)
      }
    }
    const side = hitSide || -1
    const shock = ramp(t, 0, .06) * (1 - ramp(t, .06, .19))
    const tip = ramp(t, .025, .19) * (1 - ramp(t, .22, .36))
    const recover = ramp(t, .32, .45) * (1 - ramp(t, .45, .7))
    const bank = side * (.17 * shock + .23 * tip - .15 * recover)
    coat.rotation.x += (hitSide ? .34 : .51) * shock
    coat.rotation.y -= hitSide * .54 * shock
    coat.rotation.z += bank
    face.rotation.z -= .45 * bank
    face.rotation.x -= .18 * shock
    const reach = .33 * shock + .17 * tip + .11 * recover
    left.rotation.z -= reach
    right.rotation.z += reach
    return side * (.07 * recover - .13 * tip)
  }
}

export function createActors(scene, models) {
  const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI/2)
  const map = shadowMap()
  function actor(model, width, length) {
    const group = new THREE.Group()
    const shadow = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({
      map, transparent: true, depthWrite: false, opacity: .35, toneMapped: false
    }))
    shadow.name = 'Contact shadow'
    shadow.position.y = .021
    shadow.scale.set(width, 1, length)
    group.add(model.scene, shadow)
    scene.add(group)
    return { group, shadow, rig: sampler(model) }
  }

  const { group: player, rig: hero, shadow } = actor(models.player, 1.37, 1.63)
  const { group: beast, rig: enemy, shadow: beastShadow } = actor(models.beast, 2.65, 3.17)
  const body = models.player.scene
  const hips = body.children[0]
  const coat = hips.children.find(o => o.name.endsWith('Coat'))
  const stagger = impactPose(hips, coat)
  const jaw = models.beast.scene.getObjectByName('LongarmMandible')
  const skull = jaw.parent
  const bitePoint = new THREE.Vector3()
  const chest = new THREE.Vector3()
  const turnPose = turnLayers(hero, hips)
  const support = groundFeet(hips)

  let action = '', elapsed = 0, stride = 0, beastPhase = 0, chase = 0
  let turnAge = 0, turnSide = 0, steering = 0
  let dodgeAge = 0, dodgeSide = 0, lateral = 0, lastMode = '', lastTime = -1

  function update(dt, state) {
    if (state.mode === 'paused') return
    const { mode, speed = 8, time = 0, jump = -1, slide = -1, stumble = -1,
      turn = 0, strafe = 0, danger = 0, death, deathT = 0, hitSide = 0 } = state
    dt = clamp(dt, 0, .1)
    if (time < lastTime || (mode === 'ready' && lastMode !== mode)
      || (mode === 'running' && (lastMode === 'over' || lastMode === 'finish'))) {
      action = ''
      stride = beastPhase = chase = steering = lateral = turnSide = dodgeSide = 0
    }
    lastMode = mode
    lastTime = time
    body.visible = true
    body.position.set(0, 0, 0)
    body.scale.setScalar(1)
    const resting = mode === 'ready' || mode === 'finish'
    const rate = stepRate(speed)
    const previousFoot = supportFoot(stride)
    if (!resting) stride = (stride + dt * rate * 60 / 28) % 1

    // Contact and recovery take only the tail of Jump. An immediate swipe
    // still preempts this phase, even before the landing pose has settled.
    const landing = action === 'Jump' || (action === 'Land' && elapsed < .16)
    const next = death === 'fall' ? 'Fall' : death === 'caught' ? 'Caught'
      : resting ? 'Rest' : stumble >= 0 ? 'Stumble' : slide >= 0 || state.slideAfter ? 'Slide'
      : jump >= 0 ? 'Jump' : landing ? 'Land' : 'Run'
    if (next !== action) {
      hero.save()
      elapsed = action && next !== 'Land' ? dt : 1
      if (next === 'Land') elapsed = 0
      action = next
    } else elapsed += dt

    if (action === 'Rest') {
      const breath = Math.sin(time * 2.85)
      for (const s of hero.slots) {
        if (s.value.isQuaternion) s.value.identity()
      }
      hips.position.y = .767
      // Leave the hands and gaze alive on the start screen.
      const glance = Math.sin(time * 1.32)
      coat.rotation.set(-.041 + .012 * breath, .027 * glance, -.014 * breath)
      for (const child of coat.children) {
        if (child.name.endsWith('Face')) {
          child.rotation.set(.064 + .017 * breath, .135 * glance, .022 * breath)
        } else {
          const sign = Math.sign(child.position.x)
          child.rotation.set(-.075 + sign * .035 * glance, 0, sign * (.074 + .014 * breath))
          child.children[0].rotation.x = .14 + .023 * breath
        }
      }
    } else if (action === 'Jump') {
      // Frames 10..43 are the airborne part, with ~0.70 m of baked lift.
      hero.sample('Jump', (10 + 33 * jump) / 60)
      hips.position.y -= 2.8 * jump * (1 - jump)
    } else if (action === 'Land') {
      hero.sample('Jump', (43 + 14 * Math.min(1, elapsed / .16)) / 60)
    } else if (action === 'Slide') {
      // Collapse on input, hold the low silhouette and delay getting up.
      const f = state.slideAfter ? 6 + 5*ramp(elapsed,0,.085)
        : slide < .11 ? 6 + 7 * slide / .11 : slide < .88
        ? 13 + 18 * (slide - .11) / .77 : 31 + 17 * (slide - .88) / .12
      hero.sample('Slide', f / 60)
    } else if (action === 'Stumble') {
      // Skip the five neutral lead-in frames and recover into the live stride.
      hero.sample('Stumble', (5 + 50 * stumble) / 60)
      body.position.x = stagger(stumble, hitSide)
      hero.sample('Run', stride * 28 / 60, ramp(stumble, .75, 1))
    } else if (action === 'Fall' || action === 'Caught') {
      hero.sample(action, deathT)
      if (action === 'Fall' && deathT >= 7 / 60) hips.position.y = .741
    } else {
      hero.sample('Run', stride * 28 / 60)
    }

    const sidestep = Math.abs(strafe) > .19 ? Math.sign(strafe) : 0
    lateral = damp(lateral, strafe, 18, dt)
    if (sidestep && sidestep !== dodgeSide) {
      dodgeAge = 0
      dodgeSide = sidestep
    }
    dodgeAge += dt
    if (!sidestep && Math.abs(lateral) < .08) dodgeSide = 0
    steering = damp(steering, turn, 24, dt)
    const turnWeight = Math.abs(steering)
    const direction = turnWeight < .02 ? 0 : Math.sign(steering)
    if (direction !== turnSide) {
      turnSide = direction
      turnAge = 0
    }
    turnAge += dt
    if (action === 'Run') {
      if (dodgeSide && dodgeAge < .42) {
        const weight = .91 * ramp(dodgeAge, 0, .065) * (1-ramp(dodgeAge, .22, .42))
          * ramp(Math.abs(lateral), .03, .58) * (1-turnWeight)
        hero.sample(dodgeSide > 0 ? 'DodgeR' : 'DodgeL', dodgeAge * 1.19, weight)
      }
      coat.rotateZ(-.103 * lateral * (1-turnWeight))
    } else if (action === 'Jump' || action === 'Slide') {
      coat.rotateZ(-(action === 'Jump' ? .15 : .065)*lateral*(1-turnWeight))
      coat.rotateY(-.12*lateral)
    }
    if (turnSide && !death && !resting && action !== 'Stumble') {
      const weight = action === 'Run' ? 1 : action === 'Jump' ? .46 : .14
      turnPose(turnSide > 0 ? 'TurnR' : 'TurnL', Math.min(turnAge*1.24, .245), weight*turnWeight)
    }
    hips.position.x = hips.position.z = 0
    hips.quaternion.identity()
    const blend = action === 'Slide' || action === 'Stumble' ? .043 : action === 'Rest' ? .21 : .079
    if (action !== 'Land') hero.enter(ramp(elapsed, 0, blend))
    const height = Math.max(0, state.height ?? (jump >= 0 ? 6.4*jump*(1-jump) : 0))
    if (action !== 'Fall' && (action !== 'Jump' || height < .08)) support()
    const shrink = 1 / (1 + .32*height)
    shadow.position.set(body.position.x, .021-height, 0)
    shadow.visible = death !== 'fall'
    shadow.scale.set(1.37*shrink, 1, (action === 'Slide' ? 2.34 : 1.63)*shrink)
    shadow.material.opacity = .36*shrink*shrink

    // Synchronised feet between the two looping beast takes prevent a hard
    // gait switch when danger rises. The catch is a one-shot at game time.
    if (beast.visible || death === 'caught') {
      chase = damp(chase, ramp(danger, .12, .84), 7, dt)
      beastPhase = (beastPhase + dt * rate * (resting ? .58 : 1) * 60 / (40 - 12*chase)) % 1
      enemy.sample('Run', beastPhase * 40 / 60)
      enemy.sample('Chase', beastPhase * 28 / 60, chase)
      if (death === 'caught') {
        enemy.sample('Lunge', deathT, ramp(deathT, 0, .075))
        const open = ramp(deathT, .13, .31) * (1 - ramp(deathT, .49, .6))
        jaw.rotation.x -= .62 * open
        skull.rotation.x += .16 * open

        // Halfway between the upper bill and the moving jaw, in world space.
        // Track the actual bite even if the two actors straddle a turn.
        bitePoint.set(0, 0, -.25).applyQuaternion(jaw.quaternion)
        bitePoint.z -= .25
        bitePoint.multiplyScalar(.5).add(jaw.position)
        skull.localToWorld(bitePoint)
        const pull = ramp(deathT, .29, .6)
        const size = 1 - ramp(deathT, .34, .6)
        chest.set(0, .26, 0).applyQuaternion(coat.quaternion).add(hips.position)
        // Scale around the chest instead of dragging the feet up from below.
        player.worldToLocal(body.position.copy(bitePoint))
        body.position.multiplyScalar(pull).addScaledVector(chest, 1 - pull - size)
        body.position.y += .14 * Math.sin(Math.PI * pull)
        body.scale.setScalar(Math.max(.001, size))
        body.visible = deathT < .6
        shadow.visible = size > .03
        shadow.scale.multiplyScalar(size)
        shadow.material.opacity *= size * size
      }
      beastShadow.material.opacity = .39 - .085 * (death === 'caught' ? ramp(deathT, .12, .31) : 0)
    }
    const foot = supportFoot(stride)
    if (action === 'Run' && foot !== previousFoot) return foot
  }
  return { player, beast, update, bitePoint }
}
