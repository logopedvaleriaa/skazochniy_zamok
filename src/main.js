import '@fontsource/montserrat/latin-500.css'
import '@fontsource/montserrat/cyrillic-500.css'
import '@fontsource/montserrat/latin-700.css'
import '@fontsource/montserrat/cyrillic-700.css'
import '@fontsource/montserrat/latin-800.css'
import '@fontsource/montserrat/cyrillic-800.css'
import './style.css'
import { rounds, roomNames, warmup, artUrl, targetLetters } from './speech.js'
import { progress, save, reset, fragments, accessible, prepareRound, applyCardCount } from './progress.js'
import { settings, saveSettings } from './settings.js'
import { activate, adjust, sound } from './audio.js'
import { createControls } from './controls.js'
import { shell, icon, button, iconButton, badge, esc, moreGamesLink } from './interface.js'
import { intro } from './story.js'
import { roomEntry } from './routes.js'
import { mountPuzzle } from './puzzle.js'
import { prologueShots } from './prologue.js'
import { epilogueShots } from './epilogue.js'

const $ = selector => document.querySelector(selector)
const base = import.meta.env.BASE_URL
shell($('#app'), new URL(`${base}art/cover.jpg`, document.baseURI).href)
const menu = $('#menu'), game = $('#game'), overlay = $('#overlay'), interactButton = $('#interaction')
const joystick = $('#joystick'), canvas = $('#world')
const objective = $('#objective'), beacon = $('#beacon'), filmFade = $('#film-fade')
const boardButton = game.querySelector('[data-action="board"]')
const prologueControls = $('#prologue-controls')
const prologuePanel = $('#prologue-panel'), prologueText = $('#prologue-text')
const prologueNext = prologuePanel.querySelector('[data-action="prologue-next"]')
let world, modal = null, puzzle = null, currentPrompt = null, lastFocus = null
let scene = 'menu', film = null, toastTimer = null, lastHud = '', saveClock = 0
let previousPrompt = '', imageMode = 'read', loadingWorld = false
let beaconPosition = null
let puzzleHints = null

const actionsLabels = {
  letter: ['Прочитать письмо', 'Отыщи старинное письмо на столе.'],
  warmup: ['Начать разминку', 'Подойди к фонарям для разминки.'],
  card: ['Открыть карточки', 'Подойди к светящейся карточке, чтобы открыть задания.'],
  puzzle: ['Собрать пазл', 'Подойди к книге, чтобы собрать картину.'],
  chest: ['Открыть сундук', 'Подойди к большому сундуку с золотым ключом.'],
  final: ['Восстановить герб', 'Подойди к постаменту и собери волшебный герб.'],
}

const isAccessible = room => accessible(room) || (progress.ready && room <= (progress.practice ?? 0))
const nextCard = round => round.selection.find(id => !round.earned.includes(id))
const controls = createControls(canvas, joystick, joystick.firstElementChild, {
  active: () => scene === 'game' && !modal && !film,
  interact, pause,
  look: (dx, dy) => world?.look(dx, dy),
})

function actions(room) {
  if (room === 0) {
    if (!progress.letter) return ['letter']
    if (!progress.ready) return ['warmup']
    return fragments() === 5 && !progress.won ? ['final'] : []
  }
  const round = progress.rounds[room - 1]
  if (round.complete || !isAccessible(room)) return []
  if (room === 3 && progress.keyReady) return ['chest']
  if (round.earned.length === round.selection.length && round.earned.length) return ['puzzle']
  return ['cards']
}
function route(room) {
  if (progress.won) return null
  if (fragments() === 5) return room === 0 ? null : 0
  const next = progress.rounds.findIndex(round => !round.complete) + 1
  if (room > 0 && !progress.rounds[room - 1].complete) return room
  return next || null
}
function getState() {
  return {
    ...progress,
    cinematic: Boolean(film),
    crest: !film && progress.won,
    lit: !film && progress.won,
    clock: !film && progress.won,
  }
}

