import { chromium } from 'playwright'
import { createServer } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const server = await createServer({
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 5351, hmr: false },
})
await server.listen()
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true })
try {
  await mkdir('work/checks', { recursive: true })
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: 'no-preference' })
  p.setDefaultTimeout(60000)
  const errors = []
  p.on('console', m => {
    if (m.type() === 'error' || /shader error|INVALID_|WebGL:/.test(m.text()))
      errors.push(m.text().slice(0, 600))
  })
  p.on('pageerror', e => errors.push(e.message))
  // Hold the actual two CSS panels at the same instant. This also catches
  // a reveal before the WebGL canvas has its first frame.
  await p.addInitScript(() => {
    window.sawDoor = false
    const watch = new MutationObserver(() => {
      if (!document.querySelector('#loading.open')) return
      watch.disconnect()
      window.sawDoor = true
      window.doors = [...document.querySelectorAll('#loading .door')].map(door => door.getAnimations()[0])
      for (const a of doors) {
        a.pause()
        a.currentTime = 0
      }
    })
    watch.observe(document, { subtree: true, attributeFilter: ['class'] })
  })
  const url = server.resolvedUrls.local[0] + '?test&toy=raccoon&road=forest&sky=midday'
  await p.goto(url)
  await p.waitForFunction(() => window.sawDoor || !!document.querySelector('#loading.failed,#loading.done'))
  assert.equal(await p.evaluate(() => window.sawDoor), true, 'the speedometer must split at redline')
  const shot = async name => p.screenshot({ path: 'work/checks/' + name + '.jpg', quality: 94 })
  const closed = await shot('ignition')
  const left = await sharp(closed)
    .extract({ left: 0, top: 420, width: 115, height: 300 })
    .removeAlpha()
    .raw()
    .toBuffer()
  let fire = 0
  for (let i = 0; i < left.length; i += 3) if (left[i] > 95 && left[i] > left[i + 2] * 1.8) fire++
  assert.ok(fire > 450, 'the left door should carry the flame')
  const opening = await p.evaluate(async () => {
    for (const a of doors) {
      const { delay, duration } = a.effect.getTiming()
      a.currentTime = delay + duration * 0.57
    }
    await new Promise(requestAnimationFrame)
    const [l, r] = [...document.querySelectorAll('#loading .door')].map(d => d.getBoundingClientRect())
    return [l.right, r.left, innerWidth]
  })
  assert.ok(Math.abs(opening[2] - opening[0] - opening[1]) < 1 && opening[0] < 550 && opening[0] > 50)
  const middle = await shot('shutters')
  const center = await sharp(middle)
    .extract({ left: 559, top: 120, width: 162, height: 480 })
    .greyscale()
    .raw()
    .toBuffer()
  assert.ok(center.some(v => v > 115) && center.some(v => v < 80), 'first road is lit between the doors')
  // Keep the panels still so the road can only move if the game is
  // already ticking. Exercise a toggle and the throttle through the gap.
  await p.keyboard.press('l')
  assert.match(await p.textContent('#notice'), /Headlights off/)
  await p.keyboard.down('w')
  await p.waitForFunction(() => parseInt(document.getElementById('speed').textContent) > 5, null, {
    timeout: 10000,
  })
  await p.keyboard.up('w')
  assert.ok(
    await p.evaluate(
      () => document.querySelector('#loading.open') && doors.every(a => a.playState === 'paused'),
    ),
  )
  const driving = await shot('shutters-live')
  const later = await sharp(driving)
    .extract({ left: 559, top: 120, width: 162, height: 480 })
    .greyscale()
    .raw()
    .toBuffer()
  let changed = 0
  for (let i = 0; i < center.length; i++) if (Math.abs(center[i] - later[i]) > 18) changed++
  assert.ok(changed > center.length * 0.04, 'the scene should move while both shutters are held open')
  await p.keyboard.press('r')
  await p.evaluate(() => doors.forEach(a => a.play()))
  await p.waitForFunction(() => window.view && document.querySelector('#loading.done'))
  assert.ok(await p.evaluate(() => [...document.querySelectorAll('#loading canvas')].every(c => !c.width)))
  assert.equal(await p.inputValue('#decor'), '0')
  console.log('Split doors, live input, moving road and released canvases', opening)
  for (const mode of [1, 2, 0, 1]) {
    await p.keyboard.press('x')
    await p.waitForFunction(mode => view.forest.decor === mode, mode)
    assert.equal(await p.inputValue('#decor'), String(mode))
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('dashdrive.settings')).decor), mode)
    const batches = await p.evaluate(() =>
      [...view.forest.active.values()].flatMap(chunk => chunk.homes.map(home => home.children.length)),
    )
    assert.ok(batches.length > 0 && batches.every(n => n === (mode ? 1 : 0)))
  }
  await p.keyboard.press('Escape')
  await p.click('#options')
  await p.selectOption('#decor', '2')
  assert.equal(await p.evaluate(() => view.decor), 2)
  await shot('decor-menu')
  await p.setViewportSize({ width: 390, height: 844 })
  await p.locator('#decor').scrollIntoViewIfNeeded()
  await shot('decor-menu-phone')
  assert.ok(
    await p.evaluate(
      () =>
        document.querySelector('#settings').scrollWidth <=
        document.querySelector('#options-page').clientWidth + 1,
    ),
  )
  await p.setViewportSize({ width: 1280, height: 720 })
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await p.reload()
  await p.waitForFunction(() => window.view && document.querySelector('#loading.done'))
  assert.equal(await p.evaluate(() => window.sawDoor), false, 'reduced motion must skip the shutter travel')
  assert.equal(await p.inputValue('#decor'), '2', 'saved Halloween choice')
  console.log('Keyboard, settings, phone layout, persistence and reduced motion passed')
  await p.evaluate(async () => {
    controls.paused = true
    sim.cycle = false
    sim.traffic.density = sim.outbound.density = 0
    sim.traffic.cars = []
    sim.outbound.cars = []
    view.motion = false
    view.quality = 1
    view.resize()
    const { road, LANE } = await import('/src/route.ts')
    const { idle } = await import('/src/sim.ts')
    window.testRoad = road
    window.lane = LANE
    window.stepCar = n => {
      for (let i = 0; i < n; i++) sim.step(1 / 120, idle())
    }
    window.frame = () => {
      controls.ui.update()
      view.draw(sim)
      return document.querySelector('#drive').toDataURL('image/jpeg', 0.96).split(',')[1]
    }
  })

  const save = (name, data) => writeFile('work/checks/' + name + '.jpg', Buffer.from(data, 'base64'))
  for (const route of ['forest', 'canyon', 'coast']) {
    for (const mode of [1, 2]) {
      const data = await p.evaluate(
        ({ route, mode }) => {
          sim.selectRoute(route)
          sim.s = route === 'coast' ? 49 : 35
          sim.frame = testRoad(sim.s, route)
          sim.heading = route === 'coast' ? 0.68 : -0.9
          sim.time = 22
          sim.hour = 0
          view.decor = mode
          return frame()
        },
        { route, mode },
      )
      await save(route + '-' + mode, data)
    }
  }
  const stats = await p.evaluate(() => {
    sim.selectRoute('forest')
    const memory = []
    for (let i = 0; i < 12; i++) {
      view.decor = (i + 1) % 3
      view.draw(sim)
      if (!view.decor) memory.push(view.renderer.info.memory.geometries)
    }
    return memory
  })
  assert.ok(stats.at(-1) <= stats[0] + 1, 'repeated decor changes must free old geometry')
  console.log('Geometry count returning to Off', stats)
  const result = await p.evaluate(() => {
    sim.selectRoute('canyon')
    sim.lateral = 7.64
    sim.speed = 0
    sim.hour = 6
    sim.traffic.cars = sim.outbound.cars = []
    stepCar(48)
    const grace = !sim.signalLost && sim.lateral === 7.64
    stepCar(8)
    const shotA = frame()
    const oldAngle = sim.lateral
    const hidden = sim.signalLost && getComputedStyle(document.querySelector('#hud')).opacity === '0'
    stepCar(32)
    const shotB = frame()
    const covered = sim.lateral === lane && sim.signalLost
    stepCar(15)
    const after = frame()
    const recovered =
      !sim.signalLost &&
      sim.speed === 0 &&
      sim.lateral === lane &&
      !document.querySelector('#hud').classList.contains('signal-lost')
    return { shotA, shotB, after, grace, oldAngle, hidden, covered, recovered }
  })
  assert.ok(result.grace && result.oldAngle > 7.35 && result.hidden && result.covered && result.recovered)
  for (const name of ['shotA', 'shotB', 'after']) await save('recovery-' + name, result[name])
  const grey = data => sharp(Buffer.from(data, 'base64')).greyscale().raw().toBuffer()
  const [a, b] = await Promise.all([grey(result.shotA), grey(result.shotB)])
  let mean = 0,
    dev = 0,
    diff = 0
  for (let i = 0; i < a.length; i++) {
    mean += a[i]
    dev += a[i] * a[i]
    diff += Math.abs(a[i] - b[i])
  }
  mean /= a.length
  dev = Math.sqrt(dev / a.length - mean * mean)
  diff /= a.length
  assert.ok(mean > 47 && mean < 128 && dev > 19 && diff > 20, 'two animated static frames, no blackout')
  console.log('Static coverage and return', { mean, dev, diff })
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
