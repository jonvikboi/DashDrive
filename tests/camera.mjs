// Compare actual WebGL frames at a fixed pose. Only the lens, noise and
// exposure speed change, so scenery motion cannot make these checks pass.
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const server = await createServer({
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 5377, hmr: false },
})
await server.listen()
const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || 'chrome' })
const errors = []
try {
  await mkdir('work/checks', { recursive: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('console', m => {
    if (m.type() === 'error' || /INVALID_|Shader Error/.test(m.text())) errors.push(m.text().slice(0, 650))
  })
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(server.resolvedUrls.local[0] + '?test&road=forest&sky=midday')
  const ready = () =>
    page.waitForFunction(() => window.view && document.querySelector('#loading.done'), null, {
      timeout: 60000,
    })
  await ready()
  await page.keyboard.press('Escape')
  await page.click('#options')
  assert.equal(await page.inputValue('#handling'), '1')
  assert.equal(await page.inputValue('#cameraLook'), '78')
  assert.equal(await page.inputValue('#filter'), '23')
  assert.equal(await page.inputValue('#motionBlur'), '45')
  await page.click('#shake')
  assert.equal(await page.isDisabled('#motionBlur'), true)
  await page.click('#shake')
  assert.equal(await page.isEnabled('#motionBlur'), true)
  for (const [width, height] of [
    [1280, 720],
    [390, 844],
    [844, 390],
    [720, 405],
    [320, 568],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(220)
    await page.screenshot({ path: 'work/checks/settings-' + width + '.jpg', quality: 90 })
    const layout = await page.evaluate(() => {
      const area = document.querySelector('.pages')
      const controls = document.getElementById('settings')
      return [controls.scrollWidth - controls.clientWidth, area.scrollHeight - area.clientHeight]
    })
    assert.equal(layout[0], 0)
    if (width >= 390)
      assert.ok(layout[1] <= 2, `settings extend by ${layout[1]} pixels at ${width}x${height}`)
  }
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.selectOption('#handling', '0')
  await page.locator('#cameraLook').press('Home')
  await page.locator('#filter').press('End')
  await page.locator('#motionBlur').press('Home')
  await page.reload()
  await ready()
  assert.deepEqual(await page.evaluate(() => [sim.arcade, view.cameraLook, view.filter]), [false, 0, 1])
  const result = await page.evaluate(async () => {
    controls.paused = true
    if (view.motionBlur !== 0) throw new Error('Motion blur preference did not persist')
    view.motionBlur = 0.45
    const { road } = await import('/src/route.ts')
    sim.s = 45
    sim.frame = road(sim.s, sim.route)
    sim.time = 0
    sim.cycle = false
    sim.hour = 6
    sim.ignition = false
    sim.traffic.density = 0
    sim.outbound.density = 0
    sim.traffic.cars.length = 0
    const canvas = document.getElementById('drive')
    const cv = document.createElement('canvas')
    const ctx = cv.getContext('2d', { willReadFrequently: true })
    const shots = {}
    const setup = quality => {
      view.quality = quality
      view.resize()
      cv.width = canvas.width
      cv.height = canvas.height
    }
    function frame(kmh, name, look = 0.78, grain = 0, motion = true) {
      sim.speed = kmh / 3.6
      view.cameraLook = look
      view.filter = grain
      view.motion = motion
      view.draw(sim)
      ctx.drawImage(canvas, 0, 0)
      if (name) shots[name] = cv.toDataURL('image/jpeg', 0.963).split(',')[1]
      return ctx.getImageData(0, 0, cv.width, cv.height).data
    }
    const sample = (a, b, x0, y0, x1, y1) => {
      let diff = 0,
        n = 0,
        chroma = 0,
        edges = 0
      const w = cv.width,
        h = cv.height
      for (let y = Math.floor(h * y0); y < h * y1; y++) {
        for (let x = Math.floor(w * x0); x < w * x1; x++) {
          const i = 4 * (x + w * y)
          const r = a[i],
            g = a[i + 1],
            blue = a[i + 2]
          diff += Math.abs(r - b[i]) + Math.abs(g - b[i + 1]) + Math.abs(blue - b[i + 2])
          chroma += Math.max(r, g, blue) - Math.min(r, g, blue)
          edges += Math.abs(g - a[i - 3])
          n++
        }
      }
      return { delta: diff / (3 * n), chroma: chroma / n, edges: edges / n }
    }
    setup(1)
    const clean = frame(0, 'clean', 0)
    const zoom = view.camera.zoom
    const grade = frame(0, 'lens')
    const noisy = frame(0, 'grain', 0.78, 0.23)
    const cleanColor = sample(clean, clean, 0.01, 0.01, 0.99, 0.8).chroma
    const lens = sample(grade, clean, 0.01, 0.01, 0.99, 0.8)
    const noise = sample(noisy, grade, 0.03, 0.03, 0.97, 0.96)
    const newZoom = view.camera.zoom
    // Bypass just the sensor's lens sampling. Keep colour response, scene
    // projection, illumination and exposure identical for a true A/B check.
    const sensor = view.sensorMat
    const lensSource = sensor.fragmentShader
    sensor.fragmentShader = lensSource.replace('vec3 c=optics(p,d,radius2);', 'vec3 c=sampleSensor(p);')
    sensor.needsUpdate = true
    const unfiltered = frame(0, 'before-focus')
    sensor.fragmentShader = lensSource
    sensor.needsUpdate = true
    const focus = {}
    for (const [part, box] of [
      ['helmet', [0.133, 0.697, 0.222, 0.843]],
      ['bonnet', [0.31, 0.79, 0.91, 0.846]],
      ['dash', [0.323, 0.852, 0.71, 0.935]],
      ['road', [0.367, 0.6, 0.62, 0.73]],
    ]) {
      const raw = sample(unfiltered, grade, ...box)
      const shot = sample(grade, unfiltered, ...box)
      focus[part] = { delta: shot.delta, raw: raw.edges, filtered: shot.edges }
    }
    const tests = []
    for (const quality of [0, 1, 2]) {
      setup(quality)
      const a = frame(0)
      const b = frame(72)
      const c = frame(130)
      const d = frame(235, 'speed-' + quality)
      view.motionBlur = 1
      const max = frame(235)
      view.motionBlur = 0
      const zero = frame(235)
      view.motionBlur = 0.45
      const off = frame(235, null, 0.78, 0, false)
      const side = r => sample(r, a, 0, 0.42, 0.21, 0.8)
      tests.push({
        quality,
        low: side(b).delta,
        medium: side(c).delta,
        fast: side(d).delta,
        original: side(a).edges,
        blur: side(d).edges,
        centre: sample(d, a, 0.43, 0.4, 0.57, 0.58).delta,
        hood: sample(d, a, 0.03, 0.88, 0.97, 0.99).delta,
        off: side(off).delta,
        max: side(max).delta,
        zero: side(zero).delta,
      })
    }
    return { shots, cleanColor, lens, noise, zoom, newZoom, tests, focus }
  })
  const { shots, tests, ...summary } = result
  for (const [name, bytes] of Object.entries(shots))
    await writeFile('work/checks/camera-' + name + '.jpg', Buffer.from(bytes, 'base64'))
  console.log(summary)
  console.table(tests)
  assert.equal(summary.zoom, 1)
  assert.ok(summary.newZoom < 0.94 && summary.newZoom > 0.8)
  assert.ok(summary.lens.chroma < 0.77 * summary.cleanColor)
  assert.ok(summary.noise.delta > 1 && summary.noise.delta < 7)
  for (const [part, values] of Object.entries(summary.focus)) {
    assert.ok(values.delta > 0.16 && values.filtered < values.raw, part + ' must pass through the same lens')
  }
  for (const test of tests) {
    assert.ok(test.low < 0.05 && test.off < 0.05, 'slow and disabled shutter')
    assert.ok(test.fast > test.medium && test.medium > 2, 'progressive exposure')
    assert.ok(test.fast > 4.5 && test.blur < test.original * 0.8, 'nearby texture should streak')
    assert.ok(test.centre < test.fast * 0.22, 'vanishing point remains clear')
    assert.ok(test.hood < 0.08, 'dashboard stays fixed')
    assert.ok(test.max > test.fast && test.zero < 0.05, 'slider range')
  }
  const adaptive = await page.evaluate(() => {
    view.frames = view.slowFrames = view.duration = view.fastSamples = 0
    view.scale = 1
    view.quality = -1
    view.autoQuality = 2
    view.resize()
    const original = view.stats.width
    view.sample(0.15)
    view.sample(1 / 60)
    const spike = view.stats.width
    for (let i = 0; i < 5; i++) view.sample(0.095)
    const reduced = view.stats.width
    const detail = view.autoQuality
    for (let i = 0; i < 340; i++) view.sample(1 / 60)
    const recovered = view.stats.width
    view.quality = 2
    view.resize()
    const manual = view.stats.width
    for (let i = 0; i < 35; i++) view.sample(0.095)
    return { original, spike, reduced, detail, recovered, manual, after: view.stats.width }
  })
  assert.equal(adaptive.original, adaptive.spike, 'a single stall should not reduce resolution')
  assert.ok(
    adaptive.reduced < adaptive.original * 0.7 && adaptive.detail === 0,
    'slow devices should adapt quickly',
  )
  assert.ok(adaptive.recovered > adaptive.reduced, 'sustained fast frames should recover resolution')
  assert.equal(adaptive.manual, adaptive.after, 'explicit quality remains fixed')
  console.log('Automatic resolution', adaptive)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
