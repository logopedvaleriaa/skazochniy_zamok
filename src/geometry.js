import * as T from 'three'

const cube = new T.BoxGeometry()
const ball = new T.SphereGeometry(1, 20, 14)
const cylinder = new T.CylinderGeometry(1, 1, 1, 20)
export const stone = material('#bb9c81')
export const trim = material('#ddc49d')
export const gold = material('#dca650', { metalness: .46, roughness: .32 })
export const darkGold = material('#795031', { metalness: .3 })
export const wood = material('#683b2d')
export const oak = material('#9d6446')
export const iron = material('#364054', { metalness: .54 })
export const paper = material('#f2d5a6')

export function material(color, options = {}) {
  return new T.MeshStandardMaterial({ color, roughness: .76, ...options })
}
export function group(parent, x = 0, y = 0, z = 0) {
  const node = new T.Group()
  node.position.set(x, y, z)
  parent.add(node)
  return node
}
export function mesh(parent, geometry, mat, x, y, z, sx = 1, sy = 1, sz = 1) {
  const object = new T.Mesh(geometry, mat)
  object.position.set(x, y, z)
  object.scale.set(sx, sy, sz)
  object.receiveShadow = true
  parent.add(object)
  return object
}
export const box = (p, mat, x, y, z, w, h, d) => mesh(p, cube, mat, x, y, z, w, h, d)
export const sphere = (p, mat, x, y, z, w, h = w, d = w) => mesh(p, ball, mat, x, y, z, w, h, d)
export const column = (p, mat, x, y, z, w, h, d = w) => mesh(p, cylinder, mat, x, y, z, w, h, d)
export function tube(p, mat, points, radius, segments = 24) {
  const curve = new T.CatmullRomCurve3(points.map(point => new T.Vector3(...point)))
  return mesh(p, new T.TubeGeometry(curve, segments, radius, 7), mat, 0, 0, 0)
}
export function poly(p, mat, points, depth = .08) {
  const shape = new T.Shape()
  points.forEach(([x, y], i) => { if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y) })
  shape.closePath()
  return mesh(p, new T.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: .04, bevelThickness: .04, bevelSegments: 2 }), mat, 0, 0, 0)
}
