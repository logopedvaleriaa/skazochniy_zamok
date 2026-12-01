import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { artUrl } from './speech.js'
import { roomCenter, roomLength } from './story.js'
import { entranceX, roomLayout, runnerWidth, towerSteps } from './routes.js'
import { group, mesh, box, column, sphere, tube, poly, material, stone, trim, gold, darkGold, wood, oak, iron, paper } from './geometry.js'
import { castleExterior } from './exterior.js'

export const width = 8.7
export const palettes = [
  ['#9e3b40', '#bb9c82', '#ffe2ad', '#465a68'],
  ['#466754', '#a38a72', '#ffd6a4', '#57838a'],
  ['#8e314a', '#c19781', '#ffd1a6', '#5f627d'],
  ['#576984', '#9895a1', '#d3deee', '#5f7187'],
  ['#465476', '#a19488', '#e6c3a4', '#4c758e'],
  ['#36696a', '#9e9b89', '#ffe1a1', '#65769a'],
]
const loader = new T.TextureLoader()
const basicWhite = '#fff6dc'
const flame = new T.MeshBasicMaterial({ color: '#ffe096' })
const coldFlame = new T.MeshBasicMaterial({ color: '#453d48' })
const jewel = new T.MeshBasicMaterial({ color: '#abf4ea' })
const glow = new T.MeshBasicMaterial({ color: '#ffe49b' })

function canvasTexture(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d'), w, h)
  const result = new T.CanvasTexture(canvas)
  result.colorSpace = T.SRGBColorSpace
  result.anisotropy = 4
  return result
}

function masonry(index, floor) {
  const seed = (x, y) => ((Math.sin(x * 437.6 + y * 78.54 + index) * 41054.5) % 1 + 1) % 1
  const tint = new T.Color(palettes[index][floor ? 3 : 1])
  const texture = canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = floor ? '#3b343c' : '#807065'
    ctx.fillRect(0, 0, w, h)
    const dx = floor ? 128 : 170.667, dy = floor ? 128 : 64
    for (let row = 0; row < Math.round(h / dy); row++) {
      for (let col = -1; col < Math.round(w / dx); col++) {
        const sample = (col + Math.round(w / dx)) % Math.round(w / dx)
        const x = col * dx + (row % 2) * (floor ? 0 : dx / 2), y = row * dy
        ctx.fillStyle = tint.clone().multiplyScalar(.78 + seed(sample, row) * .46).getStyle()
        ctx.beginPath()
        ctx.roundRect(x + 2, y + 2, dx - 4, dy - 4, 5)
        ctx.fill()
        ctx.fillStyle = '#ffffff15'
        ctx.fillRect(x + 7, y + 5, dx - 14, 3)
      }
    }
    for (let i = 0; i < 4500; i++) {
      ctx.fillStyle = i % 2 ? '#160c0b15' : '#fff8df16'
      ctx.fillRect(seed(i, 2) * w, seed(i, 9) * h, 1 + seed(i, 17) * 3, 1 + seed(i, 16) * 2)
    }
  })
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  return texture
}
function carpet(color) {
  const tex = canvasTexture(256, 512, (ctx, w, h) => {
    ctx.fillStyle = color
    ctx.fillRect(0, 0, w, h)
    for (const [inset, line, hue] of [[6, 3, '#e2bb72'], [15, 10, '#6a3148'], [24, 3, '#f3cc8b'], [32, 1, '#f3cc8b']]) {
      ctx.strokeStyle = hue
      ctx.lineWidth = line
      ctx.strokeRect(inset, inset, w - 2 * inset, h - 2 * inset)
    }
    for (let y = 77; y < 470; y += 119) {
      ctx.strokeStyle = '#f5cca27e'
      ctx.lineWidth = 3
      ctx.beginPath()
      for (let i = 0; i <= 8; i++) {
        const a = Math.PI / 4 * i
        const r = i % 2 ? 21 : 47
        ctx.lineTo(128 + Math.cos(a) * r, y + Math.sin(a) * r)
      }
      ctx.stroke()
      for (const x of [57, 199, 128]) {
        ctx.beginPath(); ctx.arc(x, y, x === 128 ? 6 : 3, 0, Math.PI * 2); ctx.fillStyle = '#f5cc88'; ctx.fill()
      }
    }
  })
  return material('#fff', { map: tex })
}

