// Optional real-time endurance run. No timer or distance shortcuts.
import { createServer } from 'vite'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
const root = 'work/trip/'
await mkdir(root, { recursive: true })
const server = await createServer({
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 5276, hmr: false },
})
await server.listen()
const b = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true })
const samples = [],
  errors = []
try {
  const p = await b.newPage({ viewport: { width: 1080, height: 608 } })
  p.on('console', m => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 270))
  })
  p.on('pageerror', e => errors.push(e.message))
  // The real cruise control must handle every bend without injected input.
  await p.goto(server.resolvedUrls.local[0] + '?test&toy=deadpool')
  await p.waitForFunction(() => !!window.view)
  assert.equal(await p.evaluate(() => view.bobblehead), 3)
  await p.keyboard.press('c')
  await p.waitForFunction(() => sim.kmh > 4)
  await p.evaluate(() => {
    window.runMetrics = {
      simStart: sim.time,
      at: null,
      kind: null,
      speed: 0,
      contacts: 0,
      offset: 0,
      geos: 0,
      frames: 0,
    }
    const f = () => {
      const m = runMetrics
      m.frames++
      if (sim.events.kind && !m.kind) {
        m.kind = sim.events.kind
        m.at = sim.time - m.simStart
      }
      if (sim.impact) m.contacts++
      m.geos = Math.max(m.geos, view.renderer.info.memory.geometries)
      m.offset = Math.max(m.offset, Math.abs(sim.lateral + 1.88))
      requestAnimationFrame(f)
    }
    requestAnimationFrame(f)
  })
  let at = 0,
    after = false
  while (true) {
    const m = await p.evaluate(() => ({
      ...runMetrics,
      s: sim.time - runMetrics.simStart,
      next: sim.events.next,
      distance: sim.distance,
      passes: sim.traffic.passes,
      speed: sim.kmh,
      active: sim.cruise,
      hour: sim.hour,
      memory: view.renderer.info.memory,
      quality: view.stats,
      heap: performance.memory?.usedJSHeapSize,
    }))
    assert.ok(m.active, 'Cruise disengaged')
    assert.ok(m.geos < 92, 'Unexpected geometry retention')
    if (m.s >= at || (!after && m.kind)) {
      samples.push(m)
      console.log(JSON.stringify(m))
      await writeFile(root + 'stats.json', JSON.stringify({ samples, errors }, null, 2))
      await p.screenshot({ path: root + 'frame-' + Math.floor(m.s) + '.jpg', quality: 86 })
      if (m.kind) after = true
      if (m.s >= at) at += 30
    }
    if (m.kind && m.s >= m.at + 26) {
      assert.ok(m.at >= 299 && m.at <= 601)
      assert.ok(m.passes > 3)
      assert.equal(m.contacts, 0)
      assert.equal(errors.length, 0)
      console.log('Passed in ' + m.s.toFixed(2) + ' seconds with ' + m.kind + ' at ' + m.at.toFixed(2))
      break
    }
    assert.ok(m.s < 645)
    await p.waitForTimeout(1500)
  }
} finally {
  await b.close()
  await server.close()
}