async function createGame() {
  if (world) return true
  try {
    const { createWorld } = await import('./world.js')
    world = createWorld(canvas, {
      room: arrive, state: getState, actions, route, accessible: room => film?.kind !== 'prologue' && isAccessible(room), hints: () => settings.hints,
      move: controls.read, active: () => !modal && !film, film: advanceFilm,
      visible: () => scene === 'game' && !document.hidden && modal !== 'ending',
      prompt, beacon: showBeacon, sound,
    })
    world.quality(settings.quality)
    return true
  } catch (error) {
    console.error(error)
    dialog('webgl', 'Не удалось открыть 3D-замок', '<p>Для игры необходим WebGL 2. Проверь аппаратное ускорение браузера и попробуй снова.</p>', button('В главное меню', 'main', { type: 'primary' }))
    return false
  }
}
async function startWorld({ x = progress.x, z = progress.z, yaw = progress.yaw, room = progress.room } = {}) {
  if (loadingWorld) return false
  loadingWorld = true
  const ready = await createGame()
  loadingWorld = false
  if (!ready) return false
  hideDialog()
  scene = 'game'
  menu.hidden = true
  game.hidden = false
  progress.started = true
  if (!isAccessible(room)) { x = 0; z = 6; yaw = 0 }
  world.start(x, z, yaw)
  arrive(world.room)
  updateHud(true)
  return true
}
function checkpoint() {
  if (scene !== 'game' || !world || !progress.started || film) return
  Object.assign(progress, world.pose)
  save()
}
function arrive(room) {
  if (room > 0 && isAccessible(room)) {
    const data = prepareRound(room - 1)
    if (!data.seen) {
      data.seen = true
      dialog('chapter', rounds[room - 1].title, `<p>${esc(rounds[room - 1].intro)}</p>`, button('Исследовать комнату', 'close', { type: 'primary' }), { kicker: `Арчи · ${rounds[room - 1].focus}`, glyph: 'book' })
      world?.react('surprise')
    }
  }
  world?.sync()
  checkpoint()
  updateHud(true)
}

function updateHud(force = false) {
  if (scene !== 'game' || !world) return
  const room = world.room
  const count = fragments()
  const stage = room > 0 ? progress.rounds[room - 1] : null
  const active = actions(room)
  const next = route(room)
  const hasCards = active.includes('cards')
  const resumeCards = hasCards && stage.earned.length > 0
  let goal
  if (active.includes('chest')) goal = actionsLabels.chest[1]
  else if (hasCards) goal = resumeCards ? 'Продолжи задания через значок книги.' : actionsLabels.card[1]
  else if (active[0] === 'puzzle' && room === 5) goal = 'Подойди к гербу в сокровищнице, чтобы собрать картину.'
  else if (active.length) goal = actionsLabels[active[0]][1]
  else if (next !== room && next !== null) goal = next === 0 ? 'Вернись в центральный зал к постаменту.' : `Следующая цель — ${roomNames[next].toLowerCase()}.`
  else goal = progress.won ? 'Волшебство вернулось в замок.' : 'Осмотрись вокруг.'
  const detail = stage ? (hasCards ? `Карточки ${stage.earned.length}/${stage.selection.length || settings.count}` : `Детали ${stage.placed.length}/${stage.selection.length || settings.count}`) :
    progress.won ? 'Герб восстановлен' : !progress.ready ? `Фонари ${progress.warm}/10` : count === 5 ? `Детали герба ${progress.final.length}/5` : 'Тайна герба'
  const inCinematic = Boolean(film)
  const signature = [room, count, goal, detail, settings.touch, !!modal, inCinematic, progress.rounds.map(round => Number(round.complete))].join('|')
  if (signature === lastHud && !force) return
  lastHud = signature
  $('#room-name').textContent = roomNames[room]
  $('#fragment-hud').innerHTML = `<div class="fragment-list">${progress.rounds.map((round, i) => badge(i, round.complete)).join('')}</div><span>${count}/5 <span class="fragment-word">фрагментов</span></span>`
  objective.innerHTML = `<span class="objective-icon">${icon('sparkle', 19)}</span><div><strong>${esc(goal)}</strong><small>${esc(detail)}</small></div>`
  const boardLabel = resumeCards ? 'Продолжить карточки' : 'Открыть пазл'
  if (boardButton.title !== boardLabel) {
    boardButton.innerHTML = icon(resumeCards ? 'book' : 'puzzle')
    boardButton.title = boardLabel
    boardButton.setAttribute('aria-label', boardLabel)
  }
  joystick.hidden = !settings.touch || Boolean(modal || inCinematic)
  game.classList.toggle('touch', settings.touch)
  game.classList.toggle('cinematic', inCinematic)
  game.classList.toggle('blocked-ui', Boolean(modal))
}

function prompt(target) {
  currentPrompt = target
  const label = target ? actionsLabels[target.type][0] : ''
  if (label === previousPrompt) return
  previousPrompt = label
  interactButton.hidden = !label
  if (label) interactButton.innerHTML = `<kbd>E</kbd><span>${label}</span>`
}

