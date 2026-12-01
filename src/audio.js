import { settings } from './settings.js'

let context, music, effects, next, phraseIndex = 0, timer
let quiet = false

// A slow ambient score with long rests. Sparse phrases keep the music from
// competing with the therapist or becoming tiring during a full playthrough.
const score = [
  [14.0, [50, 57, 66], [[8.5, 69]]],
  [15.5, [45, 57, 64], []],
  [13.5, [47, 54, 62], [[6.4, 66]]],
  [17.0, [43, 55, 62], []],
  [14.5, [48, 55, 64], [[9.2, 67]]],
  [16.5, [45, 52, 61], []],
  [15.0, [50, 57, 64], [[10.4, 66]]],
  [18.0, [43, 50, 59], []],
]

const pad = { attack: 2.8, sustain: .68 }
const bell = { wave: 'sine', attack: .48, sustain: .34 }

export function adjust(isQuiet = quiet) {
  quiet = isQuiet
  if (!context) return
  const musicLevel = Math.max(0, Math.min(1, Number(settings.musicVolume ?? 100) / 100))
  const effectsLevel = Math.max(0, Math.min(1, Number(settings.effectsVolume ?? 100) / 100))
  music.gain.setTargetAtTime(settings.music ? (quiet ? .012 : .115) * musicLevel : 0, context.currentTime, .55)
  effects.gain.setTargetAtTime(settings.effects ? .34 * effectsLevel : 0, context.currentTime, .1)
}

function note(midi, at, duration, volume, destination, { wave = 'sine', attack = .025, sustain = 0 } = {}) {
  const oscillator = context.createOscillator()
  const envelope = context.createGain()
  oscillator.type = wave
  oscillator.frequency.value = 440 * 2 ** ((midi - 69) / 12)
  envelope.gain.setValueAtTime(.0001, at)
  envelope.gain.exponentialRampToValueAtTime(volume, at + attack)
  if (sustain) envelope.gain.exponentialRampToValueAtTime(volume * sustain, at + duration * .55)
  envelope.gain.exponentialRampToValueAtTime(.0001, at + duration)
  oscillator.connect(envelope).connect(destination)
  oscillator.start(at)
  oscillator.stop(at + duration + .02)
}

function playPhrase(at, duration, chord, accents) {
  chord.forEach((pitch, voice) => {
    const offset = voice * .34
    note(pitch, at + offset, duration - offset - 3.1, voice === 0 ? .054 : .032, music, pad)
  })
  accents.forEach(([offset, pitch]) => note(pitch, at + offset, 3.2, .034, music, bell))
}

export function activate() {
  if (!context) {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext
    if (!Audio) return
    context = new Audio()
    music = context.createGain()
    effects = context.createGain()
    music.connect(context.destination)
    effects.connect(context.destination)
    music.gain.value = 0
    effects.gain.value = 0
    next = context.currentTime + .18
    timer = setInterval(() => {
      if (context.state !== 'running') return
      next = Math.max(next, context.currentTime)
      while (next < context.currentTime + .25) {
        const [duration, chord, accents] = score[phraseIndex]
        playPhrase(next, duration, chord, accents)
        phraseIndex = (phraseIndex + 1) % score.length
        next += duration
      }
    }, 140)
    addEventListener('pagehide', event => { if (!event.persisted) clearInterval(timer) })
  }
  if (context.state === 'suspended') context.resume().catch(() => {})
  adjust()
}

const sounds = {
  step: [35], door: [39, 45], chest: [46, 53, 65], piece: [74, 81], snap: [77, 84],
  magic: [72, 76, 79, 84], clock: [60, 67, 72], tick: [58], finish: [60, 64, 67, 72, 76, 79, 84],
}

export function sound(name) {
  if (!context || !settings.effects) return
  sounds[name]?.forEach((pitch, i) => {
    const subdued = name === 'step' || name === 'tick'
    note(pitch, context.currentTime + .012 + i * .087, subdued ? .1 : .57, subdued ? .11 : .18, effects, { wave: name === 'door' ? 'triangle' : 'sine' })
  })
}
