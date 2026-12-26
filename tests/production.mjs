// Serve only dist so local tools and the development server cannot hide
// a missing model, a bad public URL or a stale output directory.
import { preview } from 'vite'
import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const server = await preview({
  configFile: false,
  logLevel: 'error',
  preview: { host: '127.0.0.1', port: 5391, open: false },
})
const url = server.resolvedUrls.local[0]
const errors = []
let browser
try {
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, acceptDownloads: true })
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.location().url.slice(0, 100) + ' ' + m.text().slice(0, 240))
  })
  page.on('response', r => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url().slice(0, 140))
  })
  const urls = new Set()
  page.on('request', r => {
    if (r.url().startsWith('http')) urls.add(r.url())
  })
  await page.goto(url + '?road=canyon&sky=midday&toy=deadpool', { timeout: 90000 })
  await page.locator('#loading.done').waitFor({ state: 'attached', timeout: 90000 })
  assert.equal(await page.inputValue('#bobblehead'), '3')
  assert.equal(await page.evaluate(() => typeof window.sim), 'undefined')
  assert.ok(urls.has(url + 'forest/deadpool.glb'))
  assert.ok(urls.has(url + 'forest/fleet.glb'))
  assert.ok(!urls.has(url + 'models/ghost.glb'), 'the game builds Ghost procedurally')
  await page.keyboard.press('c')
  await page.waitForFunction(() => parseInt(document.getElementById('speed').textContent) > 12, null, {
    timeout: 25000,
  })
  console.log('Game loaded and driving')
  await page.goto(url + 'figures/#deadpool', { timeout: 90000 })
  await page.locator('#status').waitFor({ state: 'hidden', timeout: 90000 })
  assert.equal(await page.getAttribute('#deadpool', 'aria-pressed'), 'true')
  for (const [id, path] of [
    ['deadpool', 'forest/deadpool.glb'],
    ['ghost', 'models/ghost.glb'],
  ]) {
    await page.click('#' + id)
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#download')])
    assert.ok((await readFile(await download.path())).equals(await readFile('public/' + path)))
    console.log('Verified ' + path)
  }
  assert.ok(
    [...urls].every(u => u.startsWith(url)),
    'All runtime resources should be served from this build',
  )
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}
