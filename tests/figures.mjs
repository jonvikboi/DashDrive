import { chromium } from 'playwright'
import { mkdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true })
const errors = []
await mkdir('work/checks', { recursive: true })
try {
  const p = await browser.newPage({
    viewport: { width: 1350, height: 920 },
    offline: true,
    acceptDownloads: true,
  })
  p.on('console', m => {
    if (['error', 'warning'].includes(m.type()) && !m.text().includes('ReadPixels'))
      errors.push(m.text().slice(0, 425))
  })
  p.on('pageerror', err => errors.push(err.message))
  await p.goto(pathToFileURL(resolve('portable/chilldrive - Figures.html')).href)
  await p.waitForFunction(
    () =>
      document.getElementById('status').hidden ||
      document.getElementById('status').textContent.includes('could not load'),
  )
  assert.deepEqual(errors, [])
  async function snap(file) {
    const buf = await p.screenshot({ path: 'work/checks/view-' + file + '.jpg', quality: 95 })
    return sharp(buf).resize(360, 244).removeAlpha().raw().toBuffer()
  }
  function delta(a, b) {
    let n = 0
    for (let i = 0; i < a.length; i++) n += Math.abs(a[i] - b[i])
    return n / a.length
  }
  for (const id of ['ghost', 'deadpool']) {
    await p.click('#' + id)
    assert.equal(await p.getAttribute('#' + id, 'aria-pressed'), 'true')
    const initial = await snap(id)
    const [file] = await Promise.all([p.waitForEvent('download'), p.click('#download')])
    const path = 'portable/' + file.suggestedFilename()
    const src = await readFile(path)
    assert.ok(src.equals(await readFile(await file.path())))
    const meta = JSON.parse(src.toString('utf8', 20, 20 + src.readUInt32LE(12)))
    assert.equal(meta.animations[0].name, 'Bobble')
    if (id === 'deadpool') {
      assert.equal(meta.skins[0].joints.length, 4)
      assert.equal(meta.animations[0].channels.length, 3)
    }
    await p.click('#bobble')
    await p.waitForTimeout(95)
    const moving = await snap(id + '-nod')
    const change = delta(initial, moving)
    console.log(id, 'swing', change)
    assert.ok(change > 0.4)
    await p.click('#reset')
    await p.mouse.move(640, 401)
    await p.mouse.down()
    await p.mouse.move(356, 411, { steps: 10 })
    await p.mouse.up()
    await p.waitForTimeout(710)
    assert.ok(delta(await snap(id + '-turn'), initial) > 2)
    await p.click('#reset')
  }
  for (const [width, height] of [
    [390, 844],
    [820, 390],
    [320, 568],
  ]) {
    await p.setViewportSize({ width, height })
    for (const id of ['ghost', 'deadpool']) {
      await p.click('#' + id)
      await snap(id + '-' + width)
      assert.ok(
        await p.evaluate(() =>
          [...document.querySelectorAll('button, #download')].every(el => {
            const box = el.getBoundingClientRect()
            return (
              box.width > 0 &&
              box.left >= 0 &&
              box.right <= innerWidth &&
              box.top >= 0 &&
              box.bottom <= innerHeight
            )
          }),
        ),
      )
    }
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
