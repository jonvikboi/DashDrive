// Exercise the rendered, audible effects in Chrome with the game clock
// stopped between captures. Only the simulation advances during collisions.
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const server = await createServer({
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 5395, hmr: false },
})
await server.listen()
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true })
const errors = []
try {
  await mkdir('work/checks', { recursive: true })
  const p = await browser.newPage({ viewport: { width: 1120, height: 630 } })
  p.on('pageerror', e => errors.push(e.message))
  p.on('console', m => {
    if (m.type() === 'error' || /Shader Error|INVALID_/.test(m.text())) errors.push(m.text().slice(0, 1200))
  })
  await p.goto(server.resolvedUrls.local[0] + '?test&road=canyon&lights=low')
  await p.waitForFunction(() => !!window.view, null, { timeout: 60000 })
  assert.equal(await p.evaluate(() => sim.lights), 1)
  await p.keyboard.press('Escape')
  await p.evaluate(async () => {
    await sound.enable()
    view.motion = false
    view.filter = 0
    view.quality = 1
    view.resize()
    window.modules = { ...(await import('/src/sim.ts')), ...(await import('/src/route.ts')) }
    window.capture = (s, key) => {
      view.draw(s)
      const cv = document.querySelector('#drive')
      const dst = document.createElement('canvas')
      dst.width = 560
      dst.height = 315
      const ctx = dst.getContext('2d')
      ctx.drawImage(cv, 0, 0, 560, 315)
      const px = ctx.getImageData(0, 0, 560, 315).data
      let brightness = 0
      for (let i = 0; i < px.length; i += 4) {
        const g = px[i + 1]
        brightness += g
      }
      if (key) window.shots[key] = cv.toDataURL('image/jpeg', 0.95).split(',')[1]
      return { px, brightness: (brightness * 4) / px.length }
    }
    window.shots = {}
  })
  // Project the actual game shader onto a wall 25 metres ahead. Compare
  // each column against its own peak, independently of light falloff.
  const beam = await p.evaluate(async () => {
    const { lighting } = await import('/src/atmosphere.ts')
    const { quad, renderer, pass, screen, tapeMat } = view
    const original = quad.material
    const probe = new tapeMat.constructor({
      uniforms: { uBeams: { value: 1 } },
      vertexShader: `varying vec3 vP,vN,vC;
        varying vec2 vUv;
        varying float vShade;
        void main(){
          vP=position;vN=normal;vC=vec3(1.);vUv=uv;vShade=1.;
          gl_Position=vec4(position.xy,0.,1.);
        }`,
      depthTest: false,
      fragmentShader:
        lighting +
        'void main(){vec2 xy=(vUv-.5)*vec2(42.,8.); gl_FragColor=vec4(vec3(beam(vec3(xy,25.))*.315),1.);}',
    })
    quad.material = probe
    renderer.setRenderTarget(null)
    renderer.render(pass, screen)
    const gl = renderer.getContext(),
      w = gl.drawingBufferWidth,
      h = gl.drawingBufferHeight
    const cols = [-7, 0, 9, 18].map(x => {
      const data = new Uint8Array(h * 4)
      gl.readPixels(Math.floor((0.5 + x / 42) * w), 0, 1, h, gl.RGBA, gl.UNSIGNED_BYTE, data)
      const intensities = Array.from({ length: h }, (_, i) => data[4 * i])
      const peak = Math.max(...intensities)
      const top = intensities.findLastIndex(a => a >= peak * 0.45)
      return { peak, cut: (top / h - 0.5) * 8, above: intensities[Math.floor(0.76 * h)] }
    })
    shots['dipped-wall'] = renderer.domElement.toDataURL('image/jpeg', 0.96).split(',')[1]
    quad.material = original
    probe.dispose()
    return cols
  })
  console.table(beam)
  const [verge, focus, dip, wing] = beam
  assert.ok(verge.cut > focus.cut + 0.45 && dip.cut < focus.cut - 0.12 && wing.cut > dip.cut + 0.3)
  assert.ok(focus.peak > 1.6 * Math.max(verge.peak, dip.peak) && focus.above < focus.peak * 0.08)
  const readings = await p.evaluate(() => {
    const { Simulation, idle, road } = modules
    const s = new Simulation()
    s.selectRoute('canyon')
    s.cycle = false
    s.time = 22
    s.lights = 1
    s.outbound.density = 0
    s.lateral = 1.86
    const v = { s: 19, lateral: 1.94, lane: 1.94, tint: 0.66, speed: 19, shape: 0, paint: 4 }
    s.traffic.cars = [v]
    const pulse = []
    for (const hour of [0, 6]) {
      s.hour = hour
      v.flash = 0
      const before = capture(s, 'approach-' + hour)
      v.flash = 1
      const during = capture(s, 'warning-' + hour)
      pulse.push(during.brightness - before.brightness)
    }
    const strikes = []
    for (const [incoming, shape] of [
      [true, 0],
      [false, 1],
      [true, 3],
      [false, 4],
      [false, 2],
      [true, 5],
    ]) {
      const test = new Simulation()
      test.selectRoute('canyon')
      test.time = 22
      test.lights = 1
      test.cycle = false
      test.hour = shape === 3 ? 6 : 0
      const lane = incoming ? 1.91 : -1.88
      test.lateral = lane
      test.speed = incoming ? 26 : 51
      test.gear = 5
      const other = { ...v, shape, s: 30, lateral: lane, lane, speed: 17, flash: 0 }
      if (incoming) {
        test.outbound.density = 0
        test.traffic.cars = [other, { ...other, s: 78, shape: 2 }]
      } else {
        test.traffic.density = 0
        Object.assign(test.outbound.cars[0], other, { freeSpeed: 18 })
      }
      const target = incoming ? other : test.outbound.cars[0]
      for (let i = 0; i < 300 && target.crashAge === undefined; i++) test.step(1 / 120, idle())
      const at = target.s
      const moved = test.speed !== 0 && target.speed > 0
      for (let i = 0; i < 750; i++) test.step(1 / 120, idle())
      const label = incoming ? 'front' : 'rear'
      const on = capture(test, 'hit-' + label + '-' + shape)
      const visible = view.traffic.slots.filter(slot => slot.visible && slot.userData.plume?.visible).length
      // Advance by exactly one smoke cycle (22 billboards every 152 ms).
      // The hazards switch off but the plume stays identical, even against
      // a light-coloured truck where a new cloud would darken the image.
      target.crashAge += 22 * 0.152
      const off = capture(test, 'dark-' + label + '-' + shape)
      // Measure a change to amber at the lamp pixels. The sunlit canyon
      // behind the vehicle may also be orange in both captures.
      let amber = 0
      for (let i = 0; i < on.px.length; i += 4) {
        const r = on.px[i],
          g = on.px[i + 1],
          b = on.px[i + 2]
        if (r - g > 34 && r - b > 65 && g > 67 && r - off.px[i] > 28 && g - off.px[i + 1] > 15) amber++
      }
      strikes.push({
        shape,
        visible,
        moved: moved && Math.abs(target.s - at) > 0.3,
        stopped: !test.speed && !target.speed,
        offset: Math.abs(test.lateral - lane),
        amber,
        light: on.brightness - off.brightness,
      })
    }
    for (const [pos, key] of [
      [172, 'hump'],
      [943, 'bump'],
    ]) {
      s.selectRoute('forest')
      s.s = pos
      s.frame = road(pos, s.route)
      s.lateral = -1.88
      s.hour = 6
      s.traffic.cars = []
      s.outbound.cars = []
      capture(s, key)
    }
    return { strikes, pulse, shots }
  })
  for (const [key, data] of Object.entries(readings.shots))
    await writeFile('work/checks/encounter-' + key + '.jpg', Buffer.from(data, 'base64'))
  console.table(readings.strikes)
  console.log('Flash gain', readings.pulse)
  assert.deepEqual(errors, [])
  for (const v of readings.strikes) {
    assert.equal(v.visible, 1)
    assert.ok(v.moved && v.stopped && v.offset < 0.05)
    assert.ok(v.amber > 8 && v.light > 0.002, 'visible hazards on both vehicle ends, shape ' + v.shape)
  }
  assert.ok(
    readings.pulse.every(d => d > 0.02),
    'headlight warnings work both day and night',
  )
  const audio = await p.evaluate(async () => {
    const { Simulation } = modules
    const s = new Simulation()
    const ctx = sound.context
    if (!sound.node || ctx.state !== 'running') throw Error('AudioWorklet not running')
    const monitor = ctx.createAnalyser()
    monitor.fftSize = 8192
    sound.volume.connect(monitor)
    const buf = new Float32Array(monitor.fftSize)
    s.time = 0
    s.rpm = 0
    s.ignition = false
    s.traffic.cars = []
    s.outbound.cars = []
    sound.level = 0.42
    // On headless Chrome a running context can spend several hundred
    // milliseconds at sample zero. Measure elapsed audio, including short
    // transients, before asking the game to play the next effect.
    const check = async (seconds = 0.15) => {
      const until = ctx.currentTime + seconds
      const deadline = performance.now() + 10000
      let peak = 0
      while (ctx.currentTime < until) {
        if (performance.now() > deadline) throw Error('Audio clock stalled at ' + ctx.currentTime)
        sound.update(s, false)
        await new Promise(r => setTimeout(r, 15))
        monitor.getFloatTimeDomainData(buf)
        for (const sample of buf) peak = Math.max(peak, Math.abs(sample))
      }
      return peak
    }
    // Keep the game's paused animation from changing the gain during capture.
    const tick = sound.update.bind(sound)
    sound.update = (sim, paused) => {
      if (sim === s) tick(sim, paused)
    }
    await check(0.4)
    let quiet = await check()
    s.returnTime = 0.2
    const hiss = await check(0.18)
    s.returnTime = 0
    await check(0.34)
    quiet = Math.max(quiet, await check())
    s.time = 2
    s.traffic.cars.push({ shape: 3, s: 41, speed: 20, lateral: 1.85, tint: 0.5, horn: 1 })
    const horn = await check()
    s.traffic.cars = []
    await check(0.42)
    quiet = Math.max(quiet, await check())
    // Far enough away for rolling noise to be negligible, but the sirens carry.
    const calls = []
    for (const shape of [1, 2]) {
      s.traffic.cars = [{ shape, s: 57, speed: 23, lateral: 1.9, tint: 0.37, paint: 0 }]
      calls.push(await check(0.32))
      s.traffic.cars = []
      await check(0.52)
      quiet = Math.max(quiet, await check())
    }
    s.suspension.hits.push({ time: 2, kind: 'stud', force: 0.87, axle: 1, side: 1 })
    const stud = await check()
    await check(0.34)
    quiet = Math.max(quiet, await check())
    s.suspension.hits.push({ time: 2, kind: 'bump', force: 0.81, axle: -1, side: -1 })
    const bump = await check()
    await check(0.48)
    quiet = Math.max(quiet, await check())
    s.shake = 0.74
    s.impact = 1
    const crash = await check()
    return { quiet, hiss, horn, calls, stud, bump, crash }
  })
  console.log('Web Audio peaks', audio)
  assert.ok(
    audio.quiet < 0.001 &&
      Math.min(audio.hiss, audio.horn, audio.stud, audio.bump, audio.crash, ...audio.calls) > 0.008,
  )
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
