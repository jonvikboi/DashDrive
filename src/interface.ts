import { icon } from './icons'
import { TiltSteering } from './tilt'
import { DECOR, decoration } from './decor'
import { PERIOD, type EventKind } from './sim'
import { gps, timestamp, roadNames, type Route } from './route'
import forestShot from './previews/forest.webp'
import canyonShot from './previews/canyon.webp'
import coastShot from './previews/coast.webp'
import type { Simulation } from './sim'
import type { Sound } from './sound'
import type { DriveView } from './render'

export function el<T extends HTMLElement = HTMLElement>(id: string) {
  return document.getElementById(id)! as T
}
const command = (key: string, label: string, glyph: string, style = '') =>
  '<button class="' +
  style +
  '" data-action="' +
  key +
  '" title="' +
  label +
  '" aria-label="' +
  label +
  '">' +
  icon(glyph) +
  '</button>'
const controls = [
  [
    ['Accelerate', 'W ↑'],
    ['Nitro (hold)', 'Shift'],
    ['Brake / reverse', 'S ↓'],
    ['Steer', 'A D ← →'],
    ['Handbrake / drift', 'Space'],
    ['Cruise with steering', 'C'],
    ['Return to lane', 'R'],
  ],
  [
    ['Ignition', 'I'],
    ['Cycle headlights', 'L'],
    ['Flash high beams', 'B'],
    ['Turn signals', 'Q E'],
    ['Hazard lights', 'V'],
    ['Horn', 'H'],
  ],
  [
    ['Wipers', 'Z'],
    ['Time of day', 'T'],
    ['Change road', 'G'],
    ['House decor', 'X'],
    ['Island map', 'M'],
    ['Sound', 'O'],
    ['Fullscreen', 'F'],
    ['Dashcam only', 'U'],
    ['Pause / resume', 'Esc'],
  ],
  [
    ['Police lights', 'J'],
    ['Light pattern', 'K'],
    ['Siren', 'N'],
  ],
]
const controller = [
  [
    ['Accelerate', 'RT'],
    ['Nitro (hold)', 'View RT'],
    ['Brake / reverse', 'LT'],
    ['Steer', 'LS'],
    ['Handbrake / drift', 'A'],
    ['Cruise with steering', 'Y'],
    ['Return to lane', 'B'],
  ],
  [
    ['Ignition', '↑'],
    ['Headlights', 'X'],
    ['Flash high beams', 'R3'],
    ['Turn signals', 'LB RB'],
    ['Hazard lights', '↓'],
    ['Horn', 'L3'],
  ],
  [
    ['Wipers', '←'],
    ['Time of day', '→'],
    ['Change road', 'View →'],
    ['Pause / resume', 'Start'],
  ],
  [
    ['Police lights', 'View'],
    ['Light pattern', 'View X'],
    ['Siren', 'View Y'],
  ],
]
const roadCards = [
  ['forest', forestShot, 'Wooded bends and cottages'],
  ['canyon', canyonShot, 'Red rock and long straights'],
  ['coast', coastShot, 'Beach houses and boats'],
] as const
const tabs = ['bindings', 'gamepad', 'roads', 'options']
function list(rows: string[][][]) {
  return rows
    .map(
      (group, i) =>
        '<section><h3>' +
        ['Driving', 'Vehicle', 'Dashcam', 'Emergency'][i] +
        '</h3>' +
        group
          .map(
            ([name, keys]) =>
              '<div class="row"><span>' +
              name +
              '</span><span class="keys">' +
              keys
                .split(' ')
                .map(k => '<kbd>' + k + '</kbd>')
                .join('') +
              '</span></div>',
          )
          .join('') +
        '</section>',
    )
    .join('')
}
const range = (key: string, label: string, min = 0, max = 100) =>
  '<label class="row range">' +
  label +
  '<input type="range" id="' +
  key +
  '" min="' +
  min +
  '" max="' +
  max +
  '"></label>'
