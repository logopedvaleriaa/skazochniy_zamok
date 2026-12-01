export function createControls(canvas, joystick, stick, callbacks) {
  const keys = new Set()
  const axes = { x: 0, y: 0 }
  const movement = { x: 0, y: 0, run: false }
  const moveKeys = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']
  let look, joy

  function clear() {
    keys.clear()
    axes.x = axes.y = 0
    stick.style.transform = ''
    look = joy = null
  }
  addEventListener('blur', clear)
  addEventListener('keydown', event => {
    if (event.code === 'Escape' && !event.repeat) { callbacks.pause(); return }
    if (!callbacks.active() || event.target.matches('input, select, textarea')) return
    if (event.code === 'KeyE' && !event.repeat) callbacks.interact()
    if (moveKeys.includes(event.code)) {
      event.preventDefault()
      keys.add(event.code)
    }
  })
  addEventListener('keyup', event => keys.delete(event.code))
  canvas.addEventListener('pointerdown', event => {
    if (!callbacks.active() || event.button !== 0) return
    look = { id: event.pointerId, x: event.clientX, y: event.clientY }
    canvas.setPointerCapture(event.pointerId)
  })
  canvas.addEventListener('pointermove', event => {
    if (!look || look.id !== event.pointerId || !callbacks.active()) return
    callbacks.look(event.clientX - look.x, event.clientY - look.y)
    look.x = event.clientX
    look.y = event.clientY
  })
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, event => { if (look?.id === event.pointerId) look = null })
    joystick.addEventListener(type, event => {
      if (joy !== event.pointerId) return
      joy = null
      axes.x = axes.y = 0
      stick.style.transform = ''
    })
  }
  function updateJoy(event) {
    const rect = joystick.getBoundingClientRect()
    const x = (event.clientX - (rect.left + rect.width / 2)) / (rect.width * .35)
    const y = (event.clientY - (rect.top + rect.height / 2)) / (rect.height * .35)
    const scale = Math.max(1, Math.hypot(x, y))
    axes.x = x / scale
    axes.y = y / scale
    stick.style.transform = `translate(${axes.x * 32}px,${axes.y * 32}px)`
  }
  joystick.addEventListener('pointerdown', event => {
    if (!callbacks.active() || joy !== null && joy !== undefined) return
    joy = event.pointerId
    joystick.setPointerCapture(joy)
    updateJoy(event)
  })
  joystick.addEventListener('pointermove', event => {
    if (joy === event.pointerId) updateJoy(event)
  })
  return {
    clear,
    read() {
      const down = (a, b) => Number(keys.has(a) || keys.has(b))
      movement.x = axes.x + down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft')
      movement.y = axes.y + down('KeyS', 'ArrowDown') - down('KeyW', 'ArrowUp')
      const length = Math.max(1, Math.hypot(movement.x, movement.y))
      movement.x /= length
      movement.y /= length
      movement.run = keys.has('ShiftLeft') || keys.has('ShiftRight') || Math.hypot(axes.x, axes.y) > .91
      return movement
    },
  }
}
