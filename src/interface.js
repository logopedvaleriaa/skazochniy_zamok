const paths = {
  castle: 'M3 21V8h4v3h3V4h4v7h3V8h4v13H3Zm7 0v-4a2 2 0 0 1 4 0v4',
  music: 'M4 10v4h4l5 4V6l-5 4H4Zm12-1a4 4 0 0 1 0 6m2-9a8 8 0 0 1 0 12',
  mute: 'M3 10v4h4l5 4V6l-5 4H3Zm13 0 5 5m0-5-5 5',
  settings: 'M9.7 3h4.6l.6 2.4 2 .9 2.2-.9 2.3 4-1.7 1.5v2.2l1.7 1.5-2.3 4-2.2-.9-2 .9-.6 2.4H9.7l-.6-2.4-2-.9-2.2.9-2.3-4 1.7-1.5v-2.2L2.6 9.4l2.3-4 2.2.9 2-.9L9.7 3Zm2.3 6a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  book: 'M12 6a8 8 0 0 0-9-2v14a8 8 0 0 1 9 2 8 8 0 0 1 9-2V4a8 8 0 0 0-9 2Zm0 0v14',
  map: 'm3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2V5Zm6-2v16m6-14v16',
  shield: 'M12 22c-5-2.6-8-5.9-8-11.4V5l8-3 8 3v5.6C20 16.1 17 19.4 12 22Z',
  play: 'm8 5 12 7-12 7V5Z',
  pause: 'M9 5H6v14h3V5Zm9 0h-3v14h3V5Z',
  sparkle: 'M12 1c.6 7 3.6 10.4 11 11-7.4.6-10.4 4-11 11C11.4 16 8.4 12.6 1 12 8.4 11.4 11.4 8 12 1Z',
  close: 'm6 6 12 12M18 6 6 18',
  full: 'M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6',
  external: 'M13 5h6v6m0-6-8 8m6 0v6H5V7h6',
  pin: 'M19 10c0 5-7 11-7 11s-7-6-7-11a7 7 0 1 1 14 0Zm-7-2.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5Z',
  check: 'm4 12 5 5L20 6',
  repeat: 'M4 11a8 8 0 1 1 2.4 6.7M4 4v7h7',
  lock: 'M7 10V7a5 5 0 0 1 10 0v3m-12 0h14v11H5z',
  puzzle: 'M9 3H4v6c1.3-.6 4-.8 4 2.1 0 2.7-2.7 2.7-4 2.1V20h6c-.6-1.2-.6-3.6 2-3.6s2.6 2.4 2 3.6h6v-6.7c-1.2.7-3.7.5-3.7-2 0-2.6 2.5-2.8 3.7-2V3h-5c.5 1.2.3 3.8-3 3.8S8.5 4.2 9 3Z',
  star: 'm12 2 3 6.3 7 .9-5.1 5 1.3 7-6.2-3.3-6.2 3.3 1.2-7-5-5 7-.9L12 2Z',
}
export const icon = (name, size = 23) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`
export const button = (text, action, { type = 'secondary', glyph = '', compact = false } = {}) =>
  `<button class="btn ${type}${compact ? ' compact' : ''}" data-action="${action}">${glyph ? icon(glyph, 19) : ''}<span>${text}</span></button>`
export const iconButton = (name, action, label) => `<button class="icon-btn" data-action="${action}" aria-label="${label}" title="${label}">${icon(name)}</button>`
export const esc = text => String(text).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])
export const moreGamesLink = () => `<a class="more-games" href="https://logopedvaleriaa.github.io/logoped_valeria/" target="_blank" rel="noopener noreferrer" tabindex="0">Больше игр ${icon('external', 16)}</a>`

export function shell(app, art) {
  app.innerHTML = `
    <main id="menu" class="menu" aria-labelledby="game-title" style="--cover: url('${art}')">
      <div class="menu-background"></div><div class="cover-shade"></div>
      <div class="fireflies" aria-hidden="true">${Array.from({ length: 20 }, (_, i) => `<i style="--x:${(i * 43 + 11) % 96 + 2}%;--y:${(i * 37 + 31) % 77 + 17}%;--d:${i * -.83}s;--n:${i % 3 + 2}px"></i>`).join('')}</div>
      <header class="menu-top">
        <div class="brand"><span class="brand-icon">${icon('castle', 25)}</span><span>Замок Арчи</span></div>
        <div class="top-actions">
          ${iconButton('music', 'sound', 'Выключить звук')}
          ${iconButton('settings', 'settings', 'Настройки логопеда')}
          ${iconButton('full', 'full', 'Полноэкранный режим')}
        </div>
      </header>
      <section class="title-block">
        <div class="eyebrow"><i></i><span>Сказочное приключение</span><i></i></div>
        <h1 id="game-title"><span>Арчи</span><span class="subtitle">и тайна<br>сказочного замка</span></h1>
        <div class="divider" aria-hidden="true">${icon('sparkle', 13)}</div>
        <p>Исследуй замок, собирай пазлы и помоги Арчи вернуть волшебство.</p>
        <div class="menu-actions">
          ${button('Начать приключение', 'start', { type: 'primary', glyph: 'play' })}
          ${button('Как играть', 'help', { type: 'glass', glyph: 'book' })}
          <button class="prologue-link" data-action="prologue">${icon('play', 17)}<span>Предыстория</span></button>
        </div>
      </section>
      <footer class="menu-footer"><span>Логопед <b>|</b> Валерия Выстороп</span>${moreGamesLink()}</footer>
    </main>
    <main id="game" class="game" aria-label="Замок Арчи" hidden>
      <canvas id="world" aria-label="Трёхмерный замок"></canvas>
      <div class="game-shade"></div>
      <header class="hud">
        <div class="room-tag"><span class="brand-icon">${icon('castle', 25)}</span><div><span>Вы находитесь здесь</span><strong id="room-name"></strong></div></div>
        <div class="fragment-hud" id="fragment-hud" aria-label="Фрагменты герба"></div>
        <div class="hud-actions">${iconButton('map', 'map', 'Карта замка')}${iconButton('puzzle', 'board', 'Открыть пазл')}${iconButton('pause', 'pause', 'Пауза')}</div>
      </header>
      <div class="objective" id="objective" aria-live="polite"></div>
      <div id="beacon" class="beacon" hidden><span>${icon('pin', 21)}</span><div class="beacon-arrow"></div></div>
      <div class="joystick" id="joystick" aria-label="Джойстик" hidden><span></span></div>
      <button class="btn primary interaction" data-action="interact" id="interaction" hidden></button>
      <div class="controls-note">WASD / стрелки <i></i> Перемещение <i></i> E <i></i> Взаимодействие</div>
      <div class="prologue-controls" id="prologue-controls" aria-label="Управление мультфильмом" hidden>
        ${button('Пропустить', 'prologue-skip', { type: 'glass', compact: true })}
      </div>
      <div class="film-fade" id="film-fade" aria-hidden="true" hidden></div>
      <div class="cinematic-caption prologue-panel" id="prologue-panel" hidden>
        <p id="prologue-text" aria-live="polite"></p>
        ${button('Дальше', 'prologue-next', { type: 'primary', glyph: 'check' })}
      </div>
    </main>
    <div id="overlay" class="overlay" hidden></div>
    <div id="toast" class="toast" role="status" hidden></div>`
}

export function badge(index, earned = false) {
  return `<span class="fragment ${earned ? 'obtained' : ''} f${index}" aria-label="Фрагмент ${index + 1}${earned ? ' получен' : ''}">${icon('shield', 26)}${icon('sparkle', 11)}</span>`
}