function layRunner(parent, points, color, room) {
  const curve = new T.CatmullRomCurve3(points.map(([x, z]) => new T.Vector3(x, .015, z)))
  const segments = 64
  const vertices = [], uvs = [], indices = []
  for (let i = 0; i <= segments; i++) {
    const t = i / segments
    const point = curve.getPointAt(t), direction = curve.getTangentAt(t)
    const halfWidth = runnerWidth(room, point.z) / 2
    for (const side of [-1, 1]) {
      vertices.push(point.x + side * direction.z * halfWidth, point.y, point.z - side * direction.x * halfWidth)
      uvs.push((side + 1) / 2, 1 - t)
    }
    if (i < segments) indices.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  mesh(parent, geometry, carpet(color), 0, 0, 0)
}

function ring(parent, mat, x, y, z, radius, thickness) {
  return mesh(parent, new T.TorusGeometry(radius, thickness, 7, 32), mat, x, y, z)
}
function arch(parent, rim, half, base, rise, depth, cameraBarrier) {
  for (const side of [-1, 1]) {
    const post = box(parent, rim, side * half, base / 2, 0, depth * 1.7, base, depth)
    const foot = box(parent, trim, side * half, .2, 0, depth * 2.4, .4, depth * 1.5)
    const capital = box(parent, trim, side * half, base - .15, 0, depth * 2.1, .25, depth * 1.46)
    if (cameraBarrier) [post, foot, capital].forEach(piece => cameraBarrier(piece))
  }
  const count = 13
  const sector = Math.PI / count
  const seam = .006
  for (let i = 0; i < count; i++) {
    const start = sector * i + seam, end = sector * (i + 1) - seam
    const band = depth * (i === 6 ? .89 : .73) / half
    const outer = 1 + band, inner = 1 - band
    const shape = new T.Shape()
    shape.absellipse(0, base, half * outer, rise * outer, start, end, false)
    shape.absellipse(0, base, half * inner, rise * inner, end, start, true)
    shape.closePath()
    const geometry = new T.ExtrudeGeometry(shape, { depth, curveSegments: 3, bevelEnabled: false })
    const piece = mesh(parent, geometry, i % 2 ? rim : trim, 0, 0, -depth / 2)
    cameraBarrier?.(piece)
  }
}

function window(parent, x, z, turn, hue) {
  const frame = group(parent, x, 1.58, z)
  frame.rotation.y = turn
  const color = ['#edb98c', '#91c9d7', '#8bbab9', '#d097ba', hue]
  const glass = color.map(value => new T.MeshBasicMaterial({ color: value }))
  arch(frame, stone, .99, 2.42, .97, .18)
  const half = .91, h = 2.40, step = .455
  function pane(mat, points) {
    const shape = new T.Shape(points.map(([px, py]) => new T.Vector2(px, py)))
    mesh(frame, new T.ShapeGeometry(shape), mat, 0, 0, -.11)
  }
  for (let j = 0; j < 5; j++) for (let i = 0; i < 4; i++) {
    const a = -half + i * step, b = a + step, c = j * .48, d = c + .48
    const cx = (a + b) / 2, cy = (c + d) / 2
    for (const [k, edge] of [[[a,c],[b,c]], [[b,c],[b,d]], [[b,d],[a,d]], [[a,d],[a,c]]].entries()) {
      pane(glass[(i + j * 2 + k * 2) % color.length], [edge[0], edge[1], [cx, cy]])
    }
  }
  for (let i = 0; i < 10; i++) {
    const start = i / 10 * Math.PI, end = (i + 1) / 10 * Math.PI
    pane(glass[i % 5], [[0,h], [Math.cos(start)*half, h+Math.sin(start)*half], [Math.cos(end)*half,h+Math.sin(end)*half]])
  }
  for (let i = 0; i <= 4; i++) box(frame, darkGold, -.91 + step * i, 1.21, .025, .036, 2.41, .033)
  for (let i = 0; i <= 5; i++) box(frame, darkGold, 0, .48 * i, .028, 1.85, .037, .033)
  ring(frame, gold, 0, 2.39, .04, .27, .032)
  box(frame, trim, 0, -.065, .09, 2.25, .18, .43)
}

function banner(parent, mat, x, y, z, yaw) {
  const root = group(parent, x, y, z)
  root.rotation.y = yaw
  poly(root, gold, [[-.63,0],[.63,0],[.63,-1.56],[0,-2.03],[-.63,-1.56]])
  poly(root, mat, [[-.56,-.03],[.56,-.03],[.56,-1.52],[0,-1.93],[-.56,-1.52]]).position.z = .035
  const rail = column(root, darkGold, 0, .033, .085, .07, 1.56)
  rail.rotation.z = Math.PI / 2
  for (const s of [-1, 1]) sphere(root, gold, .79 * s, .033, .085, .092)
  poly(root, gold, [[-.28,-1.28],[-.28,-.74],[-.17,-.74],[-.17,-.91],[-.06,-.91],[-.06,-.68],[.065,-.68],[.065,-.91],[.17,-.91],[.17,-.74],[.28,-.74],[.28,-1.28]]).position.z = .135
}

function lantern(parent, x, y, z, freestanding = false) {
  const root = group(parent, x, y, z)
  if (freestanding) {
    column(root, darkGold, 0, -.55, 0, .08, 1.08)
    column(root, darkGold, 0, -1.04, 0, .24, .11)
  } else {
    tube(root, darkGold, [[0,-.34,-.44], [0,-.27,-.16], [0,-.31,0]], .06, 10)
  }
  column(root, darkGold, 0, -.23, 0, .19, .10)
  column(root, gold, 0, .205, 0, .195, .074)
  mesh(root, new T.ConeGeometry(.19, .23, 8), darkGold, 0, .35, 0)
  sphere(root, gold, 0, .5, 0, .071)
  for (const a of [0, 1, 2, 3]) {
    const s = (a + .5) * Math.PI / 2
    column(root, darkGold, Math.cos(s)*.18, -.025, Math.sin(s)*.18, .026, .43)
  }
  const light = sphere(root, coldFlame, 0, -.04, 0, .121, .187, .121)
  return light
}

function frame(parent, x, y, z, angle, atlas, id, wide = 1.6) {
  const root = group(parent, x, y, z)
  root.rotation.y = angle
  const height = wide * .84
  const texture = loader.load(artUrl(atlas, id))
  texture.colorSpace = T.SRGBColorSpace
  box(root, wood, 0, 0, 0, wide + .28, height + .28, .14)
  box(root, gold, 0, 0, .061, wide + .16, height + .16, .10)
  box(root, darkGold, 0, 0, .117, wide + .045, height + .045, .065)
  const picture = mesh(root, new T.PlaneGeometry(wide, height), material(basicWhite, { map: texture, emissive: '#c58a57', emissiveIntensity: .105 }), 0, 0, .156)
  for (const ix of [-1, 1]) for (const iy of [-1, 1]) sphere(root, gold, ix * (wide / 2 + .059), iy * (height / 2 + .059), .141, .076)
  return picture
}

const bookColors = ['#944358','#40667d','#a46b45','#456b54','#765080','#a67e3d'].map(color => material(color))
function bookcase(parent, x, z, yaw, obstacle, seed) {
  const root = group(parent, x, 0, z)
  root.rotation.y = yaw
  const w = 2.46
  box(root, wood, 0, 1.36, -.25, w, 2.72, .2)
  for (const side of [-1, 1]) {
    box(root, wood, side * 1.21, 1.38, 0, .16, 2.76, .73)
    column(root, oak, side * 1.21, 1.35, .37, .069, 2.42)
    sphere(root, gold, side * 1.21, 2.63, .38, .112)
  }
  for (let row = 0; row < 4; row++) {
    const y = .26 + row * .61
    box(root, oak, 0, y, .035, 2.34, .11, .7)
    for (let i = 0; i < 11; i++) {
      const h = .27 + ((i * 7 + row * 3 + seed) % 13) * .017
      if ((i + row + seed) % 13 === 0) continue
      const x = -1.02 + i * .20
      book(root, x, y + .06 + h / 2, .075, .115 + h * .1, h, (row * 11 + i + seed) % 6)
    }
  }
  box(root, wood, 0, 2.75, 0, w + .18, .15, .79)
  box(root, oak, 0, 2.86, .02, w + .31, .093, .85)
  obstacle(root, w + .3, .86, 2.9)
}
function book(root, x, y, z, w, h, color) {
  box(root, bookColors[color], x, y, z, w, h, .26)
  box(root, paper, x, y, z - .011, w - .024, h - .042, .247)
  box(root, bookColors[color], x, y, z + .131, w, h, .053)
  box(root, gold, x, y + h * .26, z + .16, w * .79, .023, .014)
}
function table(parent, x, z, w, d, obstacle) {
  const root = group(parent, x, 0, z)
  box(root, wood, 0, .73, 0, w - .15, .2, d - .14)
  box(root, oak, 0, .98, 0, w, .16, d)
  const edges = [-(w / 2 - .15), w / 2 - .15]
  for (const x of edges) for (const z of [-(d / 2 - .12), d / 2 - .12]) {
    column(root, wood, x, .47, z, .09, .87)
    sphere(root, oak, x, .29, z, .112, .16, .11)
    column(root, darkGold, x, .12, z, .12, .15)
  }
  root.traverse(object => { if (object.isMesh) object.castShadow = true })
  obstacle(root, w, d, 1.06)
  return root
}
function chest(parent, x, z, angle, obstacle, scale = 1) {
  const root = group(parent, x, 0, z)
  root.rotation.y = angle
  root.scale.setScalar(scale)
  const lid = group(root, 0, .67, -.34)
  const panels = [[-.74,0],[.74,0],[.74,.16],[.62,.34],[-.62,.34],[-.74,.16]]
  const roof = poly(lid, wood, panels, .65)
  roof.position.z = .01
  box(root, wood, 0, .34, 0, 1.49, .65, .72)
  for (let i = 0; i < 6; i++) box(root, i % 2 ? oak : wood, 0, .10 + i * .10, .365, 1.40, .094, .039)
  for (const side of [-1, 1]) {
    box(root, gold, side * .60, .34, .389, .10, .66, .045)
    box(lid, gold, side * .60, .18, .704, .1, .34, .047)
    box(lid, gold, side * .60, .36, .34, .1, .043, .74)
    for (let i = 0; i < 4; i++) sphere(root, darkGold, side * .60, .12 + i * .17, .419, .027)
  }
  box(root, darkGold, 0, .64, .409, .215, .194, .075)
  ring(root, gold, 0, .63, .462, .069, .015)
  obstacle(root, 1.55, .82, 1.04)
  return lid
}
function plinth(parent, x, z, mat, obstacle, h = 1.16) {
  const root = group(parent, x, 0, z)
  const geo = new T.CylinderGeometry(.54, .65, .155, 8)
  mesh(root, geo, stone, 0, .12, 0, 1.35, 1.5, 1.20)
  column(root, mat, 0, h / 2, 0, .47, h, .39)
  mesh(root, geo, gold, 0, h - .08, 0, 1.09, 1, .96)
  mesh(root, geo, trim, 0, h + .04, 0, 1.17, 1, .97)
  root.traverse(object => { if (object.isMesh) object.castShadow = true })
  obstacle(root, 1.43, 1.2, h + .13)
  return root
}
function crest(parent, x, y, z) {
  const node = group(parent, x, y, z)
  const shape = [[-.64,.77],[.64,.77],[.6,-.05],[.42,-.38],[0,-.66],[-.42,-.38],[-.6,-.05]]
  poly(node, gold, shape, .12)
  const inset = poly(node, material('#223c54'), shape, .08)
  inset.scale.set(.86, .86, 1)
  inset.position.z = .10
  poly(node, gold, [[-.38,-.22],[-.38,.35],[-.24,.35],[-.24,.15],[-.10,.15],[-.10,.44],[.10,.44],[.10,.15],[.24,.15],[.24,.35],[.38,.35],[.38,-.22],[.12,-.22],[.12,-.03],[-.12,-.03],[-.12,-.22]]).position.z = .218
  return node
}

function gear(parent, x, y, z, radius, teeth) {
  const root = group(parent, x, y, z)
  ring(root, gold, 0, 0, 0, radius, .095)
  ring(root, darkGold, 0, 0, .04, radius * .78, .064)
  sphere(root, gold, 0, 0, .037, .16, .16, .095)
  for (let i = 0; i < teeth; i++) {
    const a = i * Math.PI * 2 / teeth
    const tooth = box(root, gold, Math.cos(a)*radius, Math.sin(a)*radius, 0, .25, .13, .16)
    tooth.rotation.z = a
  }
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * .4
    const spoke = box(root, gold, Math.cos(a)*radius*.43, Math.sin(a)*radius*.43, 0, radius * .80, .092, .084)
    spoke.rotation.z = a
  }
  return root
}

