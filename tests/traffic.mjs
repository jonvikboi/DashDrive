// Isolate the light produced by the same car at a fixed pose. Use the
// finished dashcam image, not shader inputs, for the brightness checks.
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const server = await createServer({
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 5380, hmr: false },
})
await server.listen()
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true })
const errors = []
const dir = 'work/checks/'
await mkdir(dir, { recursive: true })
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  p.on('console', m => {
    if (m.type() === 'error' || /Shader Error|INVALID_/.test(m.text())) errors.push(m.text().slice(0, 550))
  })
  p.on('pageerror', e => errors.push(e.message))
  const ready = () =>
    p.waitForFunction(() => !!window.view && !!document.querySelector('#loading.done'), null, {
      timeout: 90000,
    })
  await p.goto(server.resolvedUrls.local[0] + '?test&road=canyon')
  await ready()
  await p.keyboard.press('Escape')
  await p.click('#options')
  await p.selectOption('#traffic', '0')
  await p.selectOption('#outbound', '3')
  assert.equal(await p.inputValue('#bobblehead'), '2')
  await p.selectOption('#bobblehead', '3')
  await p.reload()
  await ready()
  assert.equal(await p.inputValue('#bobblehead'), '3')
  assert.equal(await p.evaluate(() => view.bobblehead), 3)
  // Use a real pointer event. Check the impulse in the same event turn,
  // before the next animation frame damps the spring.
  await p.evaluate(() => {
    sim.ignition = false
    window.kicks = []
    document.addEventListener('pointerdown', () =>
      kicks.push([sim.bobble.vz, sim.bobble.arms[0].lift, sim.speed]),
    )
  })
  await p.mouse.click(659, 398)
  await p.mouse.click(221, 542)
  const [miss, hit] = await p.evaluate(() => kicks)
  assert.ok(Math.abs(miss[0]) < 0.5 && Math.abs(miss[1]) < 0.5)
  assert.ok(Math.abs(hit[0]) > 4 && Math.abs(hit[1]) > 2 && hit[2] === 0, 'tap nudges only the figure')
  await p.keyboard.press('Escape')
  await p.click('#options')
  await p.selectOption('#bobblehead', '1')
  assert.equal(await p.evaluate(() => view.bobblehead), 1)
  await p.selectOption('#bobblehead', '0')
  await p.reload()
  await ready()
  assert.deepEqual(
    await p.evaluate(() => [sim.traffic.density, sim.outbound.density, view.bobblehead]),
    [0, 3, 0],
  )
  const { photos, levels, figure } = await p.evaluate(() => {
    controls.paused = true
    sim.time = 22
    sim.cycle = false
    sim.ignition = false
    sim.lights = 2
    sim.lateral = -1.88
    view.motion = false
    view.filter = 0
    const canvas = document.getElementById('drive')
    const cv = document.createElement('canvas')
    cv.width = 960
    cv.height = 540
    const ctx = cv.getContext('2d', { willReadFrequently: true })
    const photos = {}
    const car = sim.outbound.cars[0]
    Object.assign(car, { shape: 0, lateral: -1.88, paint: 4, tint: 0.43, s: 14 })
    const frame = (hour, wetness, brake, id) => {
      sim.hour = hour
      sim.events.wet = 0.14 + 0.86 * wetness
      sim.events.rain = wetness
      car.brake = brake
      view.draw(sim)
      ctx.drawImage(canvas, 0, 0, cv.width, cv.height)
      if (id) photos[id] = canvas.toDataURL('image/jpeg', 0.95).split(',')[1]
      return ctx.getImageData(0, 0, cv.width, cv.height).data
    }
    function compare(a, b, x0, y0, x1, y1) {
      let red = 0,
        n = 0,
        change = 0,
        count = 0
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * cv.width + x) * 4
          const r = a[i] - b[i],
            g = a[i + 1] - b[i + 1],
            blue = a[i + 2] - b[i + 2]
          const delta = r - 0.5 * (g + blue)
          red += delta
          change += Math.abs(r) + Math.abs(g) + Math.abs(blue)
          if (delta > 24) count++
          n++
        }
      }
      return { red: red / n, count, change: change / n / 3 }
    }
    const levels = []
    for (const quality of [0, 1, 2]) {
      view.quality = quality
      view.resize()
      const dark = frame(0, 0, 0)
      const dry = frame(0, 0, 1)
      const idle = frame(0, 0.88, 0)
      const wet = frame(0, 0.88, 1, 'wet-brakes-' + quality)
      const day = frame(6, 0, 0)
      const stop = frame(6, 0, 1)
      const road = (a, b) => compare(a, b, 420, 323, 540, 412)
      const lamps = (a, b) => compare(a, b, 436, 258, 524, 314)
      levels.push({
        quality,
        night: lamps(dry, dark).count,
        day: lamps(stop, day).count,
        dry: road(dry, dark).red,
        wet: road(wet, idle).red,
        left: compare(wet, idle, 420, 323, 478, 412).count,
        right: compare(wet, idle, 482, 323, 540, 412).count,
      })
    }
    sim.bobble.reset()
    // Isolate the mechanical mount from the halo cast on it by the helmet.
    const bloom = view.bloomAmount
    view.bloomAmount = 0
    const hidden = frame(6, 0, 0)
    const calls = view.stats.calls
    view.bobblehead = 2
    const neutral = frame(6, 0, 0, 'mascot')
    const extra = view.stats.calls - calls
    sim.sideG = 1
    sim.accel = -6
    for (let i = 0; i < 27; i++) sim.bobble.step(1 / 120, sim)
    // Keep the spring's deflection but restore the suspension, road camera
    // and headlamp aim so we can compare exactly the same view.
    sim.accel = sim.sideG = 0
    const swung = frame(6, 0, 0, 'mascot-swing')
    const figure = {
      extra,
      toy: compare(neutral, hidden, 112, 375, 232, 507).change,
      head: compare(swung, neutral, 103, 364, 229, 452).change,
      foot: compare(swung, neutral, 138, 469, 209, 499).change,
      road: compare(swung, hidden, 365, 120, 690, 438).change,
    }
    view.bloomAmount = bloom
    frame(0, 0.9, 1, 'mascot-night')
    view.bobblehead = 1
    const raccoon = frame(6, 0, 0, 'raccoon')
    view.bobblehead = 3
    view.bloomAmount = 0
    const dpMoved = frame(6, 0, 0, 'deadpool-swing')
    figure.dpCalls = view.stats.calls - calls
    const dp = view.dashboard.figures[3]
    const weights = dp.geometry.attributes.ink
    const amount = Array.from({ length: weights.count }, (_, i) => weights.getZ(i))
    figure.flex = amount.filter(t => t > 0 && t < 1).length
    figure.upperCoil = amount.filter(t => t === 1).length
    figure.headVertices = dp.children[0].geometry.attributes.position.count
    figure.neck = dp.children[0].position.y
    figure.nod = dp.material.uniforms.uFlex.value[0].elements[1]
    figure.armAngles = dp.material.uniforms.uFlex.value.slice(1).map(m => m.elements[1])
    const bone = Array.from({ length: weights.count }, (_, i) => weights.getW(i))
    figure.hands = [4, 5].map(group => amount.filter((weight, i) => weight === 1 && bone[i] === group).length)
    figure.coils = [3, 4, 5].map(
      group => amount.filter((weight, i) => weight > 0 && weight < 1 && bone[i] === group).length,
    )
    sim.bobble.reset()
    const dpRest = frame(6, 0, 0, 'deadpool')
    figure.dpSwing = compare(dpMoved, dpRest, 103, 364, 229, 452).change
    figure.dpFeet = compare(dpMoved, dpRest, 138, 469, 209, 499).change
    figure.dpRoad = compare(dpMoved, hidden, 365, 120, 690, 438).change
    figure.dpPaint = compare(dpRest, neutral, 103, 364, 229, 452).red
    view.bloomAmount = bloom
    frame(0, 0.9, 1, 'deadpool-night')
    view.bobblehead = 2
    figure.different = compare(raccoon, swung, 103, 364, 229, 452).change
    return { photos, levels, figure }
  })
  for (const [name, data] of Object.entries(photos))
    await writeFile(dir + name + '.jpg', Buffer.from(data, 'base64'))
  console.table(levels)
  console.log(figure)
  for (const result of levels) {
    assert.ok(result.night > 100 && result.day > 100, 'rear lamps must brighten both day and night')
    assert.ok(
      result.wet > result.dry + 9 && result.left > 600 && result.right > 600,
      'two separate wet brake reflections',
    )
  }
  assert.ok(
    figure.toy > 5 && figure.head > 3 && figure.foot < 0.01 && figure.road < 0.01,
    'spring moves only the head, leaving dashboard and road fixed',
  )
  assert.equal(figure.extra, 2, 'one body, one moving head')
  assert.equal(figure.dpCalls, 2, 'Deadpool uses two draws including the coil')
  assert.equal(figure.headVertices, 1181, 'head with both eye assemblies')
  assert.ok(
    figure.hands.every(n => n >= 4521),
    'both gloves follow their own attachments',
  )
  assert.ok(
    figure.coils.every(n => n >= 180),
    'all three coils bend',
  )
  assert.ok(
    figure.armAngles.every(r => Math.abs(r) > 0.05) &&
      Math.abs(figure.armAngles[0] - figure.armAngles[1]) > 0.001,
    'independent shoulder springs',
  )
  assert.ok(
    figure.flex > 100 && figure.upperCoil > 60 && Math.abs(figure.nod) > 0.1,
    'coil should flex along with head',
  )
  assert.ok(figure.neck > 1.39 && figure.neck < 1.42, 'neck joint is at the top of the exposed coil')
  assert.ok(
    figure.dpSwing > 2 && figure.dpFeet < 0.01 && figure.dpRoad < 0.01,
    'head moves independently from torso and road',
  )
  assert.ok(figure.dpPaint > 3, 'red mask paint is visible')
  assert.ok(figure.different > 4, 'models have visibly different heads')
  await p.evaluate(() => {
    sim.ignition = true
    sim.bobble.reset()
    sim.hour = 6
    sim.events.clear()
    view.quality = 1
    view.filter = 0.23
    document.getElementById('touchMode').checked = true
    document.getElementById('touchMode').dispatchEvent(new Event('input'))
  })
  for (const [width, height] of [
    [844, 390],
    [390, 844],
    [320, 568],
    [568, 320],
    [1024, 768],
  ]) {
    await p.setViewportSize({ width, height })
    const overlap = await p.evaluate(() => {
      view.resize()
      const probe = document.createElement('canvas')
      probe.width = innerWidth
      probe.height = innerHeight
      const ctx = probe.getContext('2d', { willReadFrequently: true })
      const canvas = document.getElementById('drive')
      const capture = model => {
        view.bobblehead = model
        view.draw(sim)
        ctx.drawImage(canvas, 0, 0, innerWidth, innerHeight)
        return ctx.getImageData(0, 0, innerWidth, innerHeight).data
      }
      const hidden = capture(0),
        figures = [capture(2), capture(3)]
      // Find the middle of the visible head by image difference. A tap
      // should still land on it after portrait lift and lens distortion.
      let found = 0,
        tx = 0,
        ty = 0
      for (let y = Math.floor(innerHeight * 0.59); y < innerHeight * 0.775; y++)
        for (let x = 0; x < innerWidth * 0.49; x++) {
          const i = 4 * (x + y * innerWidth)
          if (Math.abs(hidden[i] - figures[1][i]) > 40) {
            tx += x
            ty += y
            found++
          }
        }
      if (!found) throw Error('Missing mobile figure')
      controls.paused = false
      sim.bobble.reset()
      canvas.dispatchEvent(
        new PointerEvent('pointerdown', { pointerType: 'touch', clientX: tx / found, clientY: ty / found }),
      )
      if (Math.abs(sim.bobble.vz) < 4)
        throw Error(
          'Missed mobile tap at ' + innerWidth + ' x ' + innerHeight + ' ' + [tx / found, ty / found],
        )
      sim.bobble.reset()
      controls.paused = true
      let overlaps = 0
      for (const pad of document.querySelectorAll('.pads button,#stamp > *')) {
        const rect = pad.getBoundingClientRect()
        for (let y = Math.floor(rect.top); y < rect.bottom; y++) {
          for (let x = Math.floor(rect.left); x < rect.right; x++) {
            const i = 4 * (x + y * innerWidth)
            for (const visible of figures) if (Math.abs(hidden[i] - visible[i]) > 22) overlaps++
          }
        }
      }
      return overlaps
    })
    await p.screenshot({ path: dir + 'dash-touch-' + width + '.jpg', quality: 94 })
    assert.equal(overlap, 0, 'mascot overlaps touch or date controls at ' + width + 'x' + height)
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