function showBeacon(angle, point, dt) {
  if (angle === null || film || modal) {
    beacon.hidden = true
    beaconPosition = null
    return
  }
  const wasOnscreen = beaconPosition?.onscreen
  const onscreen = Math.abs(angle) < (wasOnscreen ? 1.39 : 1.29) &&
    Math.abs(point.x) < (wasOnscreen ? .88 : .82) && Math.abs(point.y) < (wasOnscreen ? .72 : .65) && point.z < 1
  // The bearing stays centered as the target crosses the direction behind the player.
  const x = onscreen ? (point.x + 1) * 50 : 50 + Math.sin(angle) * 37
  const y = onscreen ? (1 - point.y) * 50 : 30
  beaconPosition ??= { x, y, angle, onscreen }
  const frameTime = Math.min(dt, 1 / 30)
  const ease = 1 - Math.exp(-15 * frameTime)
  const dx = x - beaconPosition.x, dy = y - beaconPosition.y
  const step = Math.min(ease, 180 * frameTime / Math.max(1, Math.hypot(dx, dy)))
  const turn = angle - beaconPosition.angle
  beaconPosition.x += dx * step
  beaconPosition.y += dy * step
  beaconPosition.angle += Math.atan2(Math.sin(turn), Math.cos(turn)) * ease
  beaconPosition.onscreen = onscreen
  beacon.hidden = false
  beacon.classList.toggle('bearing', !onscreen)
  beacon.style.left = `${beaconPosition.x}%`
  beacon.style.top = `${beaconPosition.y}%`
  beacon.style.setProperty('--turn', `${beaconPosition.angle}rad`)
}

function dialog(kind, title, body, footer = '', options = {}) {
  if (!modal) lastFocus = document.activeElement
  puzzle?.cleanup()
  puzzle = null
  puzzleHints = null
  modal = kind
  controls.clear()
  prompt(null)
  const { wide = false, kicker, glyph = 'sparkle', closable = true, className = '' } = options
  overlay.hidden = false
  overlay.innerHTML = `<section class="dialog ${wide ? 'wide' : ''} ${className}" role="dialog" aria-modal="true" aria-labelledby="dialog-title" tabindex="-1">
    ${closable ? iconButton('close', 'close', 'Закрыть') : ''}
    <header class="dialog-header"><span class="dialog-emblem">${icon(glyph, 22)}</span><div>${kicker ? `<div class="dialog-kicker">${esc(kicker)}</div>` : ''}<h2 id="dialog-title"${kind === 'speech' ? ' aria-live="polite"' : ''}>${esc(title)}</h2></div></header>
    <div class="dialog-body">${body}</div>
    ${footer ? `<footer class="dialog-footer">${footer}</footer>` : ''}
  </section>`
  menu.inert = game.inert = true
  overlay.firstElementChild.focus({ preventScroll: true })
  adjust(kind === 'speech' || kind === 'warmup' || kind === 'review')
  updateHud(true)
}

function hideDialog() {
  if (!modal) return
  puzzle?.cleanup()
  puzzle = null
  modal = null
  overlay.hidden = true
  overlay.innerHTML = ''
  menu.inert = game.inert = false
  if (lastFocus?.isConnected && !lastFocus.closest('[hidden]')) lastFocus.focus({ preventScroll: true })
  adjust(false)
  updateHud(true)
}
function toast(text) {
  const item = $('#toast')
  item.textContent = text
  item.hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { item.hidden = true }, 3200)
}
function pause() {
  if (film) { finishFilm(); return }
  if (modal) {
    if (['intro', 'ending'].includes(modal)) return
    hideDialog()
    return
  }
  if (scene !== 'game') return
  checkpoint()
  dialog('pause', 'Пауза', '<p>Арчи подождёт здесь. Твой прогресс сохранён.</p>',
    button('Продолжить', 'close', { type: 'primary', glyph: 'play' }) +
    button('Настройки', 'settings', { glyph: 'settings' }) + button('В главное меню', 'main'), { glyph: 'pause' })
}

function showIntro() {
  dialog('intro', 'Знакомство с Арчи', `<p>${intro}</p>`, button('Отправиться на поиски', 'search', { type: 'primary', glyph: 'play' }), { kicker: 'Арчи · смотритель замка', closable: false })
}

async function startPrologue(preview = false) {
  if (film || loadingWorld) return
  loadingWorld = true
  adjust(true)
  const ready = await createGame()
  loadingWorld = false
  if (!ready) {
    adjust(false)
    return
  }

  beginFilm('prologue', prologueShots, preview)
}

function beginFilm(kind, shots, preview = false) {
  hideDialog()
  film = { kind, shots, preview, index: 0, elapsed: 0, transition: null, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches }
  scene = 'game'
  menu.hidden = true
  game.hidden = false
  game.classList.add('prologue')
  prologueControls.hidden = false
  prologuePanel.hidden = false
  filmFade.hidden = film.reduced
  controls.clear()
  world.start(0, 6, 0)
  showFilmShot()
  updateHud(true)
  adjust(true)
  prologueNext.focus({ preventScroll: true })
}

function showFilmShot() {
  const { kind, shots, index, reduced } = film
  film.elapsed = 0
  if (!filmFade.hidden) filmFade.style.opacity = '1'
  prologueText.style.opacity = reduced ? '1' : '0'
  prologueText.textContent = shots[index].caption
  prologueNext.querySelector('span').textContent = index === shots.length - 1 ? 'Готово' : 'Дальше'
  if (!reduced && shots[index].nextAt) prologueNext.setAttribute('aria-disabled', 'true')
  else prologueNext.removeAttribute('aria-disabled')
  world.react(kind === 'prologue' && index === 1 && !reduced ? 'surprise' : 'idle')
}

