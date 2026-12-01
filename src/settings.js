import { read, write } from './storage.js'

const settingsKey = 'archi-settings-v1'
export const settings = {
  count: 10, captions: true, accent: false, shuffle: false, hints: true, skip: false,
  music: true, effects: true, musicVolume: 100, effectsVolume: 100,
  touch: matchMedia('(pointer: coarse)').matches, quality: 'high',
  ...read(settingsKey),
}
export const saveSettings = () => write(settingsKey, settings)
