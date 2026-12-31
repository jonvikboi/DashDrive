import { el, Interface } from './interface'
import { idle, type Simulation } from './sim'
import type { DriveView } from './render'
import type { Sound } from './sound'
import { WorldMap } from './map'
import { roadNames } from './route'

const held = [
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ShiftLeft',
  'ShiftRight',
  'Space',
  'KeyH',
  'KeyB',
]
const toggles = [
  'KeyG',
  'KeyX',
  'KeyJ',
  'KeyK',
  'KeyN',
  'KeyL',
  'KeyV',
  'KeyQ',
  'KeyE',
  'KeyM',
  'KeyO',
  'KeyC',
  'KeyZ',
  'KeyI',
  'KeyT',
  'KeyP',
  'KeyR',
  'Escape',
  'KeyF',
  'KeyU',
  'Slash',
]
const bindings = [
  'Space',
  'KeyR',
  'KeyL',
  'KeyC',
  'KeyQ',
  'KeyE',
  '',
  '',
  '',
  'Escape',
  'KeyH',
  'KeyB',
  'KeyI',
  'KeyV',
  'KeyZ',
  'KeyT',
]
export class Controls {
  pressed = new Set<string>()
  ui: Interface
  map: WorldMap
  paused = false
  gamepad = false
  private padButtons: boolean[] = []
  private viewChord = false
  private brakeTapAt = -1
  private pointer = new Map<number, string>()
  constructor(
    private s: Simulation,
    view: DriveView,
    private sound: Sound,
  ) {
    this.ui = new Interface(s, view, sound)
    this.map = new WorldMap(
      s,
      view,
      value => {
        this.releaseAll()
        this.paused = value
        if (value) this.sound.pause()
      },
      message => this.ui.notify(message),
    )
    const canvas = el('drive')
    canvas.addEventListener('pointerdown', e => {
      if (this.paused || !view.bobblehead || e.button !== 0) return
      const r = canvas.getBoundingClientRect()
      view.tapFigure(s, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height)
    })
    window.addEventListener('keydown', e => {
      if (this.map.key(e)) return
      if (e.altKey || e.ctrlKey || e.metaKey || (!held.includes(e.code) && !toggles.includes(e.code))) return
      if (!el('loading').matches('.open, .done') && !held.includes(e.code)) return
      if (this.paused && !['Escape', 'KeyP', 'Slash'].includes(e.code)) return
      e.preventDefault()
      if (e.repeat) return
      void sound.enable()
      if (held.includes(e.code)) {
        this.pressed.add(e.code)
        if (e.code === 'Space') this.brakeTapAt = s.time
        if (!s.ignition && (e.code === 'KeyW' || e.code === 'ArrowUp' || e.code.startsWith('Shift')))
          this.ui.notify('Press I to start the engine')
      } else if (e.code === 'KeyM' && s.route === 'island') this.map.open()
      else this.action(e.code)
    })
    window.addEventListener('keyup', e => this.pressed.delete(e.code))
    window.addEventListener('pointermove', e => {
      if (e.pointerType === 'mouse') this.ui.reveal()
    })
    document.addEventListener('pointerdown', e => {
      void sound.enable()
      if (!(e.target instanceof Element)) return
      const btn = e.target.closest<HTMLButtonElement>('[data-action]')
      const code = btn?.dataset.action
      if (!code || !btn || !held.includes(code) || this.paused) return
      e.preventDefault()
      btn.setPointerCapture(e.pointerId)
      this.pointer.set(e.pointerId, code)
      if (code === 'Space') this.brakeTapAt = s.time
      btn.classList.add('pressed')
    })
    const release = (e: PointerEvent) => {
      this.pointer.delete(e.pointerId)
      if (e.target instanceof HTMLElement) e.target.classList.remove('pressed')
    }
    document.addEventListener('pointerup', release)
    document.addEventListener('pointercancel', release)
    document.addEventListener('click', e => {
      if (!(e.target instanceof Element)) return
      const btn = e.target.closest<HTMLButtonElement>('[data-action]')
      if (btn) {
        this.action(btn.dataset.action!)
        btn.blur()
      }
    })
    el('menu').addEventListener('cancel', e => {
      e.preventDefault()
      this.pause(false)
    })
    el('reset').onclick = () => {
      this.action('KeyR')
      this.pause(false)
    }
    window.addEventListener('blur', () => this.loseFocus())
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.loseFocus()
    })
    window.addEventListener('resize', () => view.resize())
    document.addEventListener('contextmenu', e => e.preventDefault())
  }
  private releaseAll() {
    this.pressed.clear()
    this.s.nitro = 0
    this.brakeTapAt = -1
    this.pointer.clear()
    for (const b of document.querySelectorAll('.pressed')) b.classList.remove('pressed')
  }
  private loseFocus() {
    this.releaseAll()
    if (Math.abs(this.s.speed) > 0.01 || this.s.cruise) this.pause(true)
    if (document.hidden) this.sound.pause()
  }
  pause(value: boolean) {
    if (this.map.active || value === this.paused) return
    this.releaseAll()
    this.paused = value
    if (value) this.sound.pause()
    this.ui.showPause(value)
  }
  action(code: string) {
    const { s, ui } = this
    if (['Escape', 'KeyP', 'Slash'].includes(code)) {
      this.pause(!this.paused)
      return
    }
    if (this.paused && code !== 'KeyR') return
    switch (code) {
      case 'KeyX':
        ui.cycleDecor()
        break
      case 'KeyJ':
        s.police.toggle()
        ui.notify(s.police.active ? 'Police lights · ' + s.police.name : 'Police lights off')
        break
      case 'KeyK':
        s.police.cycle()
        ui.notify('Light pattern · ' + s.police.name)
        break
      case 'KeyN':
        if (!s.police.active) {
          ui.notify('Turn on the police lights first')
          break
        }
        s.police.toggleSiren()
        ui.notify(s.police.siren ? 'Siren on' : 'Siren off')
        break
      case 'KeyI':
        s.ignite()
        ui.notify(s.ignition ? 'Ignition on' : 'Ignition off')
        break
      case 'KeyL':
        s.lights = (s.lights + 1) % 3
        ui.notify(['Headlights off', 'Low beams', 'High beams'][s.lights])
        break
      case 'KeyQ':
        s.signal(-1)
        break
      case 'KeyE':
        s.signal(1)
        break
      case 'KeyV':
        s.signal(2)
        break
      case 'KeyC':
        if (!s.ignition) {
          s.ignite()
        }
        if (s.gear === -1 && s.speed < -0.3) {
          ui.notify('Stop before engaging cruise')
          return
        }
        s.holdSpeed()
        ui.notify(s.cruise ? 'Cruise · Auto steering · ' + s.cruiseKmh + ' km/h' : 'Cruise off')
        break
      case 'KeyR':
        s.recover()
        ui.notify('Back in lane')
        break
      case 'KeyT':
        ui.notify(s.skipTime())
        break
      case 'KeyG': {
        const next =
          s.route === 'trip'
            ? s.region === 'forest'
              ? 'canyon'
              : s.region === 'canyon'
                ? 'coast'
                : 'forest'
            : s.route === 'canyon'
              ? 'coast'
              : s.route === 'coast'
                ? 'forest'
                : s.route === 'forest'
                  ? 'island'
                  : 'trip'
        s.selectRoute(next)
        ui.notify(roadNames[s.route])
        break
      }
      case 'KeyZ':
        s.wipers = (s.wipers + 1) % 3
        ui.notify(['Wipers auto', 'Wipers on', 'Wipers off'][s.wipers])
        break
      case 'KeyO':
      case 'KeyM':
        if (!this.sound.available) {
          ui.notify('Audio unavailable')
          break
        }
        this.sound.silent = !this.sound.silent
        ui.refresh()
        ui.save()
        break
      case 'KeyF':
        void this.fullscreen()
        break
      case 'KeyU':
        ui.hidden = !ui.hidden
        el('hud').classList.toggle('clean', ui.hidden)
        break
    }
  }
  private async fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      this.ui.notify('Fullscreen is unavailable in this window')
    }
  }
  read() {
    const pad = navigator.getGamepads?.().find(Boolean)
    this.gamepad = !!pad
    const i = idle()
    if (this.map.active) return i
    if (pad) {
      const view = !!pad.buttons[8]?.pressed
      if (view && !this.padButtons[8]) this.viewChord = false
      if (!view && this.padButtons[8] && !this.viewChord) this.action('KeyJ')
      pad.buttons.forEach((b, k) => {
        if (b.pressed && !this.padButtons[k]) {
          void this.sound.enable()
          if (view && (k === 2 || k === 3 || k === 15)) {
            this.viewChord = true
            this.action(k === 2 ? 'KeyK' : k === 15 ? 'KeyG' : 'KeyN')
          } else if (bindings[k] && !held.includes(bindings[k])) this.action(bindings[k])
        }
        this.padButtons[k] = b.pressed
      })
      const x = pad.axes[0] ?? 0
      i.steer = Math.sign(x) * Math.pow(Math.max(0, (Math.abs(x) - 0.11) / 0.89), 1.3)
      // Idle analogue trigger noise should not cancel cruise control.
      i.gas = Math.max(0, ((pad.buttons[7]?.value || 0) - 0.035) / 0.965)
      i.brake = Math.max(0, ((pad.buttons[6]?.value || 0) - 0.035) / 0.965)
      i.handbrake = !!pad.buttons[0]?.pressed
      i.nitro = view && i.gas > 0.5
      if (i.nitro) this.viewChord = true
      i.horn = !!pad.buttons[10]?.pressed
      i.flash = !!pad.buttons[11]?.pressed
    } else {
      if (this.padButtons.length) this.padButtons = []
      i.steer = this.ui.tilt.read()
    }
    const has = (code: string) => {
      if (this.pressed.has(code)) return true
      for (const v of this.pointer.values()) if (code === v) return true
      return false
    }
    if (has('KeyW') || has('ArrowUp')) i.gas = 1
    if (has('KeyS') || has('ArrowDown')) i.brake = 1
    if (has('KeyA') || has('ArrowLeft')) i.steer = -1
    if (has('KeyD') || has('ArrowRight')) i.steer = 1
    i.nitro ||= has('ShiftLeft') || has('ShiftRight')
    i.horn ||= has('KeyH')
    // Key and pointer down/up can both arrive between two rendered frames.
    // Keep a short pull until at least one physics tick has consumed it.
    i.handbrake ||= has('Space') || this.brakeTapAt === this.s.time
    i.flash ||= has('KeyB')
    return i
  }
}
