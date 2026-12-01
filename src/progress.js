import { read, write } from './storage.js'
import { settings } from './settings.js'

const progressKey = 'archi-progress-v1'

export function fresh() {
  return {
    started: false, letter: false, warm: 0, ready: false, x: 0, z: 6, room: 0, yaw: 0,
    rounds: Array.from({ length: 5 }, () => ({
      seen: false, selection: [], earned: [], placed: [], complete: false, hintsUsed: 0,
    })),
    final: [], finalHintsUsed: 0, won: false,
  }
}

export let progress = read(progressKey) ?? fresh()
export function reset() {
  progress = fresh()
  save()
}
export const save = () => write(progressKey, progress)
export const fragments = () => progress.rounds.filter(round => round.complete).length
export function accessible(room) {
  return room === 0 || (progress.ready && progress.rounds.slice(0, room - 1).every(round => round.complete))
}

export function shuffled(items) {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

export function prepareRound(index) {
  const round = progress.rounds[index]
  if (!round.selection.length) {
    const ids = Array.from({ length: 10 }, (_, id) => id)
    round.selection = (settings.shuffle ? shuffled(ids) : ids).slice(0, settings.count)
    save()
  }
  return round
}

export function applyCardCount() {
  progress.rounds.forEach(round => {
    if (!round.complete && !round.earned.length) round.selection = []
    if (round.complete || !round.earned.length || round.selection.length === settings.count) return
    const priority = [...new Set([...round.earned, ...round.selection, ...Array.from({length: 10}, (_, id) => id)])]
    const allowed = priority.slice(0, settings.count)
    round.selection = [...round.selection.filter(id => allowed.includes(id)), ...allowed.filter(id => !round.selection.includes(id))]
    round.earned = round.earned.filter(id => allowed.includes(id))
    round.placed = []
  })
  save()
}
