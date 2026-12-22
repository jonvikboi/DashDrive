import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'

const url = process.argv[2] || pathToFileURL(resolve('portable/DashDrive.html')).href
const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || 'chrome' })
const failures = []
await mkdir('work/checks', { recursive: true })
function listen(page) {
  page.on('console', m => {
    if (m.type() === 'error' || /INVALID_OPERATION|unavailable|Shader Error/.test(m.text()))
      failures.push(m.text().slice(0, 700))
  })
  page.on('pageerror', e => failures.push(e.message))
  page.on('requestfailed', req => failures.push(req.url().slice(0, 80)))
  page.on('request', req => {
    if (url.startsWith('file:') && req.url().startsWith('http'))
      failures.push('External dependency on ' + req.url())
  })
}
const snap = async (page, id) => page.screenshot({ path: 'work/checks/' + id + '.jpg', quality: 93 })
// Measure only rendered road pixels. The HTML arrows, hood and speed stamp
// cannot make this check pass if a lamp disappears from the WebGL scene.
async function checkIndicators(page) {
  async function exposure(key) {
    await page.keyboard.press(key)
    return page.evaluate(async () => {
      const image = document.getElementById('drive')
      const probe = document.createElement('canvas')
      probe.width = 128
      probe.height = 80
      const ctx = probe.getContext('2d', { willReadFrequently: true })
      const high = [-Infinity, -Infinity],
        low = [Infinity, Infinity]
      const start = performance.now()
      // Reading a WebGL canvas can block for over a second on the first
      // frame. Sample both halves of a blink even on a slow GPU. Only
      // pixels on the road contribute to the brightness measurement.
      let frames = 0
      const phases = new Set()
      while (
        performance.now() - start < 8000 &&
        (performance.now() - start < 1140 || frames < 10 || phases.size < 2)
      ) {
        await new Promise(requestAnimationFrame)
        frames++
        phases.add(!!document.querySelector('#state .indicators.on'))
        ctx.drawImage(image, 0, 0, 128, 80)
        const data = ctx.getImageData(0, 52, 128, 14).data
        for (let side = 0; side < 2; side++) {
          let amber = 0
          for (let y = 0; y < 14; y++) {
            for (let x = 5; x < 54; x++) {
              const i = 4 * (y * 128 + (side ? 127 - x : x))
              amber += data[i] - data[i + 2]
            }
          }
          amber /= 14 * 49
          high[side] = Math.max(amber, high[side])
          low[side] = Math.min(amber, low[side])
        }
      }
      if (phases.size < 2) throw Error('Did not observe a full turn signal cycle')
      return high.map((v, side) => Math.round(v - low[side]))
    })
  }
  const l = await exposure('q')
  await page.keyboard.press('q')
  await page.waitForTimeout(300)
  const r = await exposure('e')
  const h = await exposure('v')
  await page.keyboard.press('v')
  console.log('Amber variation on each half of the road', { left: l, right: r, hazards: h })
  assert.ok(l[0] > 7 && l[0] > l[1] * 2)
  assert.ok(r[1] > 7 && r[1] > r[0] * 2)
  assert.ok(h[0] > 7 && h[1] > 7)
}
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  listen(page)
  if (url.startsWith('file:')) await page.context().setOffline(true)
  const key = page.keyboard
  await page.goto(url)
  await page.locator('#loading.done').waitFor({ state: 'attached', timeout: 60000 })
  await page.waitForTimeout(650)
  await snap(page, 'night')
  const gps = await page.textContent('#gps')
  assert.equal(gps, "9°23.236'E,45°36.713'N")
  assert.match(await page.textContent('#date'), /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)
  assert.equal(await page.locator('#assist').count(), 0)
  assert.equal(await page.inputValue('#traffic'), '2')
  assert.equal(await page.inputValue('#outbound'), '2')
  assert.equal(await page.inputValue('#bobblehead'), '2')
  await key.press('Escape')
  await page.click('#options')
  // Keep moving headlights out of the photometric indicator measurement.
  await page.selectOption('#traffic', '0')
  await page.selectOption('#outbound', '0')
  await page.selectOption('#bobblehead', '3')
  await page.waitForTimeout(400)
  await page.selectOption('#bobblehead', '1')
  await page.click('#resume')
  await key.press('i')
  await key.down('ArrowUp')
  await page.waitForTimeout(500)
  assert.equal(await page.textContent('#speed'), '0km/h')
  await key.up('ArrowUp')
  await key.press('i')
  await key.press('l')
  assert.equal(await page.textContent('#notice'), 'Headlights off')
  await checkIndicators(page)
  await key.press('l')
  assert.equal(await page.textContent('#notice'), 'Low beams')
  await key.press('l')
  assert.equal(await page.textContent('#notice'), 'High beams')
  await checkIndicators(page)
  await key.press('j')
  await page.waitForSelector('.policeToggle[aria-pressed="true"]')
  assert.equal(await page.getAttribute('#siren', 'aria-pressed'), 'false')
  await key.press('k')
  await page.waitForFunction(() => document.querySelector('#policePattern').textContent === 'Double pulse')
  await key.press('k')
  await page.waitForFunction(() => document.querySelector('#policePattern').textContent === 'Alternate')
  await key.press('n')
  await page.waitForSelector('#siren[aria-pressed="true"]')
  await snap(page, 'police-ui')
  await key.press('j')
  await page.waitForSelector('.policeToggle[aria-pressed="false"]')
  assert.equal(await page.getAttribute('#siren', 'aria-pressed'), 'false')
  await key.press('q')
  await page.waitForFunction(() => document.querySelectorAll('.indicators svg').length === 1)
  await key.press('v')
  await page.waitForFunction(() => document.querySelectorAll('.indicators svg').length === 2)
  await key.press('v')
  await key.down('w')
  await page.waitForFunction(() => parseInt(document.getElementById('speed').textContent) > 50, null, {
    timeout: 9000,
  })
  assert.notEqual(await page.textContent('#gps'), gps)
  await key.press('c')
  await page.waitForFunction(() => document.getElementById('state').textContent.includes('Cruise'))
  await key.up('w')
  await page.waitForTimeout(135)
  assert.match(await page.textContent('#state'), /Cruise/)
  await key.press('c')
  await page.click('[data-action="Escape"].controlKey')
  await page.waitForTimeout(290)
  const speed = await page.textContent('#speed')
  await snap(page, 'menu')
  assert.equal(await page.textContent('#speed'), speed)
  await page.click('#gamepad')
  await page.click('#options')
  assert.equal(await page.inputValue('#filter'), '23')
  assert.equal(await page.inputValue('#bloom'), '64')
  await page.selectOption('#traffic', '3')
  await page.selectOption('#outbound', '3')
  await page.selectOption('#bobblehead', '2')
  await page.selectOption('#weather', 'Rain shower')
  await page.click('#resume')
  await page.waitForTimeout(530)
  await snap(page, 'rain')
  await key.press('Escape')
  await page.click('#options')
  await page.selectOption('#weather', 'Thunderstorm')
  await page.click('#resume')
  await page.waitForTimeout(760)
  await snap(page, 'storm')
  await key.press('Escape')
  await page.click('#options')
  await page.selectOption('#weather', '')
  await page.click('[data-period="1"]')
  assert.equal(await page.getAttribute('[data-period="1"]', 'aria-pressed'), 'true')
  await page.click('#resume')
  await page.waitForTimeout(370)
  await snap(page, 'day')
  await key.down('Space')
  await page.waitForFunction(() => document.getElementById('speed').textContent === '0km/h', null, {
    timeout: 9000,
  })
  await key.up('Space')
  await key.down('s')
  await page.waitForFunction(() => document.getElementById('state').textContent === 'Reverse', null, {
    timeout: 3000,
  })
  await key.up('s')
  await key.press('r')
  await key.press('c')
  await page.waitForFunction(() => parseInt(document.getElementById('speed').textContent) > 49, null, {
    timeout: 8000,
  })
  assert.match(await page.textContent('#state'), /Cruise.*60 km\/h/)
  await key.down('a')
  await page.waitForTimeout(180)
  await key.up('a')
  assert.doesNotMatch(await page.textContent('#state'), /Cruise/)
  await key.press('m')
  assert.match(await page.getAttribute('button[data-action="KeyM"]', 'title'), /Enable sound/)
  await key.press('u')
  await page.waitForTimeout(250)
  assert.equal(await page.locator('#tools').isVisible(), false)
  assert.equal(await page.locator('#stamp').isVisible(), true)
  await key.press('u')
  await key.press('Escape')
  await page.waitForSelector('dialog[open]')
  await page.click('#roads')
  assert.equal(await page.getAttribute('[data-road="trip"]', 'aria-pressed'), 'true')
  assert.equal(
    await page.locator('[data-road] img').evaluateAll(list => list.filter(i => i.naturalWidth).length),
    3,
  )
  await page.click('#options')
  await page.uncheck('#cycle')
  await page.click('[data-period="1"]')
  await page.selectOption('#weather', '')
  await key.press('Escape')
  await page.waitForSelector('dialog:not([open])', { state: 'attached' })
  await key.press('r')
  for (const [id, name] of [
    ['canyon', 'Red Canyon'],
    ['coast', 'Pacific Coast'],
  ]) {
    await key.press('g')
    assert.equal(await page.textContent('#notice'), name)
    await page.waitForTimeout(380)
    await snap(page, 'offline-' + id)
    await key.press('Escape')
    await page.click('#roads')
    assert.equal(await page.getAttribute('[data-road="' + id + '"]', 'aria-pressed'), 'true')
    await page.click('#resume')
  }
  if (url.startsWith('file:')) {
    assert.ok(
      page.workers().some(w => /^(blob:|data:)/.test(w.url())),
      'inline scenery worker',
    )
  }
  console.log(
    'Desktop, keyboard, overlays, headlights, ignition, reverse, cruise, settings, roads and pause passed.',
  )
  await page.close()
  const mobile = await browser.newPage({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
  })
  listen(mobile)
  await mobile.goto(url)
  await mobile.locator('#loading.done').waitFor({ state: 'attached', timeout: 60000 })
  await mobile.waitForTimeout(550)
  const hazard = mobile.locator('.accessories [data-action="KeyV"]')
  await hazard.tap()
  await mobile.waitForSelector('.accessories [data-action="KeyV"][aria-pressed="true"]')
  await mobile.waitForFunction(() => document.querySelectorAll('.indicators svg').length === 2)
  await hazard.tap()
  await mobile.tap('.accessories [data-action="KeyZ"]')
  assert.equal(await mobile.textContent('#notice'), 'Wipers on')
  await mobile.tap('.accessories [data-action="KeyZ"]')
  await mobile.tap('.accessories [data-action="KeyZ"]')
  assert.equal(await mobile.textContent('#notice'), 'Wipers auto')
  await mobile.tap('.accessories [data-action="KeyL"]')
  assert.equal(await mobile.textContent('#notice'), 'Headlights off')
  await mobile.tap('.accessories [data-action="KeyL"]')
  await mobile.tap('.accessories [data-action="KeyL"]')
  const b = await mobile.locator('.pads [data-action="KeyW"]').boundingBox()
  const touch = await mobile.context().newCDPSession(mobile)
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }],
  })
  await mobile.waitForFunction(() => parseInt(document.getElementById('speed').textContent) > 20, null, {
    timeout: 5000,
  })
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await snap(mobile, 'touch')
  await mobile.tap('#tools .controlKey')
  await mobile.waitForSelector('dialog[open]')
  await mobile.tap('#resume')
  console.log('Touch controls passed.')
  assert.deepEqual(failures, [])
} finally {
  if (failures.length) console.error(failures.slice(0, 4))
  await browser.close()
}