function makeClock(parent, x, y, z, scale = 1) {
  const root = group(parent, x, y, z)
  root.scale.setScalar(scale)
  const circle = new T.CircleGeometry(1, 48)
  mesh(root, circle, material('#253a51'), 0, 0, 0)
  ring(root, gold, 0, 0, .04, .98, .081)
  ring(root, darkGold, 0, 0, .064, .85, .024)
  for (let i = 0; i < 12; i++) {
    const a = Math.PI * i / 6
    box(root, gold, Math.sin(a)*.755, Math.cos(a)*.755, .087, .054, i % 3 ? .089 : .165, .04).rotation.z = -a
  }
  const hands = [group(root, 0, 0, .124), group(root, 0, 0, .169)]
  box(hands[0], trim, 0, .26, 0, .055, .54, .044)
  box(hands[1], gold, 0, .19, 0, .084, .39, .045)
  sphere(root, gold, 0, 0, .235, .10)
  return hands
}

const gateNames = ['Центральный зал', 'Библиотека', 'Галерея', 'Оружейная', 'Часовая башня', 'Сокровищница']

function gateSign(root, name, direction) {
  const sign = group(root, 0, 4.64, direction * .29)
  if (direction < 0) sign.rotation.y = Math.PI
  box(sign, darkGold, 0, 0, 0, 2.55, .46, .10)
  const label = canvasTexture(512, 92, (ctx, w, h) => {
    ctx.fillStyle = '#243248'
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = '#d8b374'
    ctx.lineWidth = 3
    ctx.strokeRect(7, 7, w - 14, h - 14)
    ctx.fillStyle = '#ffdfa5'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold 34px Montserrat, sans-serif'
    ctx.fillText(name, w / 2, h / 2 + 1, w - 34)
  })
  mesh(sign, new T.PlaneGeometry(2.48, .41), new T.MeshBasicMaterial({ map: label }), 0, 0, .056)
}

