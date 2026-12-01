import * as T from 'three'

export function createCamera(renderer, obstacles) {
  const camera = new T.PerspectiveCamera(52, 1, .08, 75)
  const target = new T.Vector3(), direction = new T.Vector3()
  const ray = new T.Ray(), point = new T.Vector3(), padded = new T.Box3()
  const clearance = .14
  const approachClearance = 1.05
  const passages = obstacles.filter(obstacle => obstacle.opening)
  const nearby = []
  let yaw = 0, pitch = .4, viewYaw = yaw, viewPitch = pitch, radius = 5.4, viewGround = 0, heading = 0
  let doorwayBlend = 0

  function orbitDirection(angle) {
    const horizontal = Math.cos(angle)
    direction.set(Math.sin(viewYaw) * horizontal * (1 - .83 * doorwayBlend), Math.sin(angle), Math.cos(viewYaw) * horizontal).normalize()
  }

  function softDistance(angle, limit) {
    orbitDirection(angle)
    let distance = limit
    // Compress the orbit before the ray hits an edge or a thin door leaf.
    for (let sample = .64; sample < limit + .24; sample += .32) {
      point.copy(target).addScaledVector(direction, sample)
      let gap = approachClearance
      for (const bounds of nearby) gap = Math.min(gap, bounds.distanceToPoint(point))
      const pressure = 1 - T.MathUtils.smoothstep(gap, clearance + .11, approachClearance)
      distance = Math.min(distance, T.MathUtils.lerp(limit, sample - .24, pressure))
    }
    return distance
  }

  function constrainDistance(preferred, limit) {
    ray.set(target, direction)
    let near = 0, far = limit
    for (const bounds of nearby) {
      padded.copy(bounds).expandByScalar(clearance)
      if (bounds.containsPoint(target)) {
        // An open leaf may overlap the pivot beside the passage. Put the camera beyond it.
        const exit = ray.intersectBox(padded, point)
        if (exit) near = Math.max(near, exit.distanceTo(target))
        continue
      }
      const close = padded.containsPoint(target)
      const hit = ray.intersectBox(close ? bounds : padded, point)
      if (hit) far = Math.min(far, Math.max(.04, hit.distanceTo(target) - (close ? clearance : 0)))
    }
    return T.MathUtils.clamp(preferred, near, Math.max(near, far))
  }

  return {
    camera,
    get yaw() { return yaw },
    set yaw(value) { yaw = value },
    get heading() { return heading },
    get distance() { return radius },
    look(dx, dy) { yaw -= dx * .006; pitch = T.MathUtils.clamp(pitch + dy * .005, .06, .79) },
    resize() {
      camera.aspect = innerWidth / Math.max(1, innerHeight)
      camera.updateProjectionMatrix()
      renderer.setSize(innerWidth, innerHeight)
    },
    follow(player, ground, dt, snap = false) {
      viewGround = snap ? ground : T.MathUtils.damp(viewGround, ground, 8, dt)
      target.set(player.x, viewGround + 1.20, player.z)
      let passageWeight = 0, jambWeight = 0
      for (const { opening, off } of passages) {
        if (!off) continue
        const side = Math.abs(player.x - opening.x)
        const across = 1 - T.MathUtils.smoothstep(side, 1.18, 1.48)
        const along = 1 - T.MathUtils.smoothstep(Math.abs(player.z - opening.z), .64, 3.9)
        const weight = across * along
        passageWeight = Math.max(passageWeight, weight)
        jambWeight = Math.max(jambWeight, weight * T.MathUtils.smoothstep(side, .44, 1.18) * .85)
        target.x += (opening.x - player.x) * .63 * weight
      }
      const regularDistance = camera.aspect < .8 ? 5.9 : 5.4
      nearby.length = 0
      for (const { bounds, off } of obstacles) {
        if (!off && bounds.distanceToPoint(target) <= regularDistance + approachClearance) nearby.push(bounds)
      }
      const delta = Math.atan2(Math.sin(yaw - viewYaw), Math.cos(yaw - viewYaw))
      viewYaw = snap ? yaw : viewYaw + delta * (1 - Math.exp(-13 * dt))
      // Follow the passage before reaching its frame, even when the orbit points across it.
      doorwayBlend = Math.max(jambWeight, passageWeight * T.MathUtils.smoothstep(Math.abs(Math.sin(viewYaw)), .14, .62))
      const orbitDistance = T.MathUtils.lerp(regularDistance, 2.4, doorwayBlend)
      const orbitPitch = T.MathUtils.lerp(pitch, Math.max(pitch, .82), doorwayBlend)
      const lowDistance = softDistance(orbitPitch, orbitDistance)
      const lift = 1 - T.MathUtils.smoothstep(lowDistance / orbitDistance, .29, .85)
      const preferredPitch = T.MathUtils.lerp(orbitPitch, 1.52, lift)
      viewPitch = snap ? preferredPitch : T.MathUtils.damp(viewPitch, preferredPitch, 11, dt)
      const preferredDistance = Math.max(1.4, softDistance(viewPitch, T.MathUtils.lerp(orbitDistance, Math.min(orbitDistance, 3.65), lift)))
      radius = snap ? preferredDistance : T.MathUtils.damp(radius, preferredDistance, preferredDistance < radius ? 24 : 9, dt)
      radius = constrainDistance(radius, regularDistance)
      camera.position.copy(target).addScaledVector(direction, radius)
      heading = Math.atan2(camera.position.x - player.x, camera.position.z - player.z)
      camera.lookAt(player.x, viewGround + T.MathUtils.lerp(1.05, 1.43, T.MathUtils.smoothstep(radius, 1.5, 4)), player.z)
    },
  }
}
