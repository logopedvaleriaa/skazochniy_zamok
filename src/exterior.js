import * as T from 'three'
import { box, column, darkGold, gold, group, material, mesh, sphere, tube } from './geometry.js'

function lancet(parent, x, y, z, width, height, rim, glass) {
  const shape = new T.Shape()
  shape.moveTo(-.5, 0)
  shape.lineTo(.5, 0)
  shape.lineTo(.5, .57)
  shape.quadraticCurveTo(.48, .82, 0, 1)
  shape.quadraticCurveTo(-.48, .82, -.5, .57)
  shape.closePath()
  const geometry = new T.ShapeGeometry(shape)
  mesh(parent, geometry, rim, x, y, z, width, height, 1)
  mesh(parent, geometry, glass, x, y + .09, z + .024, width * .76, height * .87, 1)
  box(parent, rim, x, y + height * .41, z + .05, .061, height * .68, .06)
  box(parent, rim, x, y - .035, z + .063, width * 1.14, .12, .17)
}

function skyTexture(texture) {
  return texture(768, 384, (ctx, w, h) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, h)
    gradient.addColorStop(0, '#6389b0')
    gradient.addColorStop(.47, '#a9bdcd')
    gradient.addColorStop(.80, '#edcab0')
    gradient.addColorStop(1, '#f9deb2')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, w, h)
    const dawn = ctx.createRadialGradient(462, 237, 4, 462, 237, 180)
    dawn.addColorStop(0, '#fff2cb')
    dawn.addColorStop(1, '#f5d2bc00')
    ctx.fillStyle = dawn
    ctx.fillRect(0, 0, w, h)
    for (const [x, y, size] of [[92, 132, 1.2], [259, 184, .85], [596, 148, 1.15], [740, 198, .88]]) {
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(2.5 * size, .35 * size)
      const cloud = ctx.createRadialGradient(0, 0, 6, 0, 0, 48)
      cloud.addColorStop(0, '#fff3e6ad')
      cloud.addColorStop(1, '#fff3e600')
      ctx.fillStyle = cloud
      ctx.fillRect(-48, -48, 96, 96)
      ctx.restore()
    }
    for (const [color, height, amplitude] of [['#8b9caa', 303, 31], ['#7e938b', 339, 18]]) {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.moveTo(0, h)
      for (let x = 0; x <= w; x += 8) ctx.lineTo(x, height - amplitude * (.72 * Math.sin(x * .018 + height) + .38 * Math.cos(x * .041)))
      ctx.lineTo(w, h)
      ctx.closePath()
      ctx.fill()
    }
  })
}

export function castleExterior(parent, masonry, texture) {
  const root = group(parent)
  const flags = []
  const ashlar = material('#fff3e1', { map: masonry })
  const limestone = material('#d9b78b'), edge = material('#8091a5')
  const roof = material('#35536b', { roughness: .77 }), roofBand = material('#4e697f')
  const glass = material('#daa373', { emissive: '#b8753e', emissiveIntensity: .48 })
  const velvet = material('#903445', { side: T.DoubleSide })
  const meadow = material('#758763')
  mesh(root, new T.PlaneGeometry(74, 78), meadow, 0, -1.02, 11).rotation.x = -Math.PI / 2
  for (const [x, z, w, h, color] of [[-23, 4, 13, 2.7, '#788a76'], [26.5, -3, 16, 3.8, '#768771'], [-23, 17, 11, 2.2, '#849563']]) {
    sphere(root, material(color), x, -1.72, z, w, h, 11)
  }

  box(root, ashlar, 0, 9.27, 3.15, 14.7, 3.72, 13.3)
  box(root, ashlar, 0, 11.78, -.65, 8.2, 6.2, 8.3)
  box(root, limestone, 0, 7.56, 9.98, 15.15, .22, .56)
  box(root, limestone, 0, 10.81, 9.92, 15.16, .34, .64)
  const gable = new T.Shape()
  gable.moveTo(-7.65, 11.02)
  gable.lineTo(0, 15.15)
  gable.lineTo(7.65, 11.02)
  gable.closePath()
  mesh(root, new T.ExtrudeGeometry(gable, { depth: 11.26, bevelEnabled: false }), roof, 0, 0, -1.27)
  const frontGable = tube(root, roofBand, [[-7.6, 11.04, 10.0], [-3.8, 13.08, 10.03], [0, 15.16, 10.03], [3.8, 13.08, 10.03], [7.6, 11.04, 10.0]], .105, 14)
  frontGable.receiveShadow = false
  lancet(root, 0, 11.46, 10.07, 1.83, 2.35, limestone, glass)
  for (const x of [-5.9, -3.65, 3.65, 5.9]) lancet(root, x, 8.12, 9.84, .83, 2.03, limestone, glass)
  for (let i = -5; i <= 5; i++) box(root, limestone, i * 1.27, 7.91, 10.21, .62, .57, .48)

  const towers = [
    [-8.36, 12.06, 1.81, 10.05, 4.46, true], [8.36, 12.06, 1.81, 10.05, 4.46, true],
    [-7.12, 2.34, 1.67, 12.11, 4.43, false], [7.07, 1.15, 1.64, 12.69, 4.68, false],
    [-3.74, -.95, 1.49, 14.96, 4.38, false], [3.68, -2.16, 1.56, 15.67, 4.96, false],
  ]
  for (const [x, z, radius, top, roofHeight, front] of towers) {
    const tower = group(root, x, 0, z)
    const base = front ? -.24 : 7.42
    const height = top - base
    column(tower, ashlar, 0, base + height / 2, 0, radius, height)
    column(tower, limestone, 0, base + .30, 0, radius * 1.09, .54)
    for (const y of [top - 2.38, top - .31, top + .15]) column(tower, limestone, 0, y, 0, radius * 1.075, .18)
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5
      const corbel = box(tower, limestone, Math.sin(a) * radius, top - .55, Math.cos(a) * radius, .37, .68, .32)
      corbel.rotation.y = a
    }
    for (const y of front ? [2.75, 6.26] : [top - 3.73]) {
      const window = group(tower, 0, 0, 0)
      lancet(window, 0, y, radius + .025, .76, 1.49, limestone, glass)
      window.rotation.y = front ? (x > 0 ? -.20 : .20) : .18
    }
    const roofBase = top + .23
    mesh(tower, new T.ConeGeometry(radius * 1.19, roofHeight, 24), roof, 0, roofBase + roofHeight / 2, 0)
    for (const fraction of [0, .20, .39, .58, .77]) {
      const geometry = new T.TorusGeometry(radius * 1.19 * (1 - fraction), fraction ? .034 : .093, 6, 24)
      const course = mesh(tower, geometry, fraction ? roofBand : edge, 0, roofBase + roofHeight * fraction, 0)
      course.rotation.x = Math.PI / 2
    }
    const tip = roofBase + roofHeight
    column(tower, darkGold, 0, tip + .54, 0, .035, 1.17)
    sphere(tower, gold, 0, tip + 1.12, 0, .085)
    const flag = mesh(tower, new T.PlaneGeometry(1.59, .57, 10, 2), velvet, .79, tip + .69, 0)
    flags.push(flag)
  }
  root.visible = false
  return { root, flags, sky: skyTexture(texture) }
}
