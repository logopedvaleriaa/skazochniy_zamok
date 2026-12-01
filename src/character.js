import * as T from 'three'
import { group, sphere, material, tube, poly, mesh, gold } from './geometry.js'

const hipHeight = .52
const pawY = -.38, pawZ = -.079
const pawHeight = .105, pawDepth = .178

function walkPaw(leg, side, { distance, steps }, step, bodyHeight) {
  // Each paw stays at its last landing point until its next turn to swing.
  const swing = 2 * Math.floor((step - side) / 2) + side
  const phase = T.MathUtils.clamp(step - swing, 0, 1)
  const stride = distance / (steps - .5)
  const previous = swing < 2 ? 0 : Math.min(distance, (swing - .5) * stride)
  const next = swing < 0 ? 0 : Math.min(distance, (swing + 1.5) * stride)
  const forward = T.MathUtils.lerp(previous, next, T.MathUtils.smoothstep(phase, 0, 1)) - distance * step / steps
  const lift = Math.sin(Math.PI * phase) ** 2 * .105
  const angle = Math.atan2(forward, -pawY)
  const sin = Math.sin(angle), cos = Math.cos(angle)
  leg.rotation.x = angle
  leg.position.z = pawZ - forward - (pawY * sin + pawZ * cos)
  leg.position.y = .01 + lift + Math.hypot(pawHeight * cos, pawDepth * sin) - bodyHeight - (pawY * cos - pawZ * sin)
}