function door(parent, x, worldZ, obstacle, cameraBarrier, forward, wake) {
  const root = group(parent, x, 0, worldZ)
  if (!forward) root.rotation.y = Math.PI
  arch(root, stone, 1.58, 2.75, 1.42, .54, cameraBarrier)
  if (forward) {
    gateSign(root, gateNames[wake], 1)
    gateSign(root, gateNames[wake - 1], -1)
  }
  const nodes = []
  for (const side of [-1, 1]) {
    const leaf = group(root, side * 1.40, .04, 0)
    const inside = -side
    for (let j = 0; j < 7; j++) {
      const x = inside * (.10 + .20 * j)
      const h = 2.76 + 1.23 * Math.sqrt(1 - ((1.40 - Math.abs(x)) / 1.42) ** 2)
      box(leaf, j % 2 ? wood : oak, x, h / 2, 0, .193, h, .16)
    }
    for (const y of [.53, 2.05]) {
      box(leaf, iron, inside * .69, y, .113, 1.36, .10, .083)
      for (const dx of [.2, .7, 1.19]) sphere(leaf, gold, inside * dx, y, .16, .04)
    }
    ring(leaf, gold, inside * 1.11, 1.29, .161, .119, .028)
    const localBounds = new T.Box3(
      new T.Vector3(Math.min(0, inside * 1.4), 0, -.08),
      new T.Vector3(Math.max(0, inside * 1.4), 4, .08),
    )
    nodes.push({ leaf, localBounds, cameraCollider: cameraBarrier(leaf, localBounds) })
  }
  const collider = obstacle(root, 2.89, .73, 4.28)
  const opening = collider.bounds.getCenter(new T.Vector3())
  collider.opening = { x: opening.x, z: opening.z }
  return { nodes, collider, wake, openness: 0 }
}