function nextFilmShot() {
  if (!film || film.transition !== null || prologueNext.hasAttribute('aria-disabled')) return
  if (film.index === film.shots.length - 1) finishFilm()
  else if (!filmFade.hidden) film.transition = 0
  else { film.index++; showFilmShot() }
}

function easeFilmFade(fraction) {
  const t = Math.min(1, fraction)
  return t * t * (3 - 2 * t)
}

function advanceFilm(dt) {
  if (!film) return null
  if (film.transition !== null) {
    film.transition += dt
    if (film.transition >= .24) {
      film.transition = null
      film.index++
      showFilmShot()
      dt = 0
    } else filmFade.style.opacity = String(easeFilmFade(film.transition / .24))
  }
  const { kind, shots, index, reduced, elapsed } = film
  const shot = shots[index]
  film.elapsed = Math.min(shot.seconds, elapsed + dt)
  if (shot.nextAt && elapsed < shot.nextAt && film.elapsed >= shot.nextAt) prologueNext.removeAttribute('aria-disabled')
  if (!filmFade.hidden && film.transition === null) filmFade.style.opacity = String(1 - easeFilmFade(film.elapsed / .48))
  if (!reduced && elapsed < .54) {
    prologueText.style.opacity = String(easeFilmFade(film.elapsed / .54))
  }
  if (shot.noticeAt && elapsed < shot.noticeAt && film.elapsed >= shot.noticeAt) sound('magic')
  for (const [at, effect] of shot.sounds ?? []) if (elapsed < at && film.elapsed >= at) sound(effect)
  return { shot, kind, index, fraction: film.elapsed / shot.seconds, reduced }
}

function finishFilm() {
  if (!film) return
  const { kind, preview } = film
  film = null
  prologueControls.hidden = true
  prologuePanel.hidden = true
  filmFade.hidden = true
  prologueText.textContent = ''
  game.classList.remove('prologue')
  world.sync()
  adjust(false)
  if (kind === 'epilogue') {
    world.position(0, 6, 0)
    checkpoint()
    ending()
  } else if (preview) {
    scene = 'menu'
    mainMenu()
  } else {
    world.position(0, 6, 0)
    showIntro()
  }
}
function showLetter() {
  world.react('reach')
  progress.letter = true
  if (settings.skip) progress.ready = true
  save()
  world.sync()
  dialog('letter', 'Старинное письмо',
    '<p class="letter-text">«В пяти комнатах спрятаны картины. Восстанови их и отыщи осколки герба. Тогда замок расскажет, почему погас его свет».</p>',
    button(progress.ready ? 'В библиотеку' : 'К фонарям', 'close', { type: 'primary' }), { kicker: 'Арчи нашёл подсказку', glyph: 'book' })
  if (progress.ready) sound('door')
}
function showWarmup() {
  const id = progress.warm
  dialog('warmup', warmup[id],
    `<img class="speech-art" src="${artUrl('warmup', id)}" alt="${warmup[id]}">`,
    button('Готово', 'warm-done', { type: 'primary', glyph: 'check' }) +
    button('Пропустить разминку', 'warm-skip', { type: 'text' }),
    { kicker: `Артикуляционная разминка · ${id + 1}/10`, glyph: 'sparkle', className: 'speech-dialog' })
}
function warmDone(skip = false) {
  if (!skip) progress.warm++
  progress.ready = skip || progress.warm === warmup.length
  save()
  world.sync()
  world.react('joy')
  sound(progress.ready ? 'door' : 'piece')
  if (progress.ready) {
    dialog('chapter', 'Библиотека открыта',
      `<p>${skip ? 'Арчи готов к поискам.' : 'Фонари зажглись!'} Проход в библиотеку теперь открыт.</p>`,
      button('Продолжить', 'close', { type: 'primary' }), { kicker: 'Арчи', glyph: 'sparkle' })
  } else showWarmup()
}

