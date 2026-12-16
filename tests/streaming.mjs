// Probe the instant a 32 m section, 256 m floating origin, or 512 m
// panorama changes. Freeze time so any flash is caused by streaming.
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const server = await createServer({
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 5352, hmr: false },
})
await server.listen()
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true })
const errors = []
try {
  await mkdir('work/checks', { recursive: true })
  const page = await browser.newPage({ viewport: { width: 900, height: 506 } })
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 800))
  })
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(server.resolvedUrls.local[0] + '?test')
  await page.waitForFunction(() => window.view)
  await page.evaluate(async () => {
    controls.paused = true
    view.motion = false
    view.filter = 0
    view.quality = 1
    view.resize()
    sim.cycle = false
    sim.time = 36
    sim.hour = 6
    sim.traffic.density = 0
    sim.outbound.density = 0
    const { road } = await import('/src/route.ts')
    const game = document.querySelector('#drive')
    const cv = document.createElement('canvas')
    cv.width = 600
    cv.height = 335
    const ctx = cv.getContext('2d', { willReadFrequently: true })
    window.pose = (route, s) => {
      sim.selectRoute(route)
      sim.s = s
      sim.frame = road(s, route)
      sim.lateral = -1.88
      view.draw(sim)
      ctx.drawImage(game, 0, 0, cv.width, cv.height)
      const pixels = ctx.getImageData(0, 0, cv.width, cv.height)
      return pixels.data
    }
    window.measure = ([route, s]) => {
      const a = window.pose(route, s - 0.00015)
      const b = window.pose(route, s + 0.00015)
      let sum = 0,
        changed = 0,
        sky = 0
      for (let i = 0; i < a.length; i += 4) {
        const d = (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])) / 3
        sum += d
        changed += d > 18 ? 1 : 0
        if (i < a.length * 0.58 && d > 18) sky++
        a[i] = a[i + 1] = a[i + 2] = Math.min(255, d * 6)
      }
      ctx.putImageData(new ImageData(a, cv.width, cv.height), 0, 0)
      return {
        mean: (sum * 4) / a.length,
        percent: (changed * 400) / a.length,
        sky,
        delta: cv.toDataURL('image/jpeg', 0.9).split(',')[1],
        geos: view.renderer.info.memory.geometries,
      }
    }
  })
  const locations = {
    forest: [0, 32, 256, 512],
    canyon: [0, 32, 160, 224, 256, 512, 768, 1024, 2048],
    coast: [0, 32, 64, 160, 224, 256, 512, 768, 1024],
    // The sea enters and leaves the view at 2210 and 6217 m.
    // At 1188 and 6091 m the far panorama enters/leaves the scene.
    trip: [
      1188, 1280, 1408, 1536, 1664, 1920, 2048, 2210, 3456, 3584, 3712, 3840, 4096, 5504, 5632, 5760, 5888,
      6016, 6091, 6144, 6217,
    ],
  }
  let mean = 0,
    percent = 0,
    geos = 0
  for (const [route, positions] of Object.entries(locations)) {
    for (const s of positions) {
      const m = await page.evaluate(input => window.measure(input), [route, s])
      mean = Math.max(mean, m.mean)
      percent = Math.max(percent, m.percent)
      geos = Math.max(geos, m.geos)
      if (m.mean > 0.045 || m.percent > 0.04) {
        console.log(route, s, m.mean.toFixed(3), m.percent.toFixed(3) + '%', m.sky)
        await writeFile('work/checks/delta-' + route + '-' + s + '.jpg', Buffer.from(m.delta, 'base64'))
      }
    }
  }
  console.log(
    'Peak mean RGB change out of 255, fraction over 18/255, live geometries',
    mean,
    percent / 100,
    geos,
  )
  assert.deepEqual(errors, [])
  assert.ok(mean < 0.16 && percent < 0.17, 'visible terrain discontinuity')
  assert.ok(geos < 98, 'bound streamed geometry lifetime')
} finally {
  await browser.close()
  await server.close()
}
