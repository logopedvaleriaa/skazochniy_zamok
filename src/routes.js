import { roomCenter } from './story.js'

const chapters = [
  { exit: 0, runner: [[0, 6.3], [0, -9.9]] },
  {
    exit: -4.2, stand: { x: 1.7, z: -6.65 }, picture: .1,
    runner: [[0, 9.9], [0, 6.8], [0, 4.1], [-1.05, .1], [-1.05, -4.2], [-2.75, -6.25], [-4.2, -7.85], [-4.2, -9.9]],
    cards: [[1.61, 6.8], [3.8, 7.2], [5.45, 3.65], [-5.2, 3.5], [-4.45, -.85], [5.25, .15], [5.2, -3.2], [-4.85, -3.55], [-5.95, -7.4], [4.8, -6.65]],
  },
  {
    exit: 4.3, stand: { x: 6.65, z: -4.7 }, picture: -2.3,
    runner: [[-4.2, 9.9], [-4.2, 7.65], [-4, 5.6], [-1.4, 2.1], [.55, -.85], [3.85, -4.9], [4.3, -7.5], [4.3, -9.9]],
    cards: [[-5.82, 6.65], [-5.7, 3.8], [-1.3, 5.1], [1.2, 3.7], [5.6, 5.7], [6.3, .35], [.2, -3.5], [-5.1, -4.6], [-1.6, -7.0], [6.0, -7.4]],
  },
  {
    exit: -3.5, stand: { x: -6.05, z: 1.25 }, picture: .6,
    runner: [[4.3, 9.9], [4.3, 6.4], [1.6, 3.3], [-1.65, 2.5], [-3.25, .4], [-3.5, -5], [-3.5, -9.9]],
    cards: [[6.04, 6.85], [5.85, 3.25], [1.8, 5.8], [-1.1, 4.55], [-6.0, 2.7], [-5.27, -.6], [-5.6, -3.3], [-1.7, -4.4], [2.6, -5.3], [4.8, -6.65]],
  },
  {
    exit: 3.8, stand: { x: -2.4, z: -5.65 }, picture: -5.0,
    runner: [[-3.5, 9.9], [-3.5, 7.55], [-3.5, 5.3], [-2.8, 1.75], [-.35, -.6], [1.8, -2.15], [3.1, -5.25], [3.8, -7.6], [3.8, -9.9]],
    cards: [[-5.11, 6.85], [-5.75, 5.3], [-1.35, 3.85], [-.1, 2.9], [3.05, 2.35], [5.45, .25], [-5.15, -.6], [-3.9, -5.8], [.3, -6.65], [5.7, -6.4]],
  },
  {
    stand: { x: 3.1, z: -5.34 }, picture: -4.9,
    runner: [[3.8, 9.9], [3.8, 7.65], [3.85, 5.1], [3.25, 2.85], [1.2, 1.2], [-.5, .0], [-.75, -2.1], [.8, -3.65]],
    cards: [[5.42, 6.65], [5.1, 3.05], [1.65, 5.45], [-1.7, 4.2], [-5.0, 2.6], [-5.25, -.9], [-4.2, -3.6], [-1.9, -5.8], [1.25, -6.7], [5.2, -5.1]],
  },
]

export const roomLayout = room => chapters[room]
export const entranceX = room => room ? chapters[room - 1].exit : 0
export const roomEntry = room => ({ x: entranceX(room), z: roomCenter(room) + 6.7 })

export function runnerWidth(room, localZ) {
  const distance = Math.min(room > 0 ? 10 - localZ : Infinity, room < chapters.length - 1 ? localZ + 10 : Infinity)
  const t = Math.max(0, Math.min(1, (distance - .85) / 1.8))
  const width = room === 0 ? 3.42 : 2.6
  return 2.06 + (width - 2.06) * t * t * (3 - 2 * t)
}

export const towerSteps = { x: -6.55, width: 2.1, start: 3.85, tread: .43, heights: [.12, .24, .36, .48, .48, .36, .24, .12] }

export function floorHeight(room, x, z) {
  if (room !== 4 || Math.abs(x - towerSteps.x) > towerSteps.width / 2) return 0
  const index = Math.floor((towerSteps.start - (z - roomCenter(room))) / towerSteps.tread)
  return towerSteps.heights[index] ?? 0
}

export function nextDoor(room, destination) {
  const forward = destination > room
  const x = forward ? chapters[room].exit : entranceX(room)
  const direction = forward ? -1 : 1
  const center = roomCenter(room)
  return {
    x, z: center + direction * 11.3,
    approach: { x, z: center + direction * 8.15 },
    marker: { x, z: center + direction * 10 },
  }
}