const sentenceModes = {
  read: {
    label: 'Прочитать вслух',
    instruction: 'Прочитай предложение вслух.',
    repeat: 'Прочитай предложение ещё раз вслух.',
  },
  repeat: {
    label: 'Повторить за логопедом',
    instruction: 'Послушай, как логопед читает предложение, и повтори его.',
    repeat: 'Послушай логопеда ещё раз и повтори предложение.',
  },
  compose: {
    label: 'Составить предложение по картинке',
    instruction: 'Рассмотри картинку и составь по ней своё предложение.',
    repeat: 'Рассмотри картинку ещё раз и составь по ней предложение.',
  },
}
let speechCard = null
function showCard(index, id, review = false, preserveMode = false) {
  const round = rounds[index]
  const card = round.cards[id]
  const sentence = index === 4
  const continuing = modal === (review ? 'review' : 'speech') && speechCard?.index === index
  if (!preserveMode) imageMode = settings.captions ? 'read' : 'repeat'
  speechCard = { index, id, review }
  const modes = sentence ? `<div class="modes" role="group" aria-label="Как выполнить задание">${Object.entries(sentenceModes).map(([key, { label }]) =>
    `<button aria-pressed="${imageMode === key}" data-action="mode:${key}">${label}</button>`).join('')}</div>` : ''
  const label = settings.accent ? targetLetters(card.text).map((text, i) => i % 2 ? `<mark>${esc(text)}</mark>` : esc(text)).join('') : esc(card.text)
  const instruction = sentence ? sentenceModes[imageMode].instruction : 'Рассмотри картинку и назови её вслух.'
  const showLabel = sentence ? imageMode === 'read' || imageMode === 'repeat' && settings.captions : settings.captions
  const data = progress.rounds[index]
  const title = review ? 'Речевая карточка' : `Карточка ${data.earned.length + 1}/${data.selection.length}`
  const body = `${modes}<img class="speech-art" src="${artUrl(round.id, card.tile)}" alt="${showLabel ? esc(card.text) : 'Иллюстрация для речевого задания'}">
      ${showLabel ? `<p class="speech-word ${sentence ? 'sentence' : ''}">${label}</p>` : ''}
      <p id="card-instruction" class="card-instruction" aria-live="polite">${instruction}</p>`
  if (continuing) {
    const modeHadFocus = Boolean(document.activeElement?.closest('.modes'))
    $('#dialog-title').textContent = title
    overlay.querySelector('.dialog-body').innerHTML = body
    if (modeHadFocus) overlay.querySelector('.modes [aria-pressed="true"]')?.focus({ preventScroll: true })
    return
  }
  dialog(review ? 'review' : 'speech', title, body,
    button('Готово', review ? 'review-back' : 'card-done', { type: 'primary', glyph: 'check' }) +
    button('Повторить', 'repeat', { glyph: 'repeat' }),
    { kicker: round.focus, glyph: 'book', className: review ? 'speech-dialog' : 'speech-dialog speech-series' })
}
function repeat() {
  const instruction = $('#card-instruction')
  if (!instruction || !speechCard) return
  instruction.textContent = speechCard.index === 4 ? sentenceModes[imageMode].repeat :
    'Произнеси ещё раз. Если нужно, попроси логопеда произнести образец.'
  $('.speech-art')?.animate([{ opacity: .65 }, { opacity: 1 }], { duration: 330 })
}
function earnCard() {
  if (modal !== 'speech' || !speechCard) return
  const { index, id } = speechCard
  const data = prepareRound(index)
  if (!data.earned.includes(id)) data.earned.push(id)
  save()
  world.sync()
  sound('piece')
  const next = nextCard(data)
  if (next === undefined) showPuzzle(index)
  else {
    showCard(index, next, false, true)
    updateHud()
  }
}

function puzzleImage(index) { return artUrl('puzzles', index < 0 ? 5 : index) }
function showPuzzle(index) {
  const finish = index < 0
  const data = finish ? null : prepareRound(index)
  if (!finish && data.complete) {
    dialog('picture', rounds[index].picture, `<img class="picture-preview" src="${puzzleImage(index)}" alt="${rounds[index].picture}"><p>${esc(rounds[index].clue)}</p>`,
      button('Повторить карточки', `review-round:${index}`) + button('В замок', 'close', { type: 'primary' }),
      { kicker: 'Картина восстановлена', glyph: 'puzzle' })
    return
  }
  if (!finish && index === 2 && progress.keyReady) { toast(actionsLabels.chest[1]); return }
  const count = finish ? 5 : data.selection.length
  const earned = finish ? [0,1,2,3,4] : data.earned.map(id => data.selection.indexOf(id))
  const placed = finish ? progress.final : data.placed
  const hintsUsed = Math.max(0, Math.min(3, Number(finish ? progress.finalHintsUsed : data.hintsUsed) || 0))
  const hintsLeft = 3 - hintsUsed
  dialog('puzzle', finish ? 'Волшебный герб' : rounds[index].picture,
    `<p class="puzzle-instruction">Перетащи детали на картину. <strong id="piece-count">${placed.length}/${count}</strong></p><div id="puzzle-host"></div>`,
    button(finish ? 'К постаменту' : 'Вернуться в комнату', 'close', { type: 'text' }) +
    (settings.hints ? button(`Подсказка ${hintsLeft}/3`, 'hint', { glyph: 'sparkle' }) : ''),
    { kicker: finish ? 'Последняя загадка' : `Пазл · ${rounds[index].room}`, glyph: 'puzzle', wide: true, className: 'puzzle-dialog' })
  puzzle = mountPuzzle($('#puzzle-host'), {
    count, image: puzzleImage(index), earned, placed, hints: settings.hints,
    onPlace(id) {
      if (!placed.includes(id)) placed.push(id)
      $('#piece-count').textContent = `${placed.length}/${count}`
      sound('snap')
      save()
      updateHud(true)
    },
    onComplete() {
      if (finish) startEpilogue()
      else if (index === 2) {
        progress.keyReady = true
        save()
        world.sync()
        world.react('joy')
        sound('magic')
        dialog('key', 'Золотой ключ',
          '<p>Ключ появился над старинным сундуком. Подойди к нему, чтобы открыть замок.</p>',
          button('К сундуку', 'close', { type: 'primary' }), { kicker: 'Картина восстановлена', glyph: 'sparkle' })
      } else completeRound(index)
    },
  })
  puzzleHints = { finish, data, used: hintsUsed }
  updatePuzzleHintButton()
}

