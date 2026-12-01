import { shuffled } from './progress.js'

const NS = 'http://www.w3.org/2000/svg'
const pictureW = 430, pictureH = 320

function make(name, attrs, parent) {
  const element = document.createElementNS(NS, name)
  for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value)
  parent?.append(element)
  return element
}

function edge(a, b, sign, reverse) {
  if (!sign) return `L ${(reverse ? a : b).join(' ')}`
  const [x, y] = a
  const dx = b[0] - x, dy = b[1] - y
  const scale = Math.min(112, Math.hypot(dx, dy))
  const length = Math.hypot(dx, dy)
  const at = ([u, v]) => [x + dx * u - dy / length * v * scale * sign, y + dy * u + dx / length * v * scale * sign]
  const profile = [
    [[0, 0], [.19, 0], [.33, 0], [.40, 0]],
    [[.40, 0], [.49, 0], [.43, .055], [.410, .09]],
    [[.410, .09], [.345, .23], [.655, .23], [.590, .09]],
    [[.590, .09], [.57, .055], [.51, 0], [.60, 0]],
    [[.60, 0], [.69, 0], [.83, 0], [1, 0]],
  ]
  if (reverse) profile.reverse().forEach(segment => segment.reverse())
  return profile.map(segment => 'C ' + segment.slice(1).map(point => at(point).join(' ')).join(' ')).join(' ')
}

export function jigsaw(count) {
  // Keep the five saved piece IDs associated with the same area of the picture.
  const rows = count === 5 ? [[0, 2], [3, 1, 4]] : Array.from({ length: 2 }, (_, row) =>
    Array.from({ length: count / 2 }, (_, column) => row * (count / 2) + column))
  const split = pictureH * rows[0].length / count
  const columns = rows.map(row => Array.from({ length: row.length + 1 }, (_, i) => pictureW * i / row.length))
  const seam = [...new Set(columns.flat())].sort((a, b) => a - b)
  const pieces = []

  function horizontal(left, right, y, reverse) {
    if (y !== split) return edge([left, y], [right, y], 0, reverse)
    const cuts = seam.slice(seam.indexOf(left), seam.indexOf(right) + 1)
    const segments = cuts.slice(0, -1).map((x, i) => edge([x, y], [cuts[i + 1], y], seam.indexOf(x) % 2 ? 1 : -1, reverse))
    return (reverse ? segments.reverse() : segments).join(' ')
  }

  rows.forEach((row, rowIndex) => {
    const top = rowIndex ? split : 0
    const bottom = rowIndex ? pictureH : split
    const vertical = (x, column, reverse) => edge([x, top], [x, bottom],
      x > 0 && x < pictureW ? ((column + rowIndex) % 2 ? 1 : -1) : 0, reverse)
    row.forEach((id, column) => {
      const [left, right] = columns[rowIndex].slice(column, column + 2)
      const segments = [
        `M ${left} ${top}`,
        horizontal(left, right, top, false), vertical(right, column + 1, false),
        horizontal(left, right, bottom, true), vertical(left, column, true), 'Z',
      ]
      pieces[id] = { d: segments.join(' '), w: right - left, h: bottom - top }
    })
  })
  return pieces
}

function coordinates(svg, event) {
  return new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse())
}

function trayPositions(bounds, tray, count) {
  const order = shuffled(bounds.map((_, id) => id))
  const columns = count === 5 ? 3 : tray.cols
  const rowCount = Math.ceil(count / columns)
  const gap = 10, pad = 12, header = 35
  const bodyHeight = tray.h - header - pad
  const cellWidth = (tray.w - pad * 2 - gap * (columns - 1)) / columns
  const cellHeight = (bodyHeight - gap * (rowCount - 1)) / rowCount
  const scale = Math.min(.9, ...bounds.flatMap(box => [cellWidth * .88 / box.width, cellHeight * .88 / box.height]))
  const positions = []
  order.forEach((id, index) => {
    const row = Math.floor(index / columns)
    const itemsInRow = Math.min(columns, count - row * columns)
    const column = index % columns
    const rowWidth = itemsInRow * cellWidth + (itemsInRow - 1) * gap
    const rowLeft = tray.x + (tray.w - rowWidth) / 2
    const centerX = rowLeft + column * (cellWidth + gap) + cellWidth / 2
    const centerY = tray.y + header + row * (cellHeight + gap) + cellHeight / 2
    const box = bounds[id]
    positions[id] = {
      scale,
      homeX: centerX - (box.x + box.width / 2) * scale,
      homeY: centerY - (box.y + box.height / 2) * scale,
    }
  })
  return positions
}

