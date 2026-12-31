import type { MapCamera as Camera } from './map-flight'
import './map.css'
import { distance, district, island, landmarks, wrapAngle, type Place } from './island'
import { clamp, smooth } from './route'
import type { Simulation } from './sim'
import type { DriveView } from './render'

const glyph = (path: string) =>
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
  path +
  '"/></svg>'
const pin = glyph('M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z')
const flash = glyph('M13 2 4 14h7l-1 8 10-13h-7l1-7Z')
const cross = glyph('M6 6l12 12M6 18 18 6')
const frame = glyph('M9 3H3v6m12-6h6v6M9 21H3v-6m12 6h6v-6')
const target = glyph('M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM12 1v5m0 12v5M1 12h5m12 0h5M12 11v2')
const units = (m: number) => (m < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(2) + ' km')
const length = (points: Place[]) =>
  points.reduce((sum, p, i) => (i ? sum + distance(points[i - 1], p) : 0), 0)
const at = (x: number, z: number) => ({ x, z })

const panel = `
  <canvas id="survey" aria-label="Island map. Select a destination, or use arrow keys and Enter." tabindex="0"></canvas>
  <header class="map-header">
    <div><div class="map-brand"><b></b> DASHDRIVE <span>/</span> WORLD MAP</div><h2>Meridian Island</h2></div>
    <button id="map-resume" title="Back to drive (M or Esc)">${glyph('M20 12H4m7-7-7 7 7 7')} Back to drive <kbd>Esc</kbd></button>
  </header>
  <div class="map-rail">
    <div class="map-north">N<svg viewBox="0 0 20 24"><path fill="#fff" d="M10 0 1 23l9-5 9 5Z"/><path fill="#91acc5" d="M10 0v18l9 5Z"/></svg></div>
    <div class="map-stack">
    <button id="map-plus" aria-label="Zoom in" title="Zoom in (+)">${glyph('M5 12h14M12 5v14')}</button>
    <button id="map-minus" aria-label="Zoom out" title="Zoom out (-)">${glyph('M5 12h14')}</button>
    </div>
    <button id="map-locate" aria-label="Center on car" title="Center on car (Home)">${target}</button>
    <button id="map-fit" aria-label="View whole island" title="View whole island (0)">${frame}</button>
  </div>
  <div id="map-message" role="status" hidden></div>
  <div class="map-key">
    <div><span class="road-sample"></span>Paved<span class="trail-sample"></span>Dirt trail</div>
    <div id="map-scale"></div>
  </div>
  <div id="map-hint">${pin} Select a destination <span>·</span> <small>Drag to pan</small></div>
  <section id="destination" hidden aria-live="polite">
    <button id="map-deselect" aria-label="Deselect point" title="Deselect point">${cross}</button>
    <div id="map-kicker"></div>
    <h3 id="map-place"></h3>
    <div id="map-details"></div>
    <div class="map-actions"><button id="map-set"></button><button id="map-teleport">${flash} Teleport</button></div>
  </section>
`

type Phase = 'drive' | 'rising' | 'map' | 'landing'