function updatePuzzleHintButton() {
  const control = overlay.querySelector('[data-action="hint"]')
  if (!control || !puzzleHints) return
  const left = Math.max(0, 3 - puzzleHints.used)
  control.querySelector('span').textContent = `Подсказка ${left}/3`
  control.disabled = left === 0
  control.setAttribute('aria-label', left ? `Подсказка, осталось ${left} из 3` : 'Подсказки закончились')
}

function usePuzzleHint() {
  if (!puzzle || !puzzleHints || puzzleHints.used >= 3 || !puzzle.hint()) return
  puzzleHints.used += 1
  if (puzzleHints.finish) progress.finalHintsUsed = puzzleHints.used
  else puzzleHints.data.hintsUsed = puzzleHints.used
  save()
  updatePuzzleHintButton()
}

function completeRound(index) {
  const data = progress.rounds[index]
  if (data.complete) return
  data.complete = true
  const enough = fragments() === 5
  save()
  world.sync()
  world.react('joy')
  sound(index === 2 ? 'chest' : index === 3 ? 'clock' : 'magic')
  if (index !== 2) setTimeout(() => sound('door'), 500)
  const clue = enough ? 'Все пять фрагментов найдены. Соберём герб на постаменте в центральном зале.' : rounds[index].clue
  dialog('reward', 'Фрагмент герба найден!',
    `<div class="reward-fragment">${badge(index, true)}</div><p>${esc(clue)}</p>`,
    enough ? button('Собрать герб', 'assemble-crest', { type: 'primary', glyph: 'shield' }) +
      button('Продолжить поиски', 'close') : button('Исследовать дальше', 'close', { type: 'primary' }),
    { kicker: `${fragments()} из 5 фрагментов`, glyph: 'sparkle' })
}

function interact() {
  if (!world || scene !== 'game' || modal || film) return
  const item = world.nearest() ?? currentPrompt
  if (!item) return
  world.react('reach')
  if (item.type === 'letter') showLetter()
  if (item.type === 'warmup') showWarmup()
  if (item.type === 'card') showCard(world.room - 1, item.id)
  if (item.type === 'puzzle') showPuzzle(world.room - 1)
  if (item.type === 'chest' && progress.keyReady) completeRound(2)
  if (item.type === 'final') showPuzzle(-1)
}

async function startEpilogue() {
  if (film || loadingWorld) return
  if (!world) {
    loadingWorld = true
    const ready = await createGame()
    loadingWorld = false
    if (!ready) { ending(); return }
  }
  progress.won = true
  save()
  beginFilm('epilogue', epilogueShots)
}

function ending() {
  dialog('ending', 'Тайна замка раскрыта!',
    `<div class="ending-stars">${[0,1,2].map(i => icon('star', i === 1 ? 38 : 29)).join('')}</div>
    <div class="ending-fragments">${progress.rounds.map((round, i) => badge(i, round.complete)).join('')}</div>`,
    button('Играть снова', 'replay', { type: 'primary', glyph: 'repeat' }) + button('В главное меню', 'main') + moreGamesLink(),
    { kicker: 'Арчи · смотритель замка', closable: false, glyph: 'castle', className: 'ending-dialog' })
}

function showMap() {
  const list = roomNames.map((name, index) => {
    const state = index === world?.room ? 'Ты здесь' : index && progress.rounds[index - 1].complete || index === 0 && progress.won ? 'Пройдено' : isAccessible(index) ? 'Доступно' : 'Закрыто'
    const glyph = state === 'Закрыто' ? 'lock' : state === 'Пройдено' ? 'check' : 'pin'
    const travel = state !== 'Закрыто' && index !== world.room
    return `<li class="${travel ? '' : 'map-fixed'}"><span class="map-icon">${icon(glyph, 19)}</span><div><strong>${esc(name)}</strong><small>${state}</small></div>${travel ? button('Перейти', `travel:${index}`, { compact: true }) : ''}</li>`
  }).join('')
  dialog('map', 'Карта замка', `<ol class="map-list">${list}</ol>`, '', { glyph: 'map' })
}
function travel(room) {
  if (!world || !isAccessible(room)) return
  hideDialog()
  const { x, z } = roomEntry(room)
  world.position(x, z)
  arrive(room)
}