// Every tile is clipped from the original illustration, with complementary cut edges.
export function mountPuzzle(host, options) {
  const { count, image, earned, placed, onPlace, onComplete, hints } = options
  const narrow = host.clientWidth < 545
  const boardX = 10, boardY = 10
  const cols = count === 10 ? 5 : 4
  const tray = narrow ? { x: 10, y: 351, w: pictureW, h: count === 5 ? 247 : 187, cols }
    : { x: pictureW + 34, y: 29, w: 309, h: 282, cols }
  const vbW = narrow ? pictureW + 20 : tray.x + tray.w + 10, vbH = narrow ? tray.y + tray.h + 9 : 340
  const svg = make('svg', { viewBox: `0 0 ${vbW} ${vbH}`, class: 'jigsaw', 'aria-label': 'Поле фигурного пазла' }, host)
  const defs = make('defs', {}, svg)
  const pieces = jigsaw(count)
  const placedSet = new Set(placed)
  const board = make('g', { transform: `translate(${boardX},${boardY})` }, svg)
  make('rect', { x: -3, y: -3, width: pictureW + 6, height: pictureH + 6, rx: 7, fill: '#d4a970' }, board)
  make('rect', { width: pictureW, height: pictureH, fill: '#e9d8b9' }, board)
  const artAttrs = { href: image, width: pictureW, height: pictureH, preserveAspectRatio: 'xMidYMid slice' }
  make('image', { ...artAttrs, opacity: .26, 'pointer-events': 'none' }, board)
  const slots = pieces.map(({ d }, id) => make('path', { d, class: `slot${hints && !placedSet.has(id) ? ' outline' : ''}` }, board))
  const positions = trayPositions(slots.map(slot => slot.getBBox()), tray, count)
  make('rect', { x: tray.x, y: tray.y, width: tray.w, height: tray.h, rx: 12, fill: '#efe0c9', stroke: '#cfb594' }, svg)
  const title = make('text', { x: tray.x + 13, y: tray.y + 22, class: 'tray-label' }, svg)
  title.textContent = 'Полученные детали'
  const completedLayer = make('g', {}, board)
  const layer = make('g', {}, svg)
  let active = null, selected = null, hintTimer = null, completionTimer = null
  const liftDuration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 145

  function matrix(item, x, y, scale) {
    item.node.style.transform = `translate(${x}px,${y}px) scale(${scale})`
  }

  const entries = pieces.map(({ d, w, h }, id) => {
    const clip = make('clipPath', { id: `cut-${id}` }, defs)
    make('path', { d }, clip)
    const node = make('g', {}, layer)
    make('image', { ...artAttrs, 'clip-path': `url(#cut-${id})`, 'pointer-events': 'none' }, node)
    const shape = make('path', { d, class: 'piece-shape' }, node)
    const { scale, homeX, homeY } = positions[id]
    const item = { id, node, shape, w, h, scale, homeX, homeY }
    if (placedSet.has(id)) {
      node.classList.add('joined')
      node.style.pointerEvents = 'none'
      completedLayer.append(node)
    } else if (earned.includes(id)) {
      shape.classList.add('movable')
      node.setAttribute('tabindex', 0)
      node.setAttribute('role', 'button')
      node.setAttribute('aria-label', `Деталь ${id + 1}`)
      node.dataset.piece = id
      matrix(item, homeX, homeY, scale)
      node.addEventListener('pointerdown', event => {
        if (active || event.button !== 0 || placedSet.has(id)) return
        event.preventDefault()
        select(null)
        const p = coordinates(svg, event)
        active = {
          item, pointer: event.pointerId, p, point: p, moved: false, scale,
          offsetX: (p.x - homeX) / scale, offsetY: (p.y - homeY) / scale,
        }
        layer.append(node)
        node.classList.remove('glide')
        svg.setPointerCapture(event.pointerId)
      })
      node.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        select(item)
        slots[id].focus()
      })
      slots[id].setAttribute('tabindex', 0)
      slots[id].setAttribute('role', 'button')
      slots[id].setAttribute('aria-label', `Место для детали ${id + 1}`)
      slots[id].addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        if (selected?.id === id) {
          place(selected)
          entries.find(entry => earned.includes(entry.id) && !placedSet.has(entry.id))?.node.focus()
        }
      })
      slots[id].addEventListener('click', () => {
        if (!selected) return
        if (selected.id === id) place(selected)
        else pulse(id, 'miss')
      })
    } else {
      node.remove()
    }
    return item
  })

  function select(item) {
    selected?.node.classList.remove('picked')
    selected = item
    selected?.node.classList.add('picked')
  }
  function pulse(id, type = 'hint') {
    clearTimeout(hintTimer)
    slots.forEach(slot => slot.classList.remove('hint', 'miss'))
    slots[id].classList.add(type)
    hintTimer = setTimeout(() => slots[id].classList.remove(type), 1800)
  }
  function place(item) {
    if (placedSet.has(item.id)) return
    select(null)
    placedSet.add(item.id)
    item.node.classList.add('glide', 'joined')
    item.shape.classList.remove('movable')
    item.node.removeAttribute('tabindex')
    item.node.removeAttribute('role')
    delete item.node.dataset.piece
    item.node.style.pointerEvents = 'none'
    slots[item.id].removeAttribute('tabindex')
    slots[item.id].removeAttribute('role')
    slots[item.id].classList.remove('outline', 'hint', 'miss', 'drop-ready')
    matrix(item, boardX, boardY, 1)
    setTimeout(() => {
      if (!svg.isConnected) return
      completedLayer.append(item.node)
      item.node.style.transform = ''
    }, 290)
    onPlace(item.id)
    if (placedSet.size === count) {
      setTimeout(() => { if (svg.isConnected) finishPicture() }, 290)
      completionTimer = setTimeout(onComplete, 690)
    }
  }

  function finishPicture() {
    completedLayer.replaceChildren()
    make('image', { ...artAttrs, 'pointer-events': 'none' }, completedLayer)
  }

  function fits(item, point, offsetX, offsetY) {
    return Math.abs(point.x - offsetX - boardX) < Math.min(42, item.w * .38) &&
      Math.abs(point.y - offsetY - boardY) < Math.min(45, item.h * .38)
  }

  function drawDrag() {
    const { item, point, offsetX, offsetY, scale } = active
    matrix(item, point.x - offsetX * scale, point.y - offsetY * scale, scale)
  }

  function lift(now) {
    if (!active?.moved) return
    const progress = liftDuration ? Math.max(0, Math.min(1, (now - active.began) / liftDuration)) : 1
    const eased = progress * progress * (3 - 2 * progress)
    active.scale = active.item.scale + (1 - active.item.scale) * eased
    drawDrag()
    if (progress < 1) active.frame = requestAnimationFrame(lift)
  }

  svg.addEventListener('pointermove', event => {
    if (active?.pointer !== event.pointerId) return
    const p = coordinates(svg, event)
    if (!active.moved && Math.hypot(p.x - active.p.x, p.y - active.p.y) < 7) return
    active.point = p
    if (!active.moved) {
      active.moved = true
      active.began = performance.now()
      active.frame = requestAnimationFrame(lift)
    }
    drawDrag()
    if (hints) slots[active.item.id].classList.toggle('drop-ready', fits(active.item, p, active.offsetX, active.offsetY))
  })
  function release(event) {
    if (active?.pointer !== event.pointerId) return
    const { item, moved, offsetX, offsetY, frame } = active
    cancelAnimationFrame(frame)
    active = null
    slots[item.id].classList.remove('drop-ready')
    item.node.classList.add('glide')
    if (event.type === 'pointerup' && moved) {
      if (fits(item, coordinates(svg, event), offsetX, offsetY)) {
        place(item)
        return
      }
    } else if (event.type === 'pointerup') {
      select(item)
    }
    matrix(item, item.homeX, item.homeY, item.scale)
  }
  svg.addEventListener('pointerup', release)
  svg.addEventListener('pointercancel', release)
  svg.addEventListener('lostpointercapture', release)
  if (placedSet.size === count) {
    finishPicture()
    completionTimer = setTimeout(onComplete, 240)
  }

  return {
    hint() {
      const item = selected ?? entries.find(entry => earned.includes(entry.id) && !placedSet.has(entry.id))
      if (!item) return false
      pulse(item.id)
      item.node.classList.add('picked')
      setTimeout(() => { if (selected !== item) item.node.classList.remove('picked') }, 1800)
      return true
    },
    cleanup() {
      clearTimeout(hintTimer)
      clearTimeout(completionTimer)
      cancelAnimationFrame(active?.frame)
      active = null
    },
  }
}