function batchRoom(root, animated) {
  root.updateWorldMatrix(true, true)
  const inverse = root.matrixWorld.clone().invert()
  const batches = new Map()
  const transform = new T.Matrix4()
  function add(node) {
    if (animated.has(node)) return
    if (node.isMesh) {
      const key = [node.material.id, !!node.geometry.index, node.castShadow].join(':')
      const batch = batches.get(key) ?? []
      batch.push(node)
      batches.set(key, batch)
    }
    node.children.forEach(add)
  }
  add(root)
  for (const objects of batches.values()) {
    if (objects.length < 3) continue
    const transformed = objects.map(item => item.geometry.clone().applyMatrix4(transform.multiplyMatrices(inverse, item.matrixWorld)))
    const geometry = mergeGeometries(transformed)
    transformed.forEach(item => item.dispose())
    if (!geometry) continue
    const model = new T.Mesh(geometry, objects[0].material)
    model.castShadow = objects[0].castShadow
    model.receiveShadow = true
    root.add(model)
    objects.forEach(item => item.removeFromParent())
  }
}

const foliage = ['#54694c', '#75874f', '#414f37'].map(color => material(color))
function planter(parent, x, z, obstacle) {
  const root = group(parent, x, 0, z)
  mesh(root, new T.CylinderGeometry(.39, .32, .61, 12), material('#a2573e'), 0, .33, 0)
  column(root, darkGold, 0, .62, 0, .40, .096)
  column(root, wood, 0, .67, 0, .34, .028)
  tube(root, wood, [[0,.65,0],[.06,.92,.01],[.01,1.29,0]], .062, 9)
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4, r = .18 + (i % 3) * .065
    const leaf = sphere(root, foliage[i % 3], Math.cos(a) * r, .93 + i * .051, Math.sin(a) * r, .22, .14, .12)
    leaf.rotation.set(i * .27, a, i * .37)
  }
  obstacle(root, .83, .83, 1.61)
}

function garden(parent) {
  const sky = canvasTexture(512, 256, (ctx, w, h) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, h)
    gradient.addColorStop(0, '#86a5c7')
    gradient.addColorStop(.58, '#f3cba3')
    gradient.addColorStop(1, '#fff1c5')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, w, h)
    const light = ctx.createRadialGradient(305, 166, 12, 305, 166, 113)
    light.addColorStop(0, '#fff8d8')
    light.addColorStop(1, '#ffefd000')
    ctx.fillStyle = light
    ctx.fillRect(0, 0, w, h)
    for (const [x, y, scale] of [[70, 119, 1.2], [219, 144, .75], [416, 111, 1.27]]) {
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(scale * 2.65, scale * .62)
      const cloud = ctx.createRadialGradient(0, 0, 3, 0, 0, 28)
      cloud.addColorStop(0, '#fff4daaf')
      cloud.addColorStop(1, '#fff4da00')
      ctx.fillStyle = cloud
      ctx.fillRect(-28, -28, 56, 56)
      ctx.restore()
    }
  })
  mesh(parent, new T.PlaneGeometry(44, 23), new T.MeshBasicMaterial({ map: sky, fog: false, toneMapped: false }), 0, 8.3, 37.2).rotation.y = Math.PI
  const lawn = material('#819467'), hill = material('#acac78'), distant = material('#a1ac92')
  mesh(parent, new T.PlaneGeometry(34, 22), lawn, 0, -.86, 26.4).rotation.x = -Math.PI / 2
  for (const [x, z, w, h] of [[-8, 23.9, 10, 1.13], [9, 25.5, 10.5, 1.4], [-4.5, 30, 11, 1.58], [12.9, 31.7, 12, 1.89]]) {
    sphere(parent, z < 28 ? hill : distant, x, -1.1, z, w, h, 5)
  }
  const crowns = ['#5c7655', '#7e9464', '#99a775'].map(color => material(color))
  for (const [x, z, size] of [[-4.93, 18.6, .90], [5.02, 19.4, .94], [-7.1, 21.1, .94], [7.3, 23.1, 1.13], [-2.35, 27.7, .74], [1.65, 31.0, .79]]) {
    const root = group(parent, x, -.60, z)
    root.scale.setScalar(size)
    tube(root, wood, [[0, 0, 0], [.06, 1.0, -.02], [-.03, 2.1, .05], [.10, 3.25, .04]], .16, 11)
    for (const side of [-1, 1]) tube(root, wood, [[0, 1.8, 0], [side * .52, 2.44, .04], [side * .84, 2.94, .16]], .094, 9)
    for (const [index, [cx, cy, cz, w, h]] of [[0, 3.48, .0, .97, 1.02], [-.7, 3.06, .14, .93, .83], [.77, 3.00, .09, .90, .82], [.12, 3.14, -.52, .91, .84], [.16, 3.94, .24, .61, .58]].entries()) {
      sphere(root, crowns[index % crowns.length], cx, cy, cz, w, h, w * .89)
    }
  }
}

export const hallPedestal = { x: 4.65, z: -4 }

