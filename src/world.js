import * as T from 'three'
import { createLocations, hallPedestal, palettes, width } from './locations.js'
import { roomCenter, roomLength } from './story.js'
import { createArchi } from './character.js'
import { createCamera } from './camera.js'
import { floorHeight, nextDoor, roomEntry, roomLayout } from './routes.js'
import { closestPointOnPath, distanceXZ, findPath, pointAlongPath, segmentClear } from './navigation.js'

export function createWorld(canvas, callbacks) {
  const scene = new T.Scene()
  const hallBackground = new T.Color('#4f5268'), hallFog = new T.Color('#6e6071'), morningFog = new T.Color('#c0b8ae')
  scene.background = hallBackground
  scene.fog = new T.FogExp2(hallFog, .021)
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.outputColorSpace = T.SRGBColorSpace
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.30
  renderer.shadowMap.type = T.PCFShadowMap

  const fill = new T.HemisphereLight('#ffeed4', '#667c9b', 1.76)
  scene.add(fill)
  const key = new T.DirectionalLight('#ffe2b5', 2.3)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  Object.assign(key.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: .5, far: 32 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.bias = -.00065
  key.shadow.normalBias = .045
  scene.add(key, key.target)
  const accent = new T.PointLight('#ffc67a', 28, 13, 1.9)
  scene.add(accent)
  const roomColors = palettes.map(([, , light]) => new T.Color(light))

  const location = createLocations(scene)
  const hero = createArchi(scene)
  const camera = createCamera(renderer, [...location.obstacles, ...location.cameraObstacles])
  const player = hero.root.position
  let currentRoom = 0, time = 0, last = 0, stepClock = 0, tickClock = 0, started = false
  let routeCache = null, elevation = 0, highGraphics = true, epilogueClockStart = null
  const screenPoint = new T.Vector3()
  const playerRadius = .38

  const trail = new T.Group()
  let trailRoute = null, trailOffset = 0, trailOpacity = 0
  scene.add(trail)
  const dustCanvas = document.createElement('canvas')
  dustCanvas.width = dustCanvas.height = 48
  const ctx = dustCanvas.getContext('2d')
  const radial = ctx.createRadialGradient(24, 24, 1, 24, 24, 24)
  radial.addColorStop(0, '#fff7d7')
  radial.addColorStop(.23, '#ffdd86ee')
  radial.addColorStop(.52, '#ffac4560')
  radial.addColorStop(1, '#ffb44400')
  ctx.fillStyle = radial
  ctx.fillRect(0, 0, 48, 48)
  const dot = new T.CanvasTexture(dustCanvas)
  const dotMaterial = new T.SpriteMaterial({ map: dot, depthWrite: false, color: '#ffd289', blending: T.AdditiveBlending })
  const crestHalo = new T.Sprite(new T.SpriteMaterial({
    map: dot, depthWrite: false, color: '#ffc66b', opacity: .59, blending: T.AdditiveBlending,
  }))
  crestHalo.position.z = .13
  crestHalo.visible = false
  location.specials.crest.add(crestHalo)
  const letterGlow = new T.Sprite(new T.SpriteMaterial({
    map: dot, depthWrite: false, color: '#ffca74', blending: T.AdditiveBlending,
  }))
  letterGlow.position.set(-4.2, 1.23, .53)
  letterGlow.visible = false
  scene.add(letterGlow)
  for (let i = 0; i < 11; i++) {
    const spark = new T.Sprite(dotMaterial.clone())
    trail.add(spark)
  }
  const dustGeometry = new T.BufferGeometry()
  const motes = Array.from({ length: 100 }, () => [Math.random() * 16 - 8, Math.random() * 5 + .54, Math.random() * 20 - 10, Math.random() * 7])
  const dustPositions = new Float32Array(motes.length * 3)
  dustGeometry.setAttribute('position', new T.BufferAttribute(dustPositions, 3))
  const air = new T.Points(dustGeometry, new T.PointsMaterial({
    color: '#ffce78', transparent: true, opacity: .56, map: dot, size: .14, depthWrite: false, blending: T.AdditiveBlending,
  }))
  air.frustumCulled = false
  scene.add(air)

  const nav = {
    letter: { x: -4.20, z: .5 }, warmup: { x: 0, z: 3.4 }, final: hallPedestal,
    chest: { x: 3.32, z: -6.94 },
  }

  function blocked(x, z) {
    if (Math.abs(x) > width - .5 || z > 9.48 || z < roomCenter(5) - 9.5) return true
    return location.obstacles.some(({ bounds, off }) => !off &&
      x > bounds.min.x - playerRadius && x < bounds.max.x + playerRadius &&
      z > bounds.min.z - playerRadius && z < bounds.max.z + playerRadius)
  }
  function roomAt(z) { return Math.max(0, Math.min(5, Math.floor((-z + roomLength / 2) / roomLength))) }
  function placeRoomLights() {
    const center = roomCenter(currentRoom)
    const adjacent = T.MathUtils.clamp(currentRoom + (player.z < center ? 1 : -1), 0, roomColors.length - 1)
    const blend = T.MathUtils.smoothstep(Math.abs(player.z - center), 6.8, roomLength / 2) * .5
    const lightZ = T.MathUtils.lerp(center, roomCenter(adjacent), blend)
    key.position.set(-4.5, 8, lightZ + 4.1)
    key.target.position.set(0, 0, lightZ - 1)
    accent.position.set(-3.3, 3.83, lightZ - 2)
    accent.color.copy(roomColors[currentRoom]).lerp(roomColors[adjacent], blend)
  }
  function switchRoom(room, notify = true) {
    currentRoom = room
    routeCache = null
    location.chunks.forEach((chunk, index) => { chunk.visible = Math.abs(index - room) <= 1 })
    placeRoomLights()
    if (notify) callbacks.room(room)
  }
  function resize() { camera.resize() }
  addEventListener('resize', resize)

  const lanternWarm = new T.MeshBasicMaterial({ color: '#ffe9aa' })
  const lanternCold = new T.MeshBasicMaterial({ color: '#544c58' })
  const warmLanterns = location.lights.filter(light => light.warm !== undefined)
  const hallLamps = location.lights.filter(light => light.room === 0)
  const filmLamps = hallLamps.map(({ mesh }, index) => ({
    mesh,
    material: lanternWarm.clone(),
    extinguishAt: .19 + index / (hallLamps.length - 1) * .49,
  }))
  const hallClock = location.clocks.find(clock => !clock.tower)
  const royalGate = location.gates.find(gate => gate.wake === 'final')
  const filmTarget = new T.Vector3()
  const warmLight = new T.PointLight('#ffc976', 0, 5.6, 1.6)
  scene.add(warmLight)
  function nearest(all = targets()) {
    return all.filter(item => distanceXZ(player, item) <= item.radius)
      .sort((a, b) => distanceXZ(player, a) - distanceXZ(player, b))[0]
  }
  function targets() {
    const actions = callbacks.actions(currentRoom)
    const all = actions.filter(type => type !== 'cards').map(type => {
      const { x, z } = type === 'puzzle' ? roomLayout(currentRoom).stand : nav[type]
      return { type, x, z: roomCenter(currentRoom) + z, radius: type === 'warmup' ? 2.20 : 2.15 }
    })
    if (actions.includes('cards')) {
      location.clues.forEach(({ id, room, x, z, object }) => {
        if (room === currentRoom && object.visible) all.push({ type: 'card', id, x, z, radius: 1.85 })
      })
    }
    return all
  }
  function guide(near, targetsHere) {
    if (near) return { goal: near }
    const retained = targetsHere.find(item => item.x === routeCache?.goal.x && item.z === routeCache.goal.z)
    const next = callbacks.route(currentRoom)
    const goal = targetsHere.length
      ? retained ?? targetsHere.sort((a, b) => distanceXZ(player, a) - distanceXZ(player, b))[0]
      : next !== currentRoom && next !== null ? nextDoor(currentRoom, next) : null
    if (!goal) { routeCache = null; return null }

    if (routeCache?.goal.x === goal.x && routeCache.goal.z === goal.z) {
      const join = closestPointOnPath(routeCache.start, routeCache.path, player)
      if (join.gap < (routeCache.path.length ? 1.05 : .35) && segmentClear(player, join.point, routeCache.blocked)) {
        return { goal, route: routeCache, offset: join.offset }
      }
    }
    const center = roomCenter(currentRoom)
    const localObstacles = location.obstacles.filter(({ bounds, off }) => !off &&
      bounds.min.z < center + 13 && bounds.max.z > center - 13)
    const blockedWithMargin = (x, z, margin) => localObstacles.some(({ bounds }) =>
      x > bounds.min.x - margin && x < bounds.max.x + margin && z > bounds.min.z - margin && z < bounds.max.z + margin)
    const blocked = (x, z) => blockedWithMargin(x, z, playerRadius)
    const margin = blockedWithMargin(player.x, player.z, playerRadius + .05) ? playerRadius : playerRadius + .05
    const start = { x: player.x, z: player.z }
    const path = findPath(start, goal, {
      minX: -width + .65, maxX: width - .65, minZ: center - 12, maxZ: center + 12,
    }, (x, z) => blockedWithMargin(x, z, margin))
    const length = path.reduce((sum, point, i) => sum + distanceXZ(i ? path[i - 1] : start, point), 0)
    routeCache = { goal, start, path, length, blocked }
    return { goal, route: routeCache, offset: 0 }
  }

  function showTrail(guidance, dt) {
    const desired = guidance?.route?.length > .15 ? guidance.route : null
    if (desired === trailRoute && desired) {
      trailOpacity = Math.min(1, trailOpacity + dt * 4.2)
      trailOffset = T.MathUtils.damp(trailOffset, guidance.offset, 22, dt)
    } else {
      trailOpacity = Math.max(0, trailOpacity - dt * 7)
      if (!trailOpacity) {
        trailRoute = desired
        trailOffset = guidance?.offset ?? 0
      }
    }
    trail.visible = trailOpacity > 0
    if (!trail.visible) return

    const spacing = .76, span = spacing * trail.children.length
    const end = Math.min(trailRoute.length, trailOffset + span)
    trail.children.forEach((spark, i) => {
      // Measure from the original route so the lights don't rescale as Archi moves.
      const progress = T.MathUtils.euclideanModulo(time * 1.4 + i * spacing - trailOffset, span)
      const distance = trailOffset + progress
      const opacity = trailOpacity * T.MathUtils.smoothstep(progress, .05, .83) * T.MathUtils.smoothstep(end - distance, .03, .85)
      spark.material.opacity = opacity
      spark.visible = opacity > .008
      if (!spark.visible) return
      const point = pointAlongPath(trailRoute.start, trailRoute.path, distance)
      const floor = floorHeight(roomAt(point.z), point.x, point.z)
      spark.position.set(point.x, T.MathUtils.damp(spark.position.y, floor + .15 + .045 * Math.sin(time * 2.7 + i), 22, dt), point.z)
      spark.scale.setScalar(.20 + progress / span * .10)
    })
  }

  function sync() {
    letterGlow.visible = false
    location.exterior.root.visible = false
    scene.background = hallBackground
    scene.fog.color.copy(hallFog)
    scene.fog.density = .021
    air.visible = highGraphics
    crestHalo.material.opacity = .59
    location.specials.crest.scale.setScalar(1)
    warmLight.distance = 5.6
    const state = callbacks.state()
    for (const gate of location.gates) {
      gate.open = gate === royalGate ? state.won && !state.cinematic : callbacks.accessible(gate.wake)
      if (!started) setGateOpenness(gate, Number(gate.open))
    }
    for (const light of location.lights) {
      light.on = light.warm === undefined ? light.room !== 0 || state.lit : light.warm < state.warm || state.lit
      light.mesh.material = light.on ? lanternWarm : lanternCold
    }
    const lastLit = warmLanterns[Math.max(0, state.warm - 1)]
    lastLit.mesh.getWorldPosition(warmLight.position)
    warmLight.intensity = state.lit ? 12 : state.warm ? 4 + state.warm * .45 : 0
    for (const marker of location.clues) {
      const round = state.rounds[marker.room - 1]
      marker.object.visible = round.selection.includes(marker.id) && !round.earned.includes(marker.id) && !round.complete
    }
    for (let i = 1; i <= 5; i++) location.specials[`picture${i}`].visible = state.rounds[i - 1].complete
    location.specials.key.visible = state.keyReady && !state.rounds[2].complete
    location.specials.crest.visible = state.crest
  }

  function setGateOpenness(gate, openness) {
    gate.openness = openness
    if (gate.collider.off !== (openness > .87)) routeCache = null
    gate.collider.off = openness > .87
    gate.nodes.forEach(({ leaf, localBounds, cameraCollider }, side) => {
      leaf.rotation.y = (side ? 1 : -1) * openness * 1.60
      leaf.updateWorldMatrix(true, false)
      cameraCollider.bounds.copy(localBounds).applyMatrix4(leaf.matrixWorld)
    })
  }

  function position(x, z, yaw = 0) {
    // Relocate old saves that now overlap a wall, door or moved prop.
    const entry = blocked(x, z) ? roomEntry(roomAt(z)) : { x, z }
    player.set(entry.x, 0, entry.z)
    camera.yaw = yaw
    hero.root.rotation.y = yaw
    switchRoom(roomAt(player.z), false)
    elevation = floorHeight(currentRoom, player.x, player.z)
    camera.follow(player, elevation, .016, true)
    trailRoute = null
    trailOpacity = 0
    trail.visible = false
    callbacks.beacon(null)
  }

  const api = {
    orbitCrest(distance) { position(hallPedestal.x, hallPedestal.z + distance) },
    start(x, z, yaw) {
      epilogueClockStart = null
      sync()
      location.gates.forEach(gate => setGateOpenness(gate, Number(gate.open)))
      if (!started) {
        resize()
        started = true
        requestAnimationFrame(animate)
      }
      position(x, z, yaw)
      sync()
    },
    position, sync, nearest,
    get room() { return currentRoom },
    get pose() { return { x: player.x, z: player.z, yaw: camera.yaw, room: currentRoom } },
    look: (dx, dy) => camera.look(dx, dy),
    react: type => hero.react(type, time),
    quality(value) {
      highGraphics = value === 'high'
      renderer.setPixelRatio(Math.min(devicePixelRatio, value === 'high' ? 1.6 : 1))
      renderer.shadowMap.enabled = highGraphics
      air.visible = highGraphics
      renderer.toneMappingExposure = value === 'high' ? 1.30 : 1.22
      resize()
    },
  }

  function renderFilm(frame, dt) {
    const { shot, kind, fraction, reduced } = frame
    const { actor: { to, from = to, start, end, steps, facing }, focus, noticeAt, waveAt, entrance } = shot
    const elapsed = fraction * shot.seconds
    const progress = reduced ? Number(!entrance) : steps ? T.MathUtils.smoothstep(elapsed, start, end) : 1
    const dx = to[0] - from[0], dz = to[1] - from[1]
    player.set(from[0] + dx * progress, 0, from[1] + dz * progress)
    hero.root.rotation.y = facing ?? -Math.atan2(dx, -dz)
    hero.root.visible = true
    const noticed = noticeAt !== undefined && (reduced || elapsed >= noticeAt)
    const lookDown = !noticed ? 0 : reduced ? 1 : T.MathUtils.smoothstep(elapsed, noticeAt, noticeAt + .58)
    const gesture = noticed && !reduced ? lookDown * (1 - T.MathUtils.smoothstep(elapsed, noticeAt + .76, noticeAt + 1.55)) : 0
    const walk = steps ? { distance: Math.hypot(dx, dz), progress, steps } : null
    const wave = waveAt !== undefined && !reduced ?
      T.MathUtils.smoothstep(elapsed, waveAt, waveAt + .48) * (1 - T.MathUtils.smoothstep(elapsed, waveAt + 2.05, waveAt + 2.65)) : 0
    hero.update(time, dt, 0, false, 0, { walk, lookDown, gesture, wave })
    if (kind === 'epilogue') updateEpilogue(frame, elapsed)
    else updatePrologue(frame, noticed, lookDown)
    trail.visible = false

    if (entrance) frameCastleEntrance(shot, reduced ? 0 : fraction)
    else {
      const drift = reduced ? .5 : T.MathUtils.smoothstep(fraction, 0, 1)
      camera.camera.position.set(
        T.MathUtils.lerp(shot.from[0], shot.to[0], drift),
        T.MathUtils.lerp(shot.from[1], shot.to[1], drift),
        T.MathUtils.lerp(shot.from[2], shot.to[2], drift),
      )
      filmTarget.set(...focus)
      if (camera.camera.aspect < .85) camera.camera.position.lerp(filmTarget, kind === 'epilogue' ? -.34 : -.22)
    }
    camera.camera.lookAt(filmTarget)
    renderer.render(scene, camera.camera)
  }

  function frameCastleEntrance(shot, fraction) {
    const portrait = camera.camera.aspect < .85
    const travel = T.MathUtils.smoothstep(fraction, 0, 1)
    const align = T.MathUtils.smoothstep(fraction, 0, .70)
    const descend = 1 - (1 - align) ** 1.42
    const follow = T.MathUtils.smoothstep(fraction, .28, .96)
    const portraitSpace = portrait ? 14.5 * (1 - T.MathUtils.smoothstep(fraction, 0, .49)) : 0
    camera.camera.position.set(
      T.MathUtils.lerp(shot.from[0] * (portrait ? .61 : 1), shot.to[0], align),
      T.MathUtils.lerp(shot.from[1], shot.to[1], descend),
      T.MathUtils.lerp(shot.from[2], shot.to[2], travel) + portraitSpace,
    )
    filmTarget.set(
      0,
      T.MathUtils.lerp(shot.overview[1], shot.focus[1], T.MathUtils.smoothstep(fraction, .02, .58)),
      T.MathUtils.lerp(shot.overview[2], shot.focus[2], follow),
    )
  }

  function updatePrologue({ shot, index, fraction, reduced }, noticed, lookDown) {
    air.visible = false
    const entrance = Boolean(shot.entrance)
    const outside = entrance && (reduced || fraction < .902)
    if (!entrance && scene.background !== hallBackground) placeRoomLights()
    location.exterior.root.visible = outside
    scene.background = outside ? location.exterior.sky : hallBackground
    const open = entrance && !reduced ? T.MathUtils.smoothstep(fraction, .33, .51) : 0
    if (royalGate.openness !== open) setGateOpenness(royalGate, open)
    const daylight = entrance ? 1 - T.MathUtils.smoothstep(fraction, .72, .92) : 0
    scene.fog.density = .021 - daylight * .010
    scene.fog.color.copy(hallFog).lerp(morningFog, daylight)
    if (entrance) {
      key.position.set(-4.5 - daylight * 6.4, 8 + daylight * 8.4, 4.1 + daylight * 12)
      key.target.position.set(0, daylight * 1.8, -1 + daylight * 2.3)
      if (outside && !reduced) {
        location.exterior.flags.forEach((flag, index) => {
          const vertices = flag.geometry.attributes.position
          for (let i = 0; i < vertices.count; i++) {
            const length = (vertices.getX(i) + .795) / 1.59
            vertices.setZ(i, length * .23 * Math.sin(length * 6.4 - time * 3.1 + index * .8))
          }
          vertices.needsUpdate = true
        })
      }
    }
    const extinguishing = index === 1 && !reduced
    const remaining = index === 0 ? 1 : extinguishing ? 1 - T.MathUtils.smoothstep(fraction, .19, .91) : 0
    for (const { mesh, material, extinguishAt } of filmLamps) {
      const brightness = extinguishing ? 1 - T.MathUtils.smoothstep(fraction, extinguishAt, extinguishAt + .23) : remaining
      material.color.lerpColors(lanternCold.color, lanternWarm.color, brightness)
      mesh.material = material
    }
    fill.intensity = 1.46 + remaining * .54 + daylight * .28
    accent.intensity = 22 + remaining * 38
    warmLight.position.set(-2.55, 1.20, 3.28)
    warmLight.intensity = 10 * remaining
    const clockAngle = index === 0 ? .45 - .48 * (1 - fraction) : .45
    hallClock.hands[0].rotation.z = -clockAngle
    hallClock.hands[1].rotation.z = -1.16
    letterGlow.visible = noticed
    letterGlow.material.opacity = lookDown
    letterGlow.scale.setScalar(reduced ? .48 : .48 + Math.sin(time * 3) * .08)
  }

  function updateEpilogue({ index, fraction, reduced }, elapsed) {
    const restore = index === 0 ? 0 : reduced || index === 2 ? 1 : T.MathUtils.smoothstep(fraction, .13, .79)
    const open = index === 0 ? 0 : reduced || index === 2 ? 1 : T.MathUtils.smoothstep(fraction, .43, .88)
    if (royalGate.openness !== open) setGateOpenness(royalGate, open)

    for (const { mesh, material, extinguishAt } of filmLamps) {
      const brightness = index === 1 && !reduced
        ? T.MathUtils.smoothstep(fraction, extinguishAt - .08, extinguishAt + .18)
        : restore
      material.color.lerpColors(lanternCold.color, lanternWarm.color, brightness)
      mesh.material = material
    }
    fill.intensity = 1.52 + restore * 1.03
    accent.intensity = 27 + restore * 69
    warmLight.distance = 8.5
    if (index === 0) warmLight.position.set(hallPedestal.x, 2.56, hallPedestal.z + 1.24)
    else warmLight.position.set(0, 2.65, 11.65)

    const crest = location.specials.crest
    const reveal = index === 0 && !reduced ? T.MathUtils.smoothstep(fraction, 0, .65) : 1
    crest.visible = true
    crest.position.y = 1.50 + reveal * .35 + (reduced ? 0 : Math.sin(time * 2.2) * .055 * reveal)
    crest.rotation.y = reduced ? 0 : Math.sin(time * 1.15) * .19
    crest.scale.setScalar(.76 + reveal * .24)
    crestHalo.visible = true
    crestHalo.scale.setScalar(1.15 + reveal * 1.55)
    crestHalo.material.opacity = .16 + reveal * .32
    warmLight.intensity = index === 0 ? 5 + reveal * 16 : open * 76

    const clockRunning = index === 2 || index === 1 && elapsed >= 1.18
    if (clockRunning && epilogueClockStart === null) epilogueClockStart = time
    const ticking = reduced ? (index > 0 ? 1.2 : 0) : epilogueClockStart === null ? 0 : time - epilogueClockStart
    hallClock.hands[0].rotation.z = -.45 - ticking * .83
    hallClock.hands[1].rotation.z = -1.16 - ticking * .09

    air.visible = !reduced
    if (reduced) return
    for (const [i, [x, y, z, phase]] of motes.entries()) {
      const angle = phase + time * .88
      if (index === 0) {
        const radius = (.36 + Math.abs(x) * .24) * (.35 + reveal * .65)
        dustPositions[i * 3] = hallPedestal.x + Math.sin(angle) * radius
        dustPositions[i * 3 + 1] = .9 + y * .53 + Math.cos(angle) * .26
        dustPositions[i * 3 + 2] = hallPedestal.z + Math.cos(angle) * radius
      } else {
        dustPositions[i * 3] = x * (.35 + .65 * restore) + Math.sin(angle) * .38
        dustPositions[i * 3 + 1] = y + Math.sin(angle * 1.2) * .20
        dustPositions[i * 3 + 2] = z + Math.cos(angle) * .46
      }
    }
    dustGeometry.attributes.position.needsUpdate = true
    air.material.opacity = index === 0 ? .15 + reveal * .50 : .20 + restore * .56
    air.material.size = .22
  }

  function animate(ms) {
    requestAnimationFrame(animate)
    const dt = Math.min(.15, (ms - last) / 1000 || .016)
    last = ms
    if (!callbacks.visible()) return
    time += dt
    const film = callbacks.film(dt)
    if (film) { renderFilm(film, dt); return }
    if (!callbacks.visible()) return
    const state = callbacks.state()
    let speed = 0, running = false
    if (callbacks.active()) {
      const { x, y, run } = callbacks.move()
      const heading = camera.yaw
      const vx = Math.cos(heading) * x + Math.sin(heading) * y
      const vz = -Math.sin(heading) * x + Math.cos(heading) * y
      const factor = run ? 6.2 : 3.85
      const oldX = player.x, oldZ = player.z
      const samples = Math.ceil(dt / .033)
      const stride = factor * dt / samples
      for (let sample = 0; sample < samples; sample++) {
        const nextX = player.x + vx * stride, nextZ = player.z + vz * stride
        if (!blocked(nextX, player.z)) player.x = nextX
        if (!blocked(player.x, nextZ)) player.z = nextZ
      }
      speed = Math.hypot(player.x - oldX, player.z - oldZ) / Math.max(.001, dt)
      if (Math.hypot(vx, vz) > .07) {
        const angle = -Math.atan2(vx, -vz)
        const delta = Math.atan2(Math.sin(angle - hero.root.rotation.y), Math.cos(angle - hero.root.rotation.y))
        hero.root.rotation.y += delta * Math.min(1, dt * 13)
      }
      const room = roomAt(player.z)
      if (room !== currentRoom) switchRoom(room)
      if (speed > .15) {
        stepClock += dt
        if (stepClock > (run ? .26 : .37)) { callbacks.sound('step'); stepClock = 0 }
      }
      running = run
    }
    elevation = T.MathUtils.lerp(elevation, floorHeight(currentRoom, player.x, player.z), 1 - Math.exp(-20 * dt))
    hero.update(time, dt, speed, running, elevation)
    placeRoomLights()

    for (const gate of location.gates) {
      const targetOpenness = Number(gate.open)
      const openness = Math.abs(gate.openness - targetOpenness) < .002
        ? targetOpenness : T.MathUtils.lerp(gate.openness, targetOpenness, Math.min(1, dt * 3.8))
      if (openness !== gate.openness) setGateOpenness(gate, openness)
    }
    for (const entry of location.clocks) {
      const ticking = entry.tower ? state.rounds[3].complete : state.clock
      entry.hands[0].rotation.z = ticking ? -time * .72 : -.45
      entry.hands[1].rotation.z = ticking ? -time * .07 - 1.16 : -1.16
    }
    if (state.rounds[3].complete) {
      location.gears.forEach((gear, index) => { gear.rotation.z = time * (index % 2 ? -.61 : .52) })
      if (currentRoom === 4 && callbacks.active()) {
        tickClock += dt
        if (tickClock > 1) { callbacks.sound('tick'); tickClock = 0 }
      }
    }
    location.specials.chest.rotation.x = T.MathUtils.lerp(location.specials.chest.rotation.x, state.rounds[2].complete ? -1.23 : 0, dt * 4)
    location.specials.key.rotation.y = time * 1.2
    location.specials.key.position.y = 1.92 + Math.sin(time * 3) * .13
    crestHalo.visible = state.crest && currentRoom === 0
    if (crestHalo.visible) {
      const size = 2.5 + Math.sin(time * 2.6) * .34
      crestHalo.scale.set(size, size, 1)
      location.specials.crest.rotation.y = Math.sin(time * .94) * .26
      location.specials.crest.position.y = 1.80 + Math.sin(time * 2.8) * .099
    }
    fill.intensity = T.MathUtils.lerp(fill.intensity, state.lit ? 2.55 : 1.60 + state.warm * .053, dt * 1.7)
    accent.intensity = T.MathUtils.lerp(accent.intensity, state.lit ? 101 : 28, dt * 2.3)
    const active = callbacks.active()
    const targetsHere = active ? targets() : []
    const near = active ? nearest(targetsHere) : null
    const guidance = callbacks.hints() && active ? guide(near, targetsHere) : null
    const targetMarker = near?.type === 'card' ? near.id : -1
    for (const marker of location.clues) if (marker.room === currentRoom && marker.object.visible) {
      marker.display.rotation.y = Math.atan2(player.x - marker.x, player.z - marker.z)
      marker.display.position.y = .93 + Math.sin(time * 2.3 + marker.id) * .11
      marker.spark.scale.setScalar((targetMarker === marker.id ? .094 : .055) + Math.sin(time * 4 + marker.id) * .02)
      marker.spark.position.y = marker.display.position.y + .39
    }
    const burst = state.lit
    for (const [i, entry] of motes.entries()) {
      const [x, y, z, phase] = entry
      dustPositions[i * 3] = x + Math.sin(phase + time * .49) * (burst ? .95 : .24)
      dustPositions[i * 3 + 1] = y + Math.sin(phase + time * (burst ? 2.2 : .54)) * (burst ? .48 : .16)
      dustPositions[i * 3 + 2] = roomCenter(currentRoom) + z + Math.cos(time * .39 + phase) * (burst ? 1.6 : .18)
    }
    dustGeometry.attributes.position.needsUpdate = true
    air.material.opacity = burst ? .91 : .42
    air.material.size = burst ? .24 : .14
    showTrail(guidance, dt)
    camera.follow(player, elevation, dt)
    if (guidance) {
      const { goal } = guidance
      // Keep the screen marker attached to the actual objective. The glowing
      // trail already shows the route, so a moving point along it made the
      // marker drift over Archi while walking.
      const aim = goal.marker ?? goal
      screenPoint.set(aim.x, 1.38, aim.z).project(camera.camera)
      const vx = aim.x - player.x, vz = aim.z - player.z
      const azimuth = Math.atan2(vx, -vz) + camera.heading
      callbacks.beacon(Math.atan2(Math.sin(azimuth), Math.cos(azimuth)), screenPoint, dt)
    } else callbacks.beacon(null)
    callbacks.prompt(near)
    hero.root.visible = camera.distance >= 1.05
    renderer.render(scene, camera.camera)
  }

  return api
}
