import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { mkdir } from 'node:fs/promises'
await mkdir('work/checks', { recursive: true })
const b = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true })
const errors = []
try {
  const p = await b.newPage({ viewport: { width: 960, height: 540 } })
  p.on('pageerror', e => errors.push(e.message))
  await p.addInitScript(() => {
    const pad = {
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    }
    window.pad = pad
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad, null, null, null] })
  })
  await p.goto(pathToFileURL(resolve('portable/DashDrive.html')).href)
  await p.locator('#loading.done').waitFor({ state: 'attached' })
  await p.mouse.click(400, 270)
  const press = async (k, val) =>
    p.evaluate(
      ({ k, val }) => {
        pad.buttons[k] = { pressed: val > 0.5, value: val }
        // Gamepads are polled at frame boundaries, including during shader warm-up.
        return new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done())))
      },
      { k, val },
    )
  const tap = async k => {
    await press(k, 1)
    await press(k, 0)
  }
  await tap(8)
  assert.equal(await p.getAttribute('.policeToggle', 'aria-pressed'), 'true')
  await press(8, 1)
  await tap(2)
  await press(8, 0)
  assert.equal(await p.textContent('#policePattern'), 'Double pulse')
  await press(8, 1)
  await tap(3)
  await press(8, 0)
  assert.equal(await p.getAttribute('#siren', 'aria-pressed'), 'true')
  assert.equal(await p.textContent('#speed'), '0km/h')
  await tap(8)
  assert.equal(await p.getAttribute('#siren', 'aria-pressed'), 'false')
  assert.equal(await p.getAttribute('.policeToggle', 'aria-pressed'), 'false')
  await tap(4)
  assert.equal(await p.locator('.indicators svg').count(), 1)
  await tap(13)
  assert.equal(await p.locator('.indicators svg').count(), 2)
  await tap(13)
  await tap(2)
  assert.equal(await p.textContent('#notice'), 'Headlights off')
  await tap(2)
  await tap(2)
  await tap(14)
  assert.equal(await p.textContent('#notice'), 'Wipers on')
  await tap(14)
  await tap(14)
  await tap(15)
  assert.equal(await p.textContent('#notice'), 'Midday')
  for (const name of ['Overcast', 'Sunset', 'Midnight']) {
    await tap(15)
    assert.equal(await p.textContent('#notice'), name)
  }
  for (const name of ['Road trip', 'Red Canyon', 'Pacific Coast', 'Pine Forest', 'Meridian Island']) {
    await press(8, 1)
    await tap(15)
    await press(8, 0)
    assert.equal(await p.textContent('#notice'), name)
    assert.equal(await p.getAttribute('.policeToggle', 'aria-pressed'), 'false')
  }
  for (const key of ['ShiftLeft', 'ShiftRight']) {
    await p.keyboard.down(key)
    await p.waitForSelector('#state .boosting')
    await p.keyboard.up(key)
    await p.waitForSelector('#state .boosting', { state: 'detached' })
    await tap(1)
  }
  await press(7, 1)
  await press(8, 1)
  await p.waitForSelector('#state .boosting')
  await press(8, 0)
  await p.waitForSelector('#state .boosting', { state: 'detached' })
  assert.equal(await p.getAttribute('.policeToggle', 'aria-pressed'), 'false')
  await p.waitForFunction(() => parseInt(document.querySelector('#speed').textContent) > 25)
  await press(7, 0)
  await press(0, 1)
  await p.waitForFunction(() => document.querySelector('#speed').textContent === '0km/h')
  await press(0, 0)
  await tap(3)
  await p.waitForFunction(() => document.querySelector('#state').textContent.includes('Cruise'))
  await tap(9)
  assert.ok(await p.locator('#gamepad-page').isVisible())
  await tap(9)
  await tap(1)
  await p.waitForFunction(() => document.querySelector('#speed').textContent === '0km/h')
  console.log('Simulated standard controller bindings passed')
  await p.close()
  const mobile = await b.newPage({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } })
  mobile.on('pageerror', e => errors.push(e.message))
  await mobile.goto(pathToFileURL(resolve('portable/DashDrive.html')).href)
  await mobile.locator('#loading.done').waitFor({ state: 'attached' })
  const boostButton = await mobile.locator('#touch .nitro').boundingBox()
  const touch = await mobile.context().newCDPSession(mobile)
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: boostButton.x + boostButton.width / 2, y: boostButton.y + boostButton.height / 2 }],
  })
  await mobile.waitForSelector('#state .boosting')
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await mobile.waitForSelector('#state .boosting', { state: 'detached' })
  await mobile.tap('.accessories [data-action="KeyV"]')
  await mobile.tap('.policeToggle')
  await mobile.tap('#patrol [data-action="KeyK"]')
  await mobile.waitForFunction(() => document.querySelector('#policePattern').textContent === 'Double pulse')
  await mobile.tap('#siren')
  await mobile.waitForSelector('#siren[aria-pressed="true"]')
  for (const [w, h] of [
    [320, 568],
    [390, 844],
    [568, 320],
    [720, 405],
    [844, 390],
    [915, 412],
  ]) {
    await mobile.setViewportSize({ width: w, height: h })
    await mobile.waitForTimeout(370)
    const clip = await mobile.evaluate(() => {
      const els = [
        ...document.querySelectorAll(
          '#tools button, #touch button, #stamp > *, #state, .recording, #mini-map',
        ),
      ].filter(e => e.getClientRects().length)
      const boxes = els.map(el => el.getBoundingClientRect())
      const bad = []
      for (let i = 0; i < boxes.length; i++) {
        const rect = boxes[i]
        if (rect.left < -0.5 || rect.right > innerWidth + 0.5 || rect.width === 0)
          bad.push(els[i].title || els[i].id)
        for (let j = 0; j < i; j++) {
          const b = boxes[j]
          if (b.left < rect.right && b.right > rect.left && b.top < rect.bottom && b.bottom > rect.top)
            bad.push((els[i].title || els[i].id) + ' - ' + (els[j].title || els[j].id))
        }
      }
      return bad
    })
    assert.deepEqual(clip, [], 'Layout collision at ' + w + 'x' + h + ' ' + clip)
    console.log(w + 'x' + h + ' touch layout passed')
    await mobile.screenshot({ path: 'work/checks/size' + w + '.jpg', quality: 90 })
  }
  await mobile.tap('.policeToggle')
  await mobile.locator('#patrol').waitFor({ state: 'hidden' })
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