export class WorldMap {
  private root = document.createElement('section')
  private mini = document.createElement('button')
  private repaint = false
  private canvas: HTMLCanvasElement
  private radar: HTMLCanvasElement
  private camera: Camera = { focus: at(0, 0), scale: 1 }
  private phase: Phase = 'drive'
  private start = 0
  private dirty = true
  private overlayDirty = false
  private appearances = new Map<string | number, number>()
  private reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  private selected?: Place
  private waypoint?: Place
  private preview: Place[] = []
  private path: Place[] = []
  private meters = 0
  private position = at(Infinity, Infinity)
  private lastDraw = -1
  private lastBearing = -1
  private hands = new Map<number, Place>()
  private origin?: Place
  private keyAim = false
  private messageTimer = 0
  private labelHits: { point: Place; x: number; y: number; width: number }[] = []
  private get<T extends HTMLElement = HTMLElement>(id: string) {
    return document.getElementById(id) as T
  }
  constructor(
    private sim: Simulation,
    private view: DriveView,
    private freeze: (value: boolean) => void,
    private notify: (msg: string) => void,
  ) {
    this.root.id = 'world-map'
    this.root.hidden = true
    this.root.setAttribute('role', 'dialog')
    this.root.setAttribute('aria-modal', 'true')
    this.root.setAttribute('aria-label', 'Meridian Island map')
    this.root.innerHTML = panel
    document.body.append(this.root)
    this.mini.id = 'mini-map'
    this.mini.title = 'Island map (M)'
    this.mini.setAttribute('aria-label', 'Open island map')
    this.mini.innerHTML = '<canvas></canvas><span class="mini-key">M</span><span id="nav-cue" hidden></span>'
    this.get('hud').append(this.mini)
    this.mini.hidden = sim.route !== 'island'
    this.canvas = this.get('survey')
    this.radar = this.mini.querySelector('canvas')!
    this.radar.width = this.radar.height = 320

    this.mini.onclick = () => this.open()
    this.get('map-resume').onclick = () => this.close()
    this.get('map-plus').onclick = () => this.zoom(1.45)
    this.get('map-minus').onclick = () => this.zoom(1 / 1.45)
    this.get('map-fit').onclick = () => this.fit()
    this.get('map-locate').onclick = () => {
      this.camera.focus = at(sim.pos.x, sim.pos.z)
      this.camera.scale = Math.max(this.camera.scale, this.minimum * 2.6)
      this.dirty = true
    }
    this.get('map-set').onclick = () => this.setWaypoint()
    this.get('map-teleport').onclick = () => this.close(true)
    this.get('map-deselect').onclick = () => this.choose()
    this.gestures()
    window.addEventListener('resize', () => {
      if (this.active) this.fit()
    })
  }
  get active() {
    return this.phase !== 'drive'
  }
  get needsDraw() {
    return this.repaint
  }
  get showing() {
    return this.phase === 'map'
  }
  private get minimum() {
    return Math.min(innerWidth / (innerWidth < 640 ? 2020 : 2120), innerHeight / 1730)
  }
  private fit() {
    this.camera = { focus: at(0, 0), scale: this.minimum }
    this.keyAim = false
    this.dirty = true
  }
  private limit() {
    const c = this.camera
    c.focus = at(clamp(c.focus.x, -890, 890), clamp(c.focus.z, -725, 725))
    this.dirty = true
  }
  private mapToWorld(p: Place) {
    const { focus, scale } = this.camera
    return at(focus.x + (p.x - innerWidth / 2) / scale, focus.z + (p.z - innerHeight / 2) / scale)
  }
  private zoom(factor: number, p = at(innerWidth / 2, innerHeight / 2)) {
    const anchor = this.mapToWorld(p)
    const c = this.camera
    c.scale = clamp(c.scale * factor, this.minimum, Math.max(7.5, this.minimum * 12))
    const after = this.mapToWorld(p)
    c.focus = at(c.focus.x + anchor.x - after.x, c.focus.z + anchor.z - after.z)
    this.limit()
  }
  private gestures() {
    const el = this.canvas
    el.onwheel = e => {
      e.preventDefault()
      if (this.showing) this.zoom(Math.exp(-clamp(e.deltaY, -220, 220) * 0.002), at(e.clientX, e.clientY))
    }
    el.onpointerdown = e => {
      if (!this.showing || e.button !== 0) return
      this.keyAim = false
      el.setPointerCapture(e.pointerId)
      const p = at(e.clientX, e.clientY)
      this.hands.set(e.pointerId, p)
      this.origin = this.hands.size === 1 ? p : undefined
    }
    el.onpointermove = e => {
      const last = this.hands.get(e.pointerId)
      if (!last || !this.showing) return
      const cur = at(e.clientX, e.clientY),
        c = this.camera
      if (this.origin && distance(cur, this.origin) > 5) this.origin = undefined
      const other = [...this.hands.entries()].find(([id]) => id !== e.pointerId)?.[1]
      if (other) this.zoom(distance(cur, other) / Math.max(1, distance(last, other)), other)
      else c.focus = at(c.focus.x + (last.x - cur.x) / c.scale, c.focus.z + (last.z - cur.z) / c.scale)
      this.hands.set(e.pointerId, cur)
      this.limit()
    }
    el.onpointercancel = e => {
      this.hands.delete(e.pointerId)
      this.origin = undefined
    }
    el.onpointerup = e => {
      this.hands.delete(e.pointerId)
      if (!this.showing || !this.origin) return
      this.origin = undefined
      const label = this.labelHits.find(
        l => Math.abs(l.x - e.clientX) < l.width / 2 && Math.abs(l.y - e.clientY) < 12,
      )
      this.choose(label?.point ?? this.mapToWorld(at(e.clientX, e.clientY)))
    }
  }
  key(e: KeyboardEvent) {
    if (!this.active) return false
    if (e.code === 'Tab') {
      const items = [this.canvas, ...this.root.querySelectorAll<HTMLButtonElement>('button')].filter(
        el => el.offsetWidth,
      )
      const index = items.findIndex(item => item === document.activeElement)
      items[(index + items.length + (e.shiftKey ? -1 : 1)) % items.length]?.focus()
      e.preventDefault()
      return true
    }
    if ((e.code === 'Enter' || e.code === 'Space') && e.target instanceof HTMLButtonElement) return true
    e.preventDefault()
    if (!this.showing) return true
    if (['KeyM', 'Escape', 'KeyP'].includes(e.code) && !e.repeat) this.close()
    else if (e.code === 'Equal' || e.code === 'NumpadAdd') this.zoom(1.2)
    else if (e.code === 'Minus' || e.code === 'NumpadSubtract') this.zoom(1 / 1.2)
    else if (e.code === 'Digit0') this.fit()
    else if (e.code === 'Home') this.get('map-locate').click()
    else if (e.code === 'Enter') this.choose(this.camera.focus)
    else if (e.code.startsWith('Arrow')) {
      const d = 29 / this.camera.scale,
        f = this.camera.focus
      this.keyAim = true
      f.x += d * (+(e.code === 'ArrowRight') - +(e.code === 'ArrowLeft'))
      f.z += d * (+(e.code === 'ArrowDown') - +(e.code === 'ArrowUp'))
      this.limit()
    }
    return true
  }
  open() {
    if (this.active || this.sim.route !== 'island' || this.get<HTMLDialogElement>('menu').open) return
    this.freeze(true)
    this.phase = 'rising'
    this.appearances.clear()
    this.start = performance.now()
    this.fit()
    this.root.hidden = false
    this.root.classList.remove('ready')
    this.get('hud').inert = true
    document.body.classList.add('mapping')
    this.get('map-message').hidden = true
    this.choose(this.waypoint)
    this.tick(this.start)
  }
  private close(teleport = false) {
    if (!this.showing) return
    if (teleport) {
      if (!this.selected || !this.sim.teleport(this.selected)) return
      this.waypoint = undefined
      this.path = []
      this.position = at(Infinity, Infinity)
      this.get('nav-cue').hidden = true
    }
    this.hands.clear()
    this.origin = undefined
    this.keyAim = false
    this.root.classList.remove('ready')
    this.phase = 'landing'
    this.start = performance.now()
  }
  private message(copy: string) {
    const m = this.get('map-message')
    m.textContent = copy
    m.hidden = false
    clearTimeout(this.messageTimer)
    this.messageTimer = window.setTimeout(() => (m.hidden = true), 2200)
  }
  private choose(p?: Place) {
    this.overlayDirty = true
    this.get('map-message').hidden = true
    const point = p ? island().destination(p) : undefined
    if (p && !point) {
      this.choose()
      this.message('Choose a point on dry land')
      return
    }
    if (point && (!this.selected || distance(point, this.selected) > 0.01)) this.appearances.delete('target')
    this.selected = point ?? undefined
    const card = this.get('destination')
    card.hidden = !point
    const x = point ? (point.x - this.camera.focus.x) * this.camera.scale + innerWidth * 0.5 : 0
    card.classList.toggle('opposite', innerHeight > 550 ? x > innerWidth - 430 : x < 350)
    this.get('map-hint').hidden = !!point
    this.preview = []
    if (!point) return
    const active = this.waypoint && distance(point, this.waypoint) < 1
    const w = island(),
      surface = w.surface(point)
    this.preview = w.route(this.sim.pos, point)
    this.get('map-place').textContent = district(point)
    this.get('map-kicker').textContent = active ? 'Active waypoint' : 'Selected destination'
    this.get('map-details').textContent =
      units(length(this.preview)) +
      ' by route   ·   ' +
      surface.name +
      '   ·   ' +
      Math.round(w.height(point)) +
      ' m elev.'
    this.get('map-set').innerHTML = active ? cross + ' Clear waypoint' : pin + ' Set waypoint'
    if (p && distance(point, p) > 1) this.message('Moved pin to the nearest clear ground')
  }
  private setWaypoint() {
    if (!this.selected) return
    if (this.waypoint && distance(this.selected, this.waypoint) < 1) {
      this.waypoint = undefined
      this.path = []
      this.get('nav-cue').hidden = true
      this.choose()
      return
    }
    this.waypoint = this.selected
    this.route()
    this.choose(this.waypoint)
    this.message('Waypoint set')
  }
  private route() {
    if (!this.waypoint) return
    this.position = at(this.sim.pos.x, this.sim.pos.z)
    this.path = island().route(this.position, this.waypoint)
    this.meters = length(this.path)
  }
  private guide(now: number) {
    const p = this.sim.pos
    if (this.waypoint && distance(p, this.waypoint) < 10) {
      this.notify('Arrived · ' + district(this.waypoint))
      this.waypoint = undefined
      this.path = []
      this.get('nav-cue').hidden = true
    }
    if (this.waypoint && distance(p, this.position) > 6) this.route()
    if (now - this.lastDraw < 68 && this.lastDraw >= 0) return
    const yaw = this.sim.bearing
    if (this.lastDraw >= 0 && distance(p, this.previous) < 0.15 && Math.abs(this.lastBearing - yaw) < 0.005)
      return
    this.lastDraw = now
    this.lastBearing = yaw
    this.previous = at(p.x, p.z)
    const zoom = clamp(1.07 - this.sim.kmh * 0.0021, 0.54, 1.07)
    this.paint(this.radar, { focus: p, scale: zoom }, true)
    if (!this.waypoint) return
    const cue = this.get('nav-cue')
    let aim = this.waypoint
    for (const q of this.path)
      if (distance(q, p) > 24 + Math.abs(this.sim.speed) * 0.55) {
        aim = q
        break
      }
    const angle = wrapAngle(Math.atan2(aim.x - p.x, p.z - aim.z) - yaw)
    cue.hidden = false
    const arrow = Math.abs(angle) > 2.52 ? '↶' : Math.abs(angle) < 0.26 ? '↑' : angle > 0 ? '↗' : '↖'
    cue.textContent = arrow + ' ' + units(Math.max(0, this.meters - distance(p, this.position)))
  }
  private previous = at(Infinity, Infinity)
  tick(now: number) {
    if (!this.active) {
      this.mini.hidden = this.sim.route !== 'island'
      if (!this.mini.hidden) this.guide(now)
      return
    }
    // The navigation graphics animate independently of the 3D world.
    if (this.showing) {
      this.repaint = this.dirty
      if (this.dirty) this.view.flight = { ...this.camera, progress: 1 }
      if (this.dirty || this.overlayDirty) this.paint(this.canvas, this.camera, false, now)
      this.dirty = false
      return
    }
    const up = this.phase === 'rising'
    const duration = this.view.motion ? (up ? 1700 : 1550) : 320
    const t = clamp((now - this.start) / duration)
    this.repaint = true
    this.view.flight = { ...this.camera, progress: up ? t : 1 - t }
    if (t < 1) return
    if (up) {
      this.phase = 'map'
      this.paint(this.canvas, this.camera, false, now)
      this.root.classList.add('ready')
      this.canvas.focus({ preventScroll: true })
      this.dirty = false
    } else {
      this.phase = 'drive'
      this.view.flight = null
      this.root.hidden = true
      this.get('hud').inert = false
      document.body.classList.remove('mapping')
      this.freeze(false)
      this.lastDraw = -1
      this.guide(now)
    }
  }
  private paint(canvas: HTMLCanvasElement, c: Camera, mini: boolean, now = 0) {
    // Keep the start time of each visible item across pan/zoom. Newly
    // exposed landmarks can enter independently without pulsing the others.
    const visible = mini ? null : new Map<string | number, number>()
    if (!mini) this.overlayDirty = false
    const reveal = (key: string | number, delay = 0, duration = 250) => {
      if (!visible || this.reducedMotion.matches) return 1
      const start = this.appearances.get(key) ?? now
      visible.set(key, start)
      const opacity = smooth(delay, delay + duration, now - start)
      if (opacity < 1) this.overlayDirty = true
      return opacity
    }
    const g = canvas.getContext('2d')!,
      px = mini ? 2 : Math.min(2, devicePixelRatio)
    const w = mini ? 160 : innerWidth,
      h = mini ? 160 : innerHeight
    if (canvas.width !== Math.round(w * px) || canvas.height !== Math.round(h * px)) {
      canvas.width = Math.round(w * px)
      canvas.height = Math.round(h * px)
    }
    g.setTransform(px, 0, 0, px, 0, 0)
    g.clearRect(0, 0, w, h)
    const scale = c.scale
    const x = (p: Place) => (p.x - c.focus.x) * scale + w / 2,
      y = (p: Place) => (p.z - c.focus.z) * scale + h / 2
    if (mini) {
      this.view.navigator(g, c, w)
      g.fillStyle = 'rgba(3,15,27,.28)'
      g.fillRect(0, 0, w, h)
    }
    g.save()
    g.lineCap = g.lineJoin = 'round'
    const line = (points: Place[], color: string, width: number) => {
      if (points.length < 2) return
      g.beginPath()
      for (const p of points) g.lineTo(x(p), y(p))
      g.strokeStyle = color
      g.lineWidth = width
      g.stroke()
    }
    // Thin navigation strokes recede on close views, exposing the lane paint and gravel ruts.
    if (!mini) g.globalAlpha = reveal('roads', 0, 290) * (1 - smooth(1.1, 3.1, scale))
    for (const t of island().tracks) {
      if (t.dirt) {
        g.setLineDash([4, 4])
        line(t.samples, '#372311a6', mini ? 3 : 2.9)
        line(t.samples, '#ffda96', mini ? 1.85 : 1.55)
        g.setLineDash([])
      } else {
        line(t.samples, '#0a1823ab', mini ? 6 : 3.5)
        line(t.samples, mini ? '#f1f4f8' : '#f0f5f6ce', mini ? 3.7 : 1.95)
      }
    }
    const route = mini ? this.path : this.preview.length ? this.preview : this.path
    const mark = mini ? this.waypoint : (this.selected ?? this.waypoint)
    const targetOpacity = mark ? reveal('target', 0, 210) : 1
    g.globalAlpha = targetOpacity
    if (route.length) {
      line(route, '#071c39ce', mini ? 8 : 8.3)
      g.save()
      if (!mini) {
        g.shadowColor = '#159aff'
        g.shadowBlur = 16 * px * this.view.bloomAmount
      }
      line(route, '#318cff', mini ? 6 : 6.1)
      g.restore()
      line(route, '#82eaff', mini ? 2 : 2.4)
    }
    const pos = this.sim.pos
    if (!mini) {
      this.labelHits = []
      g.font = '650 ' + (w < 680 ? 10 : 12) + 'px Inter'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      for (const [i, l] of landmarks.entries()) {
        if (w < 680 && scale < this.minimum * 1.3 && [1, 3, 5, 7].includes(i)) continue
        const a = x(l),
          dot = y(l)
        const nearCar = distance(pos, l) * scale < 32
        const width = g.measureText(l.name).width + 16
        if (a < width / 2 || a > w - width / 2 || dot < 0 || dot > h) continue
        // Try the other side of a landmark before hiding its name.
        const offset = nearCar ? 49 : 21
        const b = [dot - offset, dot + offset].find(row => {
          if (row < 13 || row > h - 13) return false
          if (Math.abs(x(pos) - a) < width / 2 + 24 && Math.abs(y(pos) - row) < 36) return false
          if (mark && Math.abs(x(mark) - a) < width / 2 + 15 && Math.abs(y(mark) - 17 - row) < 30)
            return false
          return !this.labelHits.some(
            p => Math.abs(p.x - a) < (width + p.width) / 2 && Math.abs(p.y - row) < 24,
          )
        })
        if (b === undefined) continue
        this.labelHits.push({ point: l, x: a, y: b, width })
        g.globalAlpha = reveal(i, 48 + i * 12, 270)
        g.fillStyle = 'rgba(6,17,27,.76)'
        g.beginPath()
        g.roundRect(a - width / 2, b - 10, width, 20, 5)
        g.fill()
        g.fillStyle = '#f5f9ff'
        g.fillText(l.name, a, b + 0.5)
        if (nearCar) continue
        g.beginPath()
        g.arc(a, dot, 3.3, 0, Math.PI * 2)
        g.fill()
        g.strokeStyle = '#132c39'
        g.lineWidth = 1.6
        g.stroke()
      }
      const m = [5, 10, 25, 50, 100, 200, 500, 1000].find(m => m * scale >= 47) ?? 1000
      const bar = this.get('map-scale')
      bar.style.width = m * scale + 'px'
      bar.textContent = units(m)
    }
    g.globalAlpha = 1
    if (mark) {
      g.save()
      g.globalAlpha = targetOpacity
      g.translate(x(mark), y(mark))
      g.scale(mini ? 0.63 : 1, mini ? 0.63 : 1)
      g.lineWidth = 2
      g.strokeStyle = '#fff'
      g.fillStyle = '#ff6436'
      g.shadowColor = '#001526'
      g.shadowBlur = 6
      g.beginPath()
      g.moveTo(0, 0)
      g.bezierCurveTo(-5, -6, -12, -13, -12, -20)
      g.arc(0, -20, 12, Math.PI, 2 * Math.PI)
      g.bezierCurveTo(12, -13, 5, -6, 0, 0)
      g.fill()
      g.stroke()
      g.fillStyle = '#fff'
      g.beginPath()
      g.arc(0, -20, 4.5, 0, Math.PI * 2)
      g.fill()
      g.restore()
    }
    g.save()
    g.globalAlpha = reveal('player', 0, 220)
    g.translate(x(pos), y(pos))
    g.rotate(this.sim.bearing)
    if (!mini && scale > 3.1) {
      // At street scale leave the real vehicle visible inside its bearing ring.
      const radius = Math.max(17, 3.1 * scale)
      g.strokeStyle = '#139dff'
      g.shadowColor = '#001526'
      g.shadowBlur = 4
      g.lineWidth = 2
      g.beginPath()
      g.arc(0, 0, radius, 0, Math.PI * 2)
      g.stroke()
      g.translate(0, -radius)
      g.scale(0.6, 0.6)
    } else {
      g.fillStyle = '#0185fb55'
      g.beginPath()
      g.arc(0, 0, mini ? 16 : 19, 0, Math.PI * 2)
      g.fill()
    }
    g.fillStyle = '#139dff'
    g.strokeStyle = '#fff'
    g.lineWidth = 2.1
    g.shadowColor = '#001526'
    g.shadowBlur = 5
    g.beginPath()
    g.moveTo(0, -13)
    g.lineTo(9, 10)
    g.lineTo(0, 5)
    g.lineTo(-9, 10)
    g.closePath()
    g.fill()
    g.stroke()
    g.restore()
    if (mini) {
      g.fillStyle = '#fff'
      g.font = 'bold 13px Inter'
      g.textAlign = 'center'
      g.fillText('N', 80, 16)
    } else if (this.keyAim) {
      g.strokeStyle = '#fff'
      g.lineWidth = 2
      g.beginPath()
      g.arc(w / 2, h / 2, 7, 0, Math.PI * 2)
      g.stroke()
    }
    g.restore()
    if (visible) this.appearances = visible
  }
}