export function createArchi(scene) {
  const root = group(scene)
  const body = group(root)
  const fur = material('#e38939')
  const stripe = material('#a74e25')
  const cream = material('#ffe2ae')
  const black = material('#201723')
  const green = material('#81aa6b')
  const white = material('#fff1ce')
  const pink = material('#da8275')
  const capeMat = material('#79243e', { side: T.DoubleSide })
  sphere(body, fur, 0, .77, 0, .36, .46, .28)
  sphere(body, cream, 0, .79, -.204, .252, .30, .125)
  const legs = [-1, 1].map(side => {
    const leg = group(body, side * .18, hipHeight, 0)
    sphere(leg, fur, 0, -.17, 0, .121, .225, .129)
    sphere(leg, cream, 0, pawY, pawZ, .139, pawHeight, pawDepth)
    return leg
  })
  const arms = [-1, 1].map(side => {
    const arm = group(body, side * .34, .94, -.015)
    sphere(arm, fur, side * .053, -.17, 0, .10, .217, .11)
    sphere(arm, cream, side * .068, -.32, -.025, .096)
    arm.rotation.z = side * .12
    return arm
  })
  const head = group(body, 0, 1.36, -.014)
  sphere(head, fur, 0, 0, 0, .46, .37, .36)
  const eyes = []
  for (const side of [-1, 1]) {
    const ear = group(head, side * .28, .23, -.015)
    ear.rotation.z = -side * .21
    poly(ear, fur, [[-.16, -.08], [.16, -.07], [.095, .235], [.025, .275], [-.065, .19]], .145)
    const inner = poly(ear, pink, [[-.09, -.045], [.1, -.045], [.06, .154], [.025, .19]], .02)
    inner.position.z = -.039
    const eye = group(head, side * .173, .049, -.292)
    sphere(eye, black, 0, 0, 0, .119, .145, .058)
    sphere(eye, green, 0, -.003, -.043, .098, .119, .041)
    sphere(eye, black, 0, 0, -.072, .052, .089, .023)
    sphere(eye, white, -.027, .046, -.089, .022, .025, .012)
    eyes.push(eye)
    sphere(head, cream, side * .108, -.113, -.298, .174, .122, .122)
    for (let i = 0; i < 2; i++) {
      tube(head, cream, [[side * .2, -.11 - i * .027, -.373], [side * .37, -.088 - i * .057, -.376], [side * .54, -.081 - i * .104, -.351]], .008, 9)
      const mark = sphere(head, stripe, side * .384, -.015 - i * .081, -.168, .075, .019, .034)
      mark.rotation.z = side * .31
    }
    const brow = sphere(head, stripe, side * .106, .276, -.228, .037, .073, .027)
    brow.rotation.z = -side * .31
    for (let i = 0; i < 2; i++) {
      const rearMark = sphere(head, stripe, side * (.24 + i * .036), .19 - i * .093, .241 + i * .038, .095, .017, .037)
      rearMark.rotation.z = -side * .38
    }
  }
  sphere(head, pink, 0, -.075, -.42, .069, .044, .039)
  sphere(head, cream, 0, -.22, -.288, .147, .06, .086)
  tube(head, stripe, [[-.089, -.166, -.39], [0, -.174, -.405], [.089, -.166, -.39]], .012, 12)

  const tail = group(body, 0, .44, .20)
  const tailPoints = [[0,0,0], [.095,.10,.26], [.32,.22,.5], [.46,.51,.55], [.40,.78,.52], [.245,.88,.48]]
  const curve = new T.CatmullRomCurve3(tailPoints.map(point => new T.Vector3(...point)))
  const segments = 48, spokes = 12
  const tailGeometry = new T.TubeGeometry(curve, segments, .113, spokes)
  const colors = new Float32Array(tailGeometry.attributes.position.count * 3)
  for (let row = 0; row <= segments; row++) {
    const t = row / segments
    const band = Math.max(0, 1 - Math.min(...[.31, .51, .68].map(mid => Math.abs(t - mid))) * 48)
    const hue = fur.color.clone().lerp(stripe.color, band * .76).lerp(cream.color, T.MathUtils.smoothstep(t, .75, .88))
    for (let i = 0; i <= spokes; i++) hue.toArray(colors, (row * (spokes + 1) + i) * 3)
  }
  tailGeometry.setAttribute('color', new T.BufferAttribute(colors, 3))
  mesh(tail, tailGeometry, material('#ffffff', { vertexColors: true }), 0, 0, 0)
  sphere(tail, cream, ...tailPoints.at(-1), .112)
  const mantle = group(body, 0, 1.03, .12)
  const capeGeometry = new T.PlaneGeometry(1, 1, 20, 18)
  const vertices = capeGeometry.attributes.position
  for (let i = 0; i < vertices.count; i++) {
    const v = .5 - vertices.getY(i), u = vertices.getX(i)
    vertices.setXYZ(i, u * (.62 + v * .46), -v * .74, .16 + v * .32 - u * u * .44 + .051 * Math.cos(u * 19) * v)
  }
  capeGeometry.computeVertexNormals()
  const cape = new T.Mesh(capeGeometry, capeMat)
  cape.castShadow = true
  mantle.add(cape)
  const border = Array.from({ length: 17 }, (_, i) => {
    const u = i / 16 - .5
    return [u * 1.08, -.741, .479 - u * u * .44 + .051 * Math.cos(u * 19)]
  })
  tube(mantle, gold, border, .013, 25)
  tube(body, capeMat, [[-.34,1.05,.14], [-.31,1.055,-.17], [0,1.0,-.304], [.31,1.055,-.17], [.34,1.05,.14]], .077)
  sphere(body, gold, 0, 1.014, -.363, .114, .113, .044)
  sphere(body, stripe, 0, 1.014, -.403, .064, .065, .017)
  root.traverse(object => { if (object.isMesh) object.castShadow = true })

  let mood = 'idle', until = 0, cycle = 0, gait = 0, sprint = 0, tailPhase = 0
  return {
    root,
    react(type, now) { mood = type; until = now + (type === 'joy' ? 2.3 : 1.38) },
    update(time, dt, speed, run, ground, { walk, lookDown = 0, gesture = 0, wave = 0 } = {}) {
      if (time > until) mood = 'idle'
      gait = T.MathUtils.damp(gait, T.MathUtils.smoothstep(speed, .08, 1.2), 15, dt)
      sprint = T.MathUtils.damp(sprint, run ? 1 : 0, 12, dt)
      cycle += dt * T.MathUtils.lerp(9, 13, sprint)
      const swing = gait * T.MathUtils.lerp(.61, .81, sprint)
      const jump = mood === 'joy' ? Math.abs(Math.sin((until - time) * 6)) * .39 : 0
      const step = walk ? walk.steps * walk.progress : 0
      const legBeat = Math.sin(step * Math.PI)
      const walkWeight = walk ? T.MathUtils.smoothstep(step, 0, .5) * (1 - T.MathUtils.smoothstep(step, walk.steps - .5, walk.steps)) : 0
      const bob = walk ? legBeat ** 2 * .028 : T.MathUtils.lerp(Math.sin(time * 3) * .025, Math.abs(Math.sin(cycle)) * .085, gait)
      body.position.y = ground + jump + bob
      for (let i = 0; i < 2; i++) {
        if (walk) {
          walkPaw(legs[i], i, walk, step, body.position.y - ground)
          arms[i].rotation.x = i ? legBeat * walkWeight * .24 : -legBeat * walkWeight * .24 + gesture * 1.25
        } else {
          legs[i].position.y = hipHeight
          legs[i].position.z = 0
          legs[i].rotation.x = Math.sin(cycle + i * Math.PI) * swing
          arms[i].rotation.x = mood === 'reach' ? -1.48 : Math.sin(cycle + (1 - i) * Math.PI) * swing * .7
        }
        arms[i].rotation.z = (i ? 1 : -1) * (mood === 'joy' ? 1.28 : .18)
      }
      arms[1].rotation.x += wave * 1.07
      arms[1].rotation.z += wave * (.95 + Math.sin(time * 8) * .23)
      const blink = time % 4.1
      eyes.forEach(eye => { eye.scale.y = blink > 3.91 ? .13 + .87 * Math.abs(blink - 4.006) / .1 : 1 })
      head.rotation.x = mood === 'surprise' ? -.23 : Math.sin(time * 1.7) * .046 - lookDown * .27 - wave * .10
      const motion = walk ? walkWeight : gait
      head.rotation.z = Math.sin(time * 1.5) * T.MathUtils.lerp(.08, .031, motion)
      tailPhase += dt * T.MathUtils.lerp(2.7, 5, gait)
      tail.rotation.y = walk ? Math.sin(time * 2.7) * .29 + legBeat * walkWeight * .12 : Math.sin(tailPhase) * .36
      mantle.rotation.x = T.MathUtils.lerp(.045, .18, motion) + Math.sin(time * 6) * .057
    },
  }
}