const check = (key: string, label: string) =>
  '<label class="row">' + label + '<input type="checkbox" role="switch" id="' + key + '"></label>'
const traffic = (key: string, label: string) =>
  `<label class="row">${label}<select id="${key}">
    <option value="0">Off</option><option value="1">Light</option><option value="2">Normal</option><option value="3">Busy</option>
  </select></label>`
export class Interface {
  private toastUntil = 0
  private initial = true
  private tapped = false
  readonly tilt: TiltSteering
  private lastSecond = -1
  private lastNo = 0
  private lastTick = -1
  private lastSound = false
  private lastMode = ''
  private signalLost = false
  private lastHeading = ''
  private paused = false
  private pad = false
  hidden = false
  constructor(
    private s: Simulation,
    private view: DriveView,
    private sound: Sound,
  ) {
    el('hud').innerHTML = `
    <div class="recording"><i></i>REC<span id="timer">00:00:00</span></div>
    <nav id="tools" aria-label="Dashcam controls">
      <button data-action="Escape" class="controlKey" title="Controls and settings (Esc)">${icon('keyboard')}<span>Controls</span></button>
      ${command('KeyJ', 'Police lights (J)', 'lightbar', 'policeToggle')}
      ${command('KeyM', 'Mute (O)', 'sound')}
      ${command('KeyP', 'Pause (P)', 'pause')}
      ${command('KeyF', 'Fullscreen (F)', 'expand')}
      <div id="patrol" hidden>
        <button data-action="KeyK" title="Change light pattern (K)">${icon('pulse')}<span id="policePattern"></span></button>
        <button data-action="KeyN" title="Siren (N)" id="siren">${icon('horn')}Siren</button>
      </div>
    </nav>
    <div id="notice" role="status"></div>
    <div id="state"></div>
    <div id="touch">
      <div class="accessories">
        ${command('KeyI', 'Ignition', 'ignition')}${command('KeyL', 'Lights', 'lights')}
        ${command('KeyQ', 'Left signal', 'left')}${command('KeyV', 'Hazard lights', 'hazards')}${command('KeyE', 'Right signal', 'right')}
        ${command('KeyZ', 'Wipers', 'wipers')}${command('KeyH', 'Horn', 'horn')}${command('KeyC', 'Auto cruise', 'wheel')}
      </div>
      <div class="pads">
        <div class="steering">
          <button id="tilt" hidden>${icon('wheel')}<span></span></button>
          ${command('KeyA', 'Steer left', 'arrowL')}${command('KeyD', 'Steer right', 'arrowR')}
        </div>
        <div>${command('ShiftLeft', 'Nitro (hold)', 'nitro', 'nitro')}${command('Space', 'Handbrake', 'brake', 'hand')}${command('KeyS', 'Brake / reverse', 'brake')}${command('KeyW', 'Accelerate', 'gas')}</div>
      </div>
    </div>
    <footer id="stamp"><time id="date"></time><span id="speed">0km/h</span><span id="gps"></span></footer>
    `
    el('menu').innerHTML = `
      <header><div><div class="caption"><i></i> DashDrive</div><h1>Drive paused</h1></div><button aria-label="Resume drive" data-action="Escape" class="close">${icon('close')}</button></header>
      <div id="trip"></div>
      <div id="tabs">
        <button id="bindings" aria-pressed="true">${icon('keyboard')}Controls</button>
        <button id="gamepad" aria-pressed="false">${icon('pad')}Gamepad</button>
        <button id="roads" aria-pressed="false">${icon('roads')}Roads</button>
        <button id="options" aria-pressed="false">${icon('settings')}Settings</button>
      </div>
      <div class="pages">
        <div id="bindings-page" class="guide">${list(controls)}</div>
        <div id="gamepad-page" class="guide" hidden>${list(controller)}</div>
        <div id="roads-page" hidden>
          <button class="tour" data-road="island">
            ${icon('roads')}
            <span>Meridian Island<small>Free roam · Open the map with M or tap the minimap.</small></span>
            <span class="chosen">${icon('check')}</span>
          </button>
          <button class="tour" data-road="trip">
            ${icon('roads')}
            <span>Road trip<small>Drive through all three landscapes in a continuous loop.</small></span>
            <span class="chosen">${icon('check')}</span>
          </button>
          <div class="locations">
            ${roadCards.map(([route, image, copy]) => '<button data-road="' + route + '"><img alt="" width="480" height="270" src="' + image + '"><span class="chosen">' + icon('check') + '</span><span class="location">' + roadNames[route] + '<small>' + copy + '</small></span></button>').join('')}
          </div>
          <p id="route-info" aria-live="polite"></p>
        </div>
        <div id="options-page" hidden>
          <div class="periods">${PERIOD.map((name, i) => '<button data-period="' + i + '">' + icon(['moon', 'sun', 'cloud', 'sunset'][i]) + '<span>' + name + '</span></button>').join('')}</div>
          <div id="settings">
          <section>
            <label id="steeringRow" class="row">Mobile steering<select id="mobileSteering"><option value="1">Tilt</option><option value="0">Buttons</option></select></label>
            ${check('cycle', 'Automatic sky cycle')}
            ${traffic('traffic', 'Oncoming traffic')}${traffic('outbound', 'Same direction')}
            <label class="row">Handling<select id="handling"><option value="1">Arcade</option><option value="0">Classic</option></select></label>
            ${range('sensitivity', 'Steering response', 45, 155)}${check('shake', 'Camera motion')}
            <label class="row">House decor<select id="decor" title="Switch house decorations while driving with X">
              ${DECOR.map((name, i) => '<option value="' + i + '">' + name + '</option>').join('')}
            </select></label>
            <label class="row">Weather now<select id="weather">
              <option value="">Clear</option>
              <option>Rain shower</option>
              <option>Thunderstorm</option>
              <option>Fog bank</option>
            </select></label>
          </section>
          <section>
            <label class="row">Graphics<select id="graphics"><option value="-1">Automatic</option><option value="0">Performance</option><option value="1">Balanced</option><option value="2">High</option></select></label>
            ${range('cameraLook', 'Dashcam look')}${range('filter', 'VHS grain')}${range('motionBlur', '<span>Motion blur <small id="blurValue" aria-hidden="true"></small></span>')}${range('bloom', 'Bloom')}
            ${check('trafficStrobes', 'Emergency strobes')}
            <label class="row">Bobblehead<select id="bobblehead"><option value="2">Ghost</option><option value="3">Deadpool</option><option value="1">Raccoon</option><option value="0">Off</option></select></label>
            ${range('volume', 'Sound level')}${check('touchMode', 'Touch controls')}
          </section>
          </div>
        </div>
      </div>
      <div class="actions">
        <button id="reset">${icon('wheel')}Return to lane</button>
        <button id="resume" data-action="Escape">${icon('play')}Resume</button>
      </div>
    `
    for (const id of tabs) el(id).onclick = () => this.tab(id)
    for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-road]')) {
      btn.onclick = () => {
        s.selectRoute(btn.dataset.road as Route)
        this.showRoute()
      }
    }
    const input = (id: string) => el<HTMLInputElement>(id)
    const bind = (id: string, value: boolean | number, set: (v: any) => void) => {
      const control = input(id)
      if (typeof value === 'boolean') control.checked = value
      else control.value = String(value)
      control.oninput = () => {
        set(typeof value === 'boolean' ? control.checked : Number(control.value))
        this.save()
      }
    }
    let prefs: Record<string, number | boolean> = {}
    try {
      prefs =
        JSON.parse(
          localStorage.getItem('dashdrive.settings') ??
            localStorage.getItem('chilldrive.settings') ??
            localStorage.getItem('pine.pass.settings') ??
            '{}',
        ) ?? {}
    } catch {}
    if (!('bloom' in prefs) && prefs.filter === 78) delete prefs.filter
    const setting = (k: string, def: boolean | number, set: (v: any) => void) => {
      const val = typeof prefs[k] === typeof def ? prefs[k] : def
      set(val)
      bind(k, val, set)
    }
    const updateBlur = () => {
      const value = view.motion && view.motionBlur > 0 ? Math.round(100 * view.motionBlur) + '%' : 'Off'
      el('blurValue').textContent = value
      input('motionBlur').setAttribute('aria-valuetext', value)
    }
    setting('shake', true, b => {
      view.motion = b
      input('motionBlur').disabled = !b
      updateBlur()
    })
    setting('motionBlur', 45, n => {
      view.motionBlur = n / 100
      updateBlur()
    })
    input('motionBlur').title = 'High-speed exposure • 0 turns blur off. Requires Camera motion.'
    input('shake').title = 'Camera shake, rolling shutter and high-speed motion blur'
    input('cameraLook').title = 'Lens curvature, windshield tint and muted colors'
    input('handling').title =
      'Steer and hold the handbrake briefly to build a slide. Countersteer to catch it.'
    const tiltButton = el<HTMLButtonElement>('tilt')
    this.tilt = new TiltSteering(state => {
      tiltButton.hidden = state === 'buttons'
      tiltButton.classList.toggle('prompt', state === 'prompt')
      tiltButton.querySelector('span')!.textContent = state === 'prompt' ? 'Enable tilt' : 'Recenter'
      tiltButton.ariaLabel = tiltButton.title =
        state === 'prompt' ? 'Enable tilt steering' : 'Recenter tilt steering'
    })
    tiltButton.onclick = async () => {
      const notice = await this.tilt.tap()
      if (notice) this.notify(notice)
    }
    const mobile = matchMedia('(pointer:coarse)').matches
    setting('mobileSteering', Number(mobile), n => this.updateTilt(n))
    setting('touchMode', mobile, b => (this.touch = b))
    document.addEventListener('visibilitychange', () => this.updateTilt())
    setting('traffic', 2, n => (s.traffic.density = n))
    setting('outbound', 2, n => (s.outbound.density = n))
    setting('trafficStrobes', true, b => (view.trafficStrobes = b))
    input('trafficStrobes').title = 'Flashing lights on police cars and ambulances in traffic'
    const theme = new URLSearchParams(location.search).get('decor')?.toLowerCase()
    prefs.decor = decoration(DECOR.some(name => name.toLowerCase() === theme) ? theme : prefs.decor)
    setting('decor', 0, n => (view.decor = decoration(n)))
    if (prefs.bobblehead === false) prefs.bobblehead = 0
    if (![0, 1, 2, 3].includes(Number(prefs.bobblehead))) delete prefs.bobblehead
    setting('bobblehead', 2, n => (view.bobblehead = n))
    input('bobblehead').title = 'Tap the figure on the dashboard to test its springs'
    setting('handling', 1, n => (s.arcade = n === 1))
    setting('sensitivity', 100, n => (s.sensitivity = n / 100))
    setting('graphics', -1, n => {
      view.quality = n
      view.resize()
    })
    setting('bloom', 64, n => (view.bloomAmount = n / 100))
    input('bloom').title = 'Control the glow around headlights and bright details on the island map'
    setting('cameraLook', 78, n => (view.cameraLook = n / 100))
    setting('filter', 23, n => (view.filter = n / 100))
    setting('volume', 36, n => {
      sound.silent = n === 0
      sound.level = n / 100
    })
    bind('cycle', true, b => (s.cycle = b))
    input('weather').onchange = () => {
      const kind = input('weather').value as EventKind
      if (kind) s.events.preview(s.s, kind)
      else s.events.clear()
    }
    for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-period]'))
      btn.onclick = () => {
        s.setPeriod(Number(btn.dataset.period))
        this.showPeriod()
      }
    document.addEventListener('fullscreenchange', () => {
      const btn = document.querySelector<HTMLButtonElement>('[data-action="KeyF"]')!
      const active = !!document.fullscreenElement
      btn.innerHTML = icon(active ? 'contract' : 'expand')
      btn.ariaLabel = btn.title = active ? 'Exit fullscreen (F)' : 'Fullscreen (F)'
    })
    el('timer').textContent = '00:00:00'
    this.refresh()
  }
  cycleDecor() {
    const control = el<HTMLSelectElement>('decor')
    control.selectedIndex = (control.selectedIndex + 1) % DECOR.length
    control.dispatchEvent(new Event('input'))
    this.notify('House decor · ' + DECOR[this.view.decor])
  }
  save() {
    const vals: Record<string, string | number | boolean> = {}
    for (const control of document.querySelectorAll<HTMLInputElement>('#settings input,#settings select')) {
      if (control.id !== 'cycle' && control.id !== 'weather')
        vals[control.id] = control.type === 'checkbox' ? control.checked : Number(control.value)
    }
    try {
      localStorage.setItem('dashdrive.settings', JSON.stringify(vals))
    } catch {}
  }
  private set touch(value: boolean) {
    document.body.classList.toggle('touch', value)
    this.view.touch = value
    this.tapped = value
    el('steeringRow').hidden = !value
    this.updateTilt()
  }
  private updateTilt(mode = Number(el<HTMLSelectElement>('mobileSteering').value)) {
    this.tilt.enable(this.tapped && mode === 1 && !this.paused && !document.hidden)
  }
  refresh() {
    const btn = document.querySelector<HTMLButtonElement>('[data-action="KeyM"]')!
    btn.innerHTML = icon(this.sound.silent ? 'mute' : 'sound')
    btn.ariaLabel = btn.title = this.sound.silent ? 'Enable sound (O)' : 'Mute (O)'
    el<HTMLInputElement>('volume').value = String(this.sound.silent ? 0 : this.sound.level * 100)
    this.lastSound = this.sound.silent
  }
  private tab(target: string) {
    for (const id of tabs) {
      el(id).setAttribute('aria-pressed', String(id === target))
      el(id + '-page').hidden = id !== target
    }
    document.querySelector('.pages')!.scrollTop = 0
  }
  private showRoute() {
    for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-road]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.road === this.s.route))
    }
    el('route-info').textContent =
      this.s.route === 'trip'
        ? 'Now driving through ' + roadNames[this.s.region] + ' · Select a road to stay in one landscape.'
        : this.s.route === 'island'
          ? 'Explore side streets, dirt tracks and beaches. Set a waypoint or teleport on the map.'
          : roadNames[this.s.route] + ' selected · This road continues indefinitely.'
  }
  private showPeriod() {
    const period = this.s.period
    for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-period]')) {
      btn.setAttribute('aria-pressed', String(Number(btn.dataset.period) === period))
    }
  }
  showPause(value: boolean) {
    this.paused = value
    this.updateTilt()
    document.body.classList.toggle('paused', value)
    if (value) {
      this.showPeriod()
      this.showRoute()
      const weather = el<HTMLSelectElement>('weather')
      weather.value = this.s.events.kind ?? ''
      if (weather.selectedIndex < 0) weather.selectedIndex = 0
      this.tab(this.pad ? 'gamepad' : this.tapped ? 'options' : 'bindings')
      el('trip').textContent =
        (this.s.distance / 1000).toFixed(2) +
        ' km driven   ·   ' +
        this.s.peak +
        ' km/h peak   ·   ' +
        el('timer').textContent +
        (this.s.outbound.overtakes
          ? '   ·   ' + this.s.outbound.overtakes + (this.s.outbound.overtakes === 1 ? ' pass' : ' passes')
          : '')
      el<HTMLDialogElement>('menu').showModal()
      el('resume').focus({ preventScroll: true })
    } else {
      el<HTMLDialogElement>('menu').close()
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      this.reveal()
    }
  }
  private hideTimer = 0
  reveal() {
    document.body.classList.remove('driving')
    clearTimeout(this.hideTimer)
    if (!this.initial && !this.paused && !this.tapped) {
      this.hideTimer = window.setTimeout(() => document.body.classList.add('driving'), 2450)
    }
  }
  notify(label: string) {
    this.toastUntil = this.s.time + 1.8
    el('notice').textContent = label
    el('notice').classList.add('shown')
  }
  update(pad = false) {
    const s = this.s
    this.pad = pad
    if (this.signalLost !== s.signalLost) {
      this.signalLost = s.signalLost
      el('hud').classList.toggle('signal-lost', s.signalLost)
    }
    if (this.initial && s.distance > 1) {
      this.initial = false
      this.reveal()
    }
    const t = Math.floor(Date.now() / 1000)
    const sec = Math.floor(s.time)
    if (t !== this.lastSecond) {
      this.lastSecond = t
      el('date').textContent = timestamp(new Date())
    }
    if (sec !== this.lastTick) {
      this.lastTick = sec
      el('timer').textContent = [Math.floor(sec / 3600), Math.floor(sec / 60) % 60, sec % 60]
        .map(k => String(k).padStart(2, '0'))
        .join(':')
    }
    if (s.kmh !== this.lastNo) {
      this.lastNo = s.kmh
      el('speed').textContent = s.kmh + 'km/h'
    }
    const loc = gps(s.pos)
    if (loc !== this.lastHeading) {
      this.lastHeading = loc
      el('gps').textContent = loc
    }
    if (this.lastSound !== this.sound.silent) this.refresh()
    if (this.toastUntil > 0 && this.toastUntil < s.time) {
      this.toastUntil = 0
      el('notice').classList.remove('shown')
    }
    const mode = [
      s.indicators,
      +s.blinking,
      +s.cruise,
      +s.ignition,
      +s.handbrake,
      +s.boosting,
      +s.drifting,
      +s.police.active,
      s.police.pattern,
      +s.police.siren,
      +(s.gear < 0),
      +this.paused,
    ].join('/')
    if (mode !== this.lastMode) {
      this.lastMode = mode
      document.body.classList.toggle('patrolling', s.police.active)
      document.querySelector('.policeToggle')!.setAttribute('aria-pressed', String(s.police.active))
      el('patrol').hidden = !s.police.active
      el('policePattern').textContent = s.police.name
      el('siren').setAttribute('aria-pressed', String(s.police.siren))
      for (const [key, direction] of [
        ['KeyQ', -1],
        ['KeyE', 1],
        ['KeyV', 2],
      ] as const) {
        const button = document.querySelector<HTMLButtonElement>('.accessories [data-action="' + key + '"]')!
        button.setAttribute('aria-pressed', String(s.indicators === direction))
        button.classList.toggle('flashing', s.indicators === direction && s.blinking)
      }
      const indicators = (
        s.indicators === 2
          ? [icon('left'), icon('right')]
          : s.indicators
            ? [icon(s.indicators === 1 ? 'right' : 'left')]
            : []
      ).join('')
      const labels = !s.ignition
        ? 'Engine off' + (this.tapped ? '' : ' · I to start')
        : s.boosting
          ? '<span class="boosting">' + icon('nitro') + 'NITRO</span>'
          : s.drifting
            ? 'Drift'
            : s.handbrake
              ? 'Handbrake'
              : s.gear < 0
                ? 'Reverse'
                : s.cruise
                  ? 'Cruise · ' + s.cruiseKmh + ' km/h'
                  : ''
      el('state').innerHTML =
        '<span class="indicators ' + (s.blinking ? 'on' : '') + '">' + indicators + '</span>' + labels
    }
  }
}
