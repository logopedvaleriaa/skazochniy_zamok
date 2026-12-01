import { finale } from './story.js'

export const epilogueShots = [
  {
    seconds: 5.6,
    caption: 'Теперь всё понятно! Древний защитный механизм случайно отключился, и волшебный герб распался на пять частей.',
    actor: { to: [3.23, -3.72], facing: 2.90 },
    from: [1.82, 2.82, 1.32], to: [2.65, 2.58, .68],
    focus: [4.02, 1.76, -3.8],
    sounds: [[.78, 'magic']],
  },
  {
    seconds: 6,
    caption: 'Герб снова цел. Фонари зажглись, часы пошли, а королевские ворота открылись!',
    actor: { from: [.9, 4.66], to: [.56, 5.77], start: .62, end: 3.22, steps: 4 },
    from: [-2.45, 3.52, .08], to: [-.4, 3.31, 1.72],
    focus: [0, 2.91, 7.83],
    sounds: [[1.3, 'clock'], [3.12, 'door']],
  },
  {
    seconds: 5.6,
    caption: finale,
    actor: { to: [-.46, 6.09], facing: -.34 },
    from: [1.95, 2.28, 1.13], to: [.83, 1.98, 2.15],
    focus: [-.35, 1.56, 6.08],
    waveAt: .76,
    sounds: [[.82, 'finish']],
  },
]