const optionLabels = {
  captions: 'Подписи на карточках', accent: 'Выделять звук [Р] цветом', shuffle: 'Перемешивать речевой материал',
  hints: 'Подсказки и светящийся след', skip: 'Пропускать артикуляционную разминку', music: 'Фоновая музыка',
  effects: 'Звуковые эффекты', touch: 'Экранное управление',
}
function toggles(keys) {
  return keys.map(key => `<label class="toggle"><span>${optionLabels[key]}</span><input data-setting="${key}" type="checkbox"${settings[key] ? ' checked' : ''}><i aria-hidden="true"></i></label>`).join('')
}
function volumeControl(key, label) {
  const value = Number(settings[key] ?? 100)
  return `<label class="volume-line"><span>${label}</span><span class="volume-control"><input data-setting="${key}" type="range" min="0" max="100" step="5" value="${value}" aria-label="${label}"><output>${value}%</output></span></label>`
}
function showSettings() {
  checkpoint()
  const count = [5,8,10].map(n => `<option value="${n}"${n === settings.count ? ' selected' : ''}>${n}</option>`).join('')
  dialog('settings', 'Настройки логопеда', `<div class="settings-grid">
    <section><h3>Речевые задания</h3>
    <label class="select-line"><span>Карточек в раунде</span><select data-setting="count">${count}</select></label>
    ${toggles(['captions','accent','shuffle','hints','skip'])}</section>
    <section><h3>Игра и звук</h3>
    ${toggles(['music'])}
    ${volumeControl('musicVolume', 'Громкость музыки')}
    ${toggles(['effects'])}
    ${volumeControl('effectsVolume', 'Громкость эффектов')}
    ${toggles(['touch'])}
    </section>
    </div>`, button('Повторить задание', 'review-list', { glyph: 'repeat' }) +
    button('На весь экран', 'full', { glyph: 'full' }) + button('Сбросить прогресс', 'confirm-reset', { type: 'text' }) + button('Готово', 'close', { type: 'primary' }),
    { wide: true, glyph: 'settings' })
}

function reviewList(index) {
  if (index === undefined) {
    const list = rounds.map((round, i) => progress.rounds[i].earned.length ? button(round.room, `review-round:${i}`, { glyph: 'book' }) : '').join('')
    dialog('review-list', 'Пройденные задания', list ? `<div class="review-list">${list}</div>` : '<p>Здесь появятся карточки, которые ты уже выполнил.</p>',
      button('К настройкам', 'settings'), { glyph: 'repeat' })
  } else {
    const data = progress.rounds[index]
    const items = data.earned.map(id => button(esc(rounds[index].cards[id].text), `review:${index},${id}`, { glyph: 'book' })).join('')
    dialog('review-list', rounds[index].room, `<div class="review-list">${items}</div>`,
      button('К списку раундов', 'review-list'), { glyph: 'repeat' })
  }
}
function help() {
  dialog('help', 'Как играть', `<div class="help-content">
    <p>Подойди к светящейся карточке. Произноси слова и нажимай «Готово», чтобы перейти к следующей картинке. После последней карточки откроется пазл.</p>
    <dl><div><dt>Клавиатура</dt><dd><kbd>WASD</kbd> или стрелки — идти. <kbd>Shift</kbd> — бежать. <kbd>E</kbd> — взаимодействовать. <kbd>Esc</kbd> — пауза.</dd></div>
    <div><dt>Камера</dt><dd>Удерживай левую кнопку мыши и веди её по экрану. На телефоне проведи пальцем.</dd></div>
    <div><dt>Телефон и планшет</dt><dd>Используй джойстик для движения и коснись кнопки рядом с предметом. Для пазла можно перетащить деталь или коснуться детали, затем её места.</dd></div></dl></div>`,
    button('Понятно', 'close', { type: 'primary' }), { glyph: 'book' })
}
function soundButton() {
  const on = settings.music || settings.effects
  const el = menu.querySelector('[data-action="sound"]')
  el.innerHTML = icon(on ? 'music' : 'mute')
  el.title = on ? 'Выключить звук' : 'Включить звук'
  el.setAttribute('aria-label', el.title)
  el.setAttribute('aria-pressed', String(on))
}
function mainMenu() {
  checkpoint()
  hideDialog()
  scene = 'menu'
  game.hidden = true
  menu.hidden = false
  updateStart()
  menu.querySelector('[data-action="start"]').focus({ preventScroll: true })
}
function updateStart() {
  menu.querySelector('[data-action="start"] span').textContent =
    progress.won ? 'Посмотреть финал' : progress.started ? 'Продолжить приключение' : 'Начать приключение'
}