export function createLocations(scene) {
  const world = group(scene)
  const obstacles = [], chunks = [], gates = [], lights = [], clues = [], clocks = [], gears = []
  const cameraObstacles = []
  const specials = {}
  let exterior
  function cameraBarrier(mesh, localBounds) {
    mesh.updateWorldMatrix(true, false)
    const bounds = localBounds ? localBounds.clone().applyMatrix4(mesh.matrixWorld) : new T.Box3().setFromObject(mesh)
    const collider = { bounds }
    cameraObstacles.push(collider)
    return collider
  }
  function obstacle(root, w, d, h) {
    root.updateWorldMatrix(true, false)
    const size = new T.Vector3(w / 2, h, d / 2)
    const bounds = new T.Box3(new T.Vector3(-size.x, -.4, -size.z), size).applyMatrix4(root.matrixWorld)
    const entry = { bounds, off: false }
    obstacles.push(entry)
    return entry
  }
  function collision(parent, x, z, w, d, h) {
    return obstacle(group(parent, x, 0, z), w, d, h)
  }
  for (let idx = 0; idx < 6; idx++) {
    const z = roomCenter(idx)
    const layout = roomLayout(idx)
    const room = group(world, 0, 0, z)
    chunks.push(room)
    const [color, , glass] = palettes[idx]
    const fabric = material(color)
    const tile = masonry(idx, true)
    tile.repeat.set(4, 5)
    const floor = mesh(room, new T.PlaneGeometry(width * 2, roomLength), material('#fff', { map: tile }), 0, -.01, 0)
    floor.rotation.x = -Math.PI / 2
    layRunner(room, layout.runner, color, idx)
    const masonryMap = masonry(idx, false)
    masonryMap.repeat.set(3, 1.23)
    const wall = material('#fff', { map: masonryMap })
    const endMap = masonryMap.clone()
    endMap.repeat.set(1.3, 1.23)
    const endWall = material('#fff', { map: endMap })
    for (const sx of [-1, 1]) {
      const edge = sx * width
      box(room, wall, edge, 3.6, 0, .40, 7.24, roomLength)
      collision(room, edge, 0, .47, 20.3, 7.24)
      box(room, stone, edge - sx * .23, .20, 0, .29, .40, 20)
      box(room, trim, edge - sx * .21, 5.98, 0, .24, .19, 20)
      const yaw = -sx * Math.PI / 2
      for (const zz of [-5.7, 2.9]) window(room, edge - sx * .43, zz, yaw, glass)
      for (const zz of [-9.25, -1.7, 7.7]) {
        column(room, stone, edge - sx * .43, 3.37, zz, .28, 6.75)
        column(room, trim, edge - sx * .43, .33, zz, .42, .56)
        column(room, trim, edge - sx * .43, 5.97, zz, .40, .40)
        const torch = group(room, edge - sx * .63, 0, zz + .60)
        torch.rotation.y = yaw
        lights.push({ mesh: lantern(torch, 0, 2.62, .35), room: idx })
      }
      banner(room, fabric, edge - sx * .55, 5.35, -.9, yaw)
    }

    for (const zz of [-9.94, 9.94]) {
      const opening = zz < 0 ? layout.exit ?? 0 : entranceX(idx)
      const sides = [[-width, opening - 1.56], [opening + 1.56, width]]
      for (const [left, right] of sides) {
        const x = (left + right) / 2
        box(room, endWall, x, 3.6, zz, right - left + .06, 7.2, .39)
        collision(room, x, zz, right - left, .49, 7.23)
        banner(room, fabric, x, 4.61, zz - Math.sign(zz) * .27, zz < 0 ? 0 : Math.PI)
      }
      cameraBarrier(box(room, endWall, opening, 5.8, zz, 3.17, 2.83, .38))
      const cap = new T.Shape()
      cap.moveTo(-1.56, 2.74)
      cap.absellipse(0, 2.74, 1.56, 1.46, Math.PI, 0, true)
      cap.lineTo(1.56, 4.43)
      cap.lineTo(-1.56, 4.43)
      cap.closePath()
      mesh(room, new T.ShapeGeometry(cap), material(palettes[idx][1], { side: T.DoubleSide }), opening, 0, zz)
    }
    box(room, material('#615164'), 0, 7.3, 0, 17.48, .18, roomLength)
    for (const rz of [-7, 0, 7]) {
      const points = Array.from({ length: 13 }, (_, i) => {
        const a = Math.PI - i / 12 * Math.PI
        return [Math.cos(a) * 8.3, 5.60 + Math.sin(a) * 1.50, rz]
      })
      tube(room, trim, points, .18, 22)
    }
    for (const side of [-1, 1]) {
      const chain = group(room, side * 3.71, 0, -1.1)
      column(chain, darkGold, 0, 6.01, 0, .039, 2.27)
      const wheel = ring(chain, darkGold, 0, 4.82, 0, 1.05, .074)
      wheel.rotation.x = Math.PI / 2
      for (let a = 0; a < 6; a++) {
        const ang = a * Math.PI / 3
        const x = Math.cos(ang)*.94, zz = Math.sin(ang)*.94
        tube(chain, darkGold, [[0,5.02,0],[x*.70,4.83,zz*.7],[x,4.82,zz]], .049, 10)
        column(chain, paper, x, 4.96, zz, .055, .22)
        lights.push({ mesh: sphere(chain, coldFlame, x, 5.12, zz, .044, .096, .044), room: idx })
      }
    }
    if (idx === 0 || idx === 2) {
      for (const side of [-1, 1]) {
        planter(room, side * 7.15, -8.3, obstacle)
        planter(room, side * 7.65, 8.6, obstacle)
      }
    }
    if (idx === 0) {
      const podium = plinth(room, hallPedestal.x, hallPedestal.z, fabric, obstacle, 1.13)
      specials.crest = crest(podium, 0, 1.79, 0)
      const glowingGold = gold.clone()
      glowingGold.emissive.set('#ffad47')
      glowingGold.emissiveIntensity = 1.18
      specials.crest.traverse(item => { if (item.material === gold) item.material = glowingGold })
      specials.crest.visible = false
      const hallClock = group(room, 0, 0, 9.62)
      hallClock.rotation.y = Math.PI
      clocks.push({ hands: makeClock(hallClock, 0, 5.25, 0, .70), tower: false })
      const desk = table(room, -4.2, .5, 1.9, 1.19, obstacle)
      box(desk, paper, 0, 1.075, 0, .65, .04, .49).rotation.y = .28
      box(desk, fabric, .055, 1.111, -.044, .11, .039, .13)
      for (let i = 0; i < 10; i++) {
        const x = (i % 2 ? 1 : -1) * 2.55
        lights.push({ mesh: lantern(room, x, 1.11, 5.1 - Math.floor(i / 2) * 1.82, true), room: idx, warm: i })
      }
      gates.push(door(room, 0, 9.91, obstacle, cameraBarrier, false, 'final'))
      exterior = castleExterior(world, masonryMap, canvasTexture)
      const facade = exterior.root
      const shield = crest(facade, 0, 5.53, 10.18)
      shield.scale.setScalar(.82)
      for (const side of [-1, 1]) {
        window(facade, side * 3.85, 10.42, 0, '#f2b982')
        banner(facade, fabric, side * 5.82, 5.80, 10.30, 0)
        box(facade, stone, side * 2.44, 1.44, 10.29, .39, 2.88, .34)
        box(facade, trim, side * 2.44, .19, 10.32, .57, .38, .45)
      }
      const terrace = group(room, 0, 0, 10.02)
      box(terrace, endWall, 0, -.28, 3.5, 9.2, .53, 7.1)
      for (const side of [-1, 1]) {
        box(terrace, stone, side * 4.37, .31, 3.65, .43, .64, 7.14)
        for (const zz of [1.5, 4.3, 6.9]) {
          column(terrace, trim, side * 4.36, .49, zz, .33, .96)
          sphere(terrace, stone, side * 4.36, 1.01, zz, .265)
        }
        planter(terrace, side * 2.96, 3.01, obstacle)
        box(terrace, trim, side * 3.42, .40, 6.89, 2.27, .77, .34)
        collision(terrace, side * 3.42, 6.89, 2.27, .43, 1.26)
        box(terrace, stone, side * 2.13, .23, 10.70, .35, .48, 7.30)
        box(terrace, trim, side * 2.11, .46, 10.70, .47, .13, 7.30)
        for (const railZ of [7.3, 9.31, 11.41, 13.55]) {
          column(terrace, trim, side * 2.11, .46, railZ, .28, .92)
          sphere(terrace, stone, side * 2.11, 1.0, railZ, .22)
        }
      }
      box(terrace, endWall, 0, -.28, 10.70, 4.5, .53, 7.30)
      for (let i = 0; i < 11; i++) box(terrace, trim, 0, -.012, 7.35 + i * .63, 3.78, .031, .052)
      garden(room)
      for (let s of [-1, 1]) table(room, s * 5.62, -6.78, 1.4, 1.25, obstacle)
      frame(room, 5.7, 3.28, -9.66, 0, 'library', 11, 2.05)
    } else {
      const art = frame(room, layout.picture, 2.7, -9.66, 0, 'puzzles', idx - 1, 2.4)
      art.visible = false
      specials[`picture${idx}`] = art
      if (idx === 1) {
        for (const side of [-1, 1]) for (const zz of [-7.3, -.5, 5.8]) bookcase(room, side * 7.84, zz, -side * Math.PI / 2, obstacle, idx + Math.round(zz))
        for (const [x, zz] of [[-3.4, 4.3], [3.55, -.88], [-6.55, -4.3]]) {
          const desk = table(room, x, zz, 2.0, 1.12, obstacle)
          book(desk, -.30, 1.15, .01, .36, .18, 3)
          box(desk, paper, .38, 1.075, -.03, .57, .034, .46).rotation.y = .28
          column(desk, darkGold, .72, 1.15, .26, .068, .19)
          sphere(desk, flame, .72, 1.28, .26, .043, .085, .042)
        }
      } else if (idx === 2) {
        for (const s of [-1, 1]) for (const [i, zz] of [7, -.7, -7.6].entries()) {
          frame(room, s * 8.38, 2.60, zz, -s * Math.PI / 2, 'gallery', [3, 4, 9, 1, 8, 11][i + (s === 1 ? 3 : 0)], 1.8)
        }
        chest(room, -6.71, -1.26, Math.PI / 2, obstacle, .89)
        chest(room, 6.75, 5.3, -Math.PI / 2, obstacle, .91)
        for (const s of [-1, 1]) {
          const stand = plinth(room, s * 3.8, s * 2.1 - 1.15, fabric, obstacle)
          sphere(stand, gold, 0, 1.5, 0, .25, .38, .25)
          ring(stand, gold, 0, 1.60, .11, .23, .034).rotation.y = Math.PI / 3
        }
      } else if (idx === 3) {
        specials.chest = chest(room, 3.32, -6.94, 0, obstacle, 1.58)
        specials.key = group(room, 3.32, 1.98, -6.92)
        ring(specials.key, gold, -.40, .08, 0, .25, .075)
        box(specials.key, gold, .18, .08, 0, .82, .116, .118)
        box(specials.key, gold, .52, -.052, 0, .12, .27, .12)
        box(specials.key, gold, .33, -.016, 0, .108, .17, .12)
        specials.key.visible = false
        for (const side of [-1, 1]) for (const zz of [-4.7, 4.92]) {
          const rack = table(room, side * 6.91, zz, .85, 2.15, obstacle)
          for (let i = 0; i < 3; i++) {
            const shield = crest(rack, 0, 1.49, -.65 + i * .65)
            shield.rotation.y = -side * Math.PI / 2
            shield.scale.setScalar(.39)
          }
        }
        chest(room, -6.2, -7.4, .37, obstacle, .86)
      } else if (idx === 4) {
        clocks.push({ hands: makeClock(room, 0, 5.16, -9.63, .88), tower: true })
        for (const [i, [x, y, r]] of [[.3, 3.34, .88], [1.58, 4.32, .66], [2.1, 3.6, .59], [1.67, 2.75, .59]].entries()) {
          gears.push(gear(room, x, y, -9.64, r, i % 2 ? 12 : 16))
        }
        const { x, width: stairWidth, start, tread, heights } = towerSteps
        heights.forEach((height, i) => {
          cameraBarrier(box(room, i % 2 ? oak : wood, x, height / 2, start - (i + .5) * tread, stairWidth, height, tread))
        })
        const railX = x - stairWidth / 2
        const rail = [[railX, .76, start], [railX, 1.12, start - 3.5 * tread],
          [railX, 1.12, start - 4.5 * tread], [railX, .76, start - heights.length * tread]]
        cameraBarrier(tube(room, gold, rail, .04, 16))
        for (const [, height, z] of rail) column(room, darkGold, railX, height - .33, z, .032, .66)
        for (const [x, zz] of [[4, 4.0], [-4.9, -4.6], [6.35, -3.2]]) {
          const bench = table(room, x, zz, 1.9, 1.15, obstacle)
          gear(bench, .23, 1.32, 0, .27, 8)
        }
      } else {
        const pedestal = plinth(room, layout.stand.x, layout.stand.z, fabric, obstacle, 1.30)
        const relic = crest(pedestal, 0, 1.68, 0)
        relic.scale.setScalar(.73)
        for (const s of [-1, 1]) for (const zz of [-6.55, -.1, 5.7]) {
          chest(room, s * (6.35 + (zz < -5 ? -.45 : .22)), zz, -s * .72, obstacle, zz < -5 ? 1.22 : 1.01)
          for (let i = 0; i < 6; i++) column(room, gold, s * 6.06 + Math.sin(i*4) * .51, .03 + (i % 3) * .04, zz + 1.03 + Math.cos(i*4)*.36, .116, .045)
        }
        const back = group(room, 0, 0, -9.93)
        arch(back, stone, 1.58, 2.75, 1.42, .48)
        box(back, endWall, 0, 2.09, -.03, 3.20, 4.20, .41)
        collision(room, 0, -9.94, 3.20, .45, 4.2)
      }
      const board = idx === 5 ? null : plinth(room, layout.stand.x, layout.stand.z, fabric, obstacle, .94)
      const openBook = board && group(board, 0, 1.13, 0)
      if (openBook) for (const s of [-1, 1]) {
        box(openBook, gold, s * .29, 0, 0, .59, .12, .68).rotation.z = s * .13
        box(openBook, paper, s * .28, .067, 0, .55, .085, .63).rotation.z = s * .13
        for (let i = 0; i < 5; i++) box(openBook, darkGold, s * .28, .126, -.22 + .09 * i, .32, .006, .009).rotation.z = s * .13
      }
      for (let id = 0; id < layout.cards.length; id++) {
        const [x, zz] = layout.cards[id]
        const object = group(room, x, 0, zz)
        const display = group(object, 0, .84, 0)
        const base = column(object, darkGold, 0, .11, 0, .18, .12)
        base.scale.z = .14
        column(object, gold, 0, .44, 0, .032, .63)
        box(display, gold, 0, 0, 0, .45, .58, .08)
        const token = box(display, paper, 0, 0, .049, .38, .49, .045)
        poly(display, fabric, [[0,.155],[.105,0],[0,-.155],[-.105,0]], .008).position.z = .092
        ring(display, glow, 0, 0, .127, .057, .018)
        const spark = sphere(object, jewel, 0, 1.33, 0, .055, .074, .055)
        clues.push({ object, display, token, spark, id, room: idx, x, z: zz + z })
      }
    }
    if (idx < 5) gates.push(door(world, layout.exit, z - 10, obstacle, cameraBarrier, true, idx + 1))
  }
  const animated = new Set([
    ...lights.map(light => light.mesh), ...clues.map(clue => clue.object),
    ...gates.flatMap(gate => gate.nodes.map(({ leaf }) => leaf)), ...clocks.flatMap(clock => clock.hands),
    ...gears, ...Object.values(specials),
  ])
  chunks.forEach(chunk => batchRoom(chunk, animated))
  batchRoom(exterior.root, new Set(exterior.flags))
  return { chunks, obstacles, cameraObstacles, gates, lights, clues, clocks, gears, specials, exterior }
}
