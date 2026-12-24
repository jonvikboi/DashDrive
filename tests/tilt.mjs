import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const server = await createServer({
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 5381, hmr: false },
})
await server.listen()
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true })
try {
  await mkdir('work/checks', { recursive: true })
  const p = await browser.newPage({
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'reduce',
    viewport: { width: 844, height: 390 },
  })
  p.setDefaultTimeout(60000)
  const errors = []
  p.on('pageerror', e => errors.push(e.message))
  await p.addInitScript(() => {
    // First exercise a browser without an explicit permission prompt.
    DeviceOrientationEvent.requestPermission = undefined
    // Supply deterministic readings even if the host has real sensors.
    window.addEventListener(
      'deviceorientation',
      e => {
        if (e.isTrusted) e.stopImmediatePropagation()
      },
      true,
    )
    window.tiltPhone = (beta, gamma, angle = 90) => {
      Object.defineProperty(screen.orientation, 'angle', { configurable: true, value: angle })
      window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { beta, gamma }))
      return controls.read().steer
    }
  })
  const ready = () => p.waitForFunction(() => window.controls && document.querySelector('#loading.done'))
  const left = p.locator('.pads [data-action="KeyA"]')
  const tilt = p.locator('#tilt')
  const settings = async () => {
    await p.tap('.controlKey')
    await p.waitForSelector('#mobileSteering')
  }
  await p.goto(server.resolvedUrls.local[0] + '?test&toy=raccoon')
  await ready()
  assert.equal(await p.inputValue('#mobileSteering'), '1')
  assert.ok(await left.isVisible(), 'arrows until a sensor reading arrives')
  assert.deepEqual(
    await p.evaluate(() => [
      tiltPhone(6, 50),
      tiltPhone(7, 50),
      tiltPhone(37, 50),
      tiltPhone(-25, 50),
      tiltPhone(0, -50, 270),
      tiltPhone(30, -50, 270),
      tiltPhone(-30, -50, 270),
      tiltPhone(45, 0, 0),
      tiltPhone(45, 55, 0),
      tiltPhone(45, -55, 0),
    ]),
    [0, 0, 1, -1, 0, -1, 1, 0, 1, -1],
  )
  const partial = await p.evaluate(() => [tiltPhone(0, 30), tiltPhone(16, 30)][1])
  assert.ok(partial > 0.25 && partial < 0.75, 'partial turn')
  assert.ok((await tilt.isVisible()) && !(await left.isVisible()))
  await p.screenshot({ path: 'work/checks/tilt.jpg', quality: 92 })
  await tilt.tap()
  assert.equal(await p.evaluate(() => controls.read().steer), 0)
  assert.equal(await p.evaluate(() => tiltPhone(null, null)), 0)
  assert.ok(await left.isVisible(), 'invalid samples restore steering buttons')
  console.log('Mobile default, both landscape directions, portrait, neutral and recenter passed')

  await settings()
  await p.screenshot({ path: 'work/checks/tilt-settings.jpg', quality: 92 })
  await p.selectOption('#mobileSteering', '0')
  await p.tap('#resume')
  await p.reload()
  await ready()
  assert.equal(await p.inputValue('#mobileSteering'), '0')
  assert.equal(
    await p.evaluate(() => {
      tiltPhone(0, 0)
      return tiltPhone(30, 0)
    }),
    0,
  )
  assert.ok(await left.isVisible())
  await p.evaluate(() => {
    window.grant = false
    DeviceOrientationEvent.requestPermission = async () => (window.grant ? 'granted' : 'denied')
  })
  await settings()
  await p.selectOption('#mobileSteering', '1')
  await p.tap('#resume')
  assert.equal(await tilt.textContent(), 'Enable tilt')
  await tilt.tap()
  assert.ok(await left.isVisible(), 'permission denial leaves buttons available')
  const box = await left.boundingBox()
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await p.mouse.down()
  assert.equal(await p.evaluate(() => controls.read().steer), -1)
  await p.mouse.up()
  await p.evaluate(() => {
    window.grant = true
  })
  await tilt.tap()
  assert.equal(
    await p.evaluate(() => {
      tiltPhone(0, 0)
      return tiltPhone(30, 0)
    }),
    1,
  )
  await p.waitForFunction(() => sim.steer > 0.05)
  await p.waitForFunction(() => controls.read().steer === 0)
  assert.ok(await left.isVisible(), 'stale sensor input releases the wheel')
  assert.deepEqual(errors, [])
  console.log('Saved buttons, permission denial, retry, live steering and sensor loss passed')
} finally {
  await browser.close()
  await server.close()
}