document.addEventListener('click', event => {
  const selected = event.target.closest('[data-action]')
  if (!selected) return
  const [action, argument] = selected.dataset.action.split(':')
  activate()
  switch (action) {
    case 'start': if (progress.won) startEpilogue(); else if (progress.started) startWorld(); else startPrologue(); break
    case 'prologue': startPrologue(true); break
    case 'prologue-next': if (event.detail < 2) nextFilmShot(); break
    case 'prologue-skip': finishFilm(); break
    case 'search': startWorld(); break
    case 'help': help(); break
    case 'settings': showSettings(); break
    case 'sound': {
      const on = !(settings.music || settings.effects)
      settings.music = settings.effects = on
      saveSettings(); adjust(); soundButton(); break
    }
    case 'full': {
      const promise = document.fullscreenElement ? document.exitFullscreen?.() : document.documentElement.requestFullscreen?.()
      if (!promise) toast('Полноэкранный режим недоступен в этом браузере.')
      else promise.catch(() => toast('Полноэкранный режим недоступен в этом браузере.'))
      break
    }
    case 'pause': pause(); break
    case 'close': hideDialog(); break
    case 'main': mainMenu(); break
    case 'interact': interact(); break
    case 'warm-done': warmDone(); break
    case 'warm-skip': warmDone(true); break
    case 'card-done': earnCard(); break
    case 'repeat': repeat(); break
    case 'mode': imageMode = argument; showCard(speechCard.index, speechCard.id, speechCard.review, true); break
    case 'assemble-crest': {
      if (!world || fragments() !== rounds.length || progress.won) break
      world.orbitCrest(1.9)
      arrive(0)
      showPuzzle(-1)
      break
    }
    case 'hint': usePuzzleHint(); break
    case 'map': showMap(); break
    case 'travel': travel(Number(argument)); break
    case 'board': {
      const index = world.room - 1
      const round = progress.rounds[index]
      if (round?.complete || round?.earned.length) {
        const id = nextCard(round)
        if (round.complete || id === undefined) showPuzzle(index)
        else showCard(index, id)
      } else if (world.room === 0 && fragments() === 5 && !progress.won) {
        if (world.nearest()?.type === 'final') showPuzzle(-1)
        else toast(actionsLabels.final[1])
      } else toast('Найди речевую карточку, чтобы получить деталь пазла.')
      break
    }
    case 'review-list': reviewList(); break
    case 'review-round': reviewList(Number(argument)); break
    case 'review': { const [index, id] = argument.split(',').map(Number); showCard(index, id, true); break }
    case 'review-back': reviewList(speechCard.index); break
    case 'confirm-reset': dialog('reset', 'Сбросить прогресс?', '<p>Все найденные карточки, детали и фрагменты будут удалены.</p>',
      button('Сбросить', 'reset', { type: 'primary' }) + button('Отмена', 'settings'), { glyph: 'repeat' }); break
    case 'reset': reset(); world?.sync(); scene = 'menu'; mainMenu(); break
    case 'replay': reset(); world?.sync(); scene = 'menu'; mainMenu(); startPrologue(); break
  }
})
document.addEventListener('change', event => {
  const key = event.target.dataset.setting
  if (!key) return
  settings[key] = event.target.type === 'checkbox' ? event.target.checked :
    key === 'count' || event.target.type === 'range' ? Number(event.target.value) : event.target.value
  if (key === 'count') applyCardCount()
  if (key === 'shuffle') {
    progress.rounds.forEach(round => { if (!round.earned.length) round.selection = [] })
    save()
  }
  if (key === 'skip' && settings.skip && progress.letter) { progress.ready = true; save() }
  if ((key === 'count' || key === 'shuffle') && world?.room > 0) prepareRound(world.room - 1)
  if (key === 'quality') world?.quality(settings.quality)
  world?.sync()
  saveSettings()
  updateHud(true)
  adjust()
  soundButton()
})
document.addEventListener('input', event => {
  const key = event.target.dataset.setting
  if (event.target.type !== 'range' || !key) return
  settings[key] = Number(event.target.value)
  event.target.nextElementSibling.textContent = `${event.target.value}%`
  adjust()
  saveSettings()
})
overlay.addEventListener('keydown', event => {
  if (event.key !== 'Tab') return
  const focusable = [...overlay.querySelectorAll('button,select,input,a[href],[tabindex="0"]')].filter(element => !element.disabled)
  if (!focusable.length) return
  if (event.shiftKey && (document.activeElement === overlay.firstElementChild || document.activeElement === focusable[0])) {
    event.preventDefault()
    focusable.at(-1).focus()
  } else if (!event.shiftKey && document.activeElement === focusable.at(-1)) {
    event.preventDefault()
    focusable[0].focus()
  }
})
addEventListener('pagehide', checkpoint)
prologueNext.addEventListener('keydown', event => {
  if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault()
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) checkpoint()
})
setInterval(() => {
  if (scene === 'game' && Date.now() - saveClock > 750) { saveClock = Date.now(); checkpoint() }
}, 850)
soundButton()
updateStart()
