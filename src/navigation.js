const cellSize = .45

export const distanceXZ = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

export function segmentClear(a, b, blocked) {
  const steps = Math.ceil(distanceXZ(a, b) / .08)
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    if (blocked(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) return false
  }
  return true
}

function roundCorners(start, path, blocked) {
  const result = []
  for (let i = 0; i < path.length - 1; i++) {
    const before = path[i - 1] ?? start, corner = path[i], after = path[i + 1]
    const incoming = distanceXZ(before, corner), outgoing = distanceXZ(corner, after)
    if (incoming < .12 || outgoing < .12) {
      result.push(corner)
      continue
    }
    const trim = Math.min(.70, incoming * .38, outgoing * .38)
    const entry = between(corner, before, trim / incoming)
    const exit = between(corner, after, trim / outgoing)
    const curve = Array.from({ length: 7 }, (_, i) => {
      const t = i / 6
      return between(between(entry, corner, t), between(corner, exit, t), t)
    })
    const previous = result.at(-1) ?? start
    const clear = curve.every((point, index) => segmentClear(curve[index - 1] ?? previous, point, blocked)) &&
      segmentClear(exit, after, blocked)
    result.push(...(clear ? curve : [corner]))
  }
  if (path.length) result.push(path.at(-1))
  return result
}

function between(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }
}

// Search the same walkable floor the player's movement uses, then remove unnecessary turns.
function findWalkablePath(start, goal, bounds, blocked) {
  const reach = goal.radius ? goal.radius * .82 : .36
  const distance = distanceXZ(start, goal)
  if (distance <= reach) return []
  const ratio = (distance - reach * .85) / distance
  const approach = { x: start.x + (goal.x - start.x) * ratio, z: start.z + (goal.z - start.z) * ratio }
  if (segmentClear(start, approach, blocked)) return [approach]

  const { minX, maxX, minZ, maxZ } = bounds
  const columns = Math.floor((maxX - minX) / cellSize) + 1
  const rows = Math.floor((maxZ - minZ) / cellSize) + 1
  const point = index => ({ x: minX + index % columns * cellSize, z: minZ + Math.floor(index / columns) * cellSize })
  const originX = Math.round((start.x - minX) / cellSize)
  const originZ = Math.round((start.z - minZ) / cellSize)
  const previous = new Int16Array(columns * rows).fill(-2)
  const queue = []
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const col = originX + dx, row = originZ + dz
    if (col < 0 || col >= columns || row < 0 || row >= rows) continue
    const index = row * columns + col
    const candidate = point(index)
    if (blocked(candidate.x, candidate.z) || !segmentClear(start, candidate, blocked)) continue
    previous[index] = -1
    queue.push(index)
  }

  let best = -1, closest = distance
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const index = queue[cursor]
    const here = point(index)
    const remaining = distanceXZ(here, goal)
    if (remaining < closest) {
      best = index
      closest = remaining
    }
    if (remaining <= reach) break
    const col = index % columns
    for (const neighbor of [
      col > 0 ? index - 1 : -1, col < columns - 1 ? index + 1 : -1, index - columns, index + columns,
    ]) {
      if (previous[neighbor] !== -2) continue
      const candidate = point(neighbor)
      if (!segmentClear(here, candidate, blocked)) continue
      previous[neighbor] = index
      queue.push(neighbor)
    }
  }
  if (best === -1) return []

  const path = []
  for (let index = best; index >= 0; index = previous[index]) path.push(point(index))
  path.reverse()
  const shortcut = []
  let anchor = start
  for (let i = 0; i < path.length; i++) {
    while (i < path.length - 1 && segmentClear(anchor, path[i + 1], blocked)) i++
    anchor = path[i]
    shortcut.push(anchor)
  }
  return shortcut
}

function routeToDoor(start, door, bounds, blocked) {
  const entry = door.approach
  const towardDoor = Math.sign(door.z - entry.z)
  if ((start.z - entry.z) * towardDoor >= 0 && Math.abs(start.x - entry.x) < 1.1 && segmentClear(start, door, blocked)) return [door]

  const path = findWalkablePath(start, entry, bounds, blocked)
  const end = path.at(-1) ?? start
  if (!segmentClear(end, entry, blocked)) return path
  if (distanceXZ(end, entry) > .01) path.push(entry)
  if (segmentClear(entry, door, blocked)) path.push(door)
  return path
}

export function findPath(start, goal, bounds, blocked) {
  const path = goal.approach ? routeToDoor(start, goal, bounds, blocked) : findWalkablePath(start, goal, bounds, blocked)
  return roundCorners(start, path, blocked)
}

export function closestPointOnPath(start, path, position) {
  let previous = start, length = 0
  let nearest = start, offset = 0, gap = distanceXZ(start, position)
  for (const point of path) {
    const dx = point.x - previous.x, dz = point.z - previous.z
    const lengthSquared = dx * dx + dz * dz
    if (!lengthSquared) continue
    const span = Math.sqrt(lengthSquared)
    const t = Math.max(0, Math.min(1, ((position.x - previous.x) * dx + (position.z - previous.z) * dz) / lengthSquared))
    const closest = between(previous, point, t)
    const distance = distanceXZ(position, closest)
    if (distance < gap) {
      nearest = closest
      offset = length + t * span
      gap = distance
    }
    previous = point
    length += span
  }
  return { point: nearest, offset, gap }
}

export function pointAlongPath(start, path, distance) {
  let previous = start
  for (const point of path) {
    const step = distanceXZ(previous, point)
    if (step > distance) {
      const t = distance / step
      return { x: previous.x + (point.x - previous.x) * t, z: previous.z + (point.z - previous.z) * t }
    }
    distance -= step
    previous = point
  }
  return previous
}
