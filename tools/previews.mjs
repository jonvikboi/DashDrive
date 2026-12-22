// Render the route picker from the same WebGL build as the drive itself.
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
const server = await createServer({
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 5318, hmr: false },
})
await server.listen()
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true })
try {
  await mkdir('src/previews', { recursive: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto(server.resolvedUrls.local[0] + '?test&toy=raccoon')
  await page.waitForFunction(() => !!window.view)
  await page.evaluate(async () => {
    controls.paused = true
    view.motion = false
    view.quality = 2
    view.resize()
    sim.cycle = false
    sim.time = 21
    sim.traffic.density = 0
    sim.outbound.density = 0
  })
  for (const [route, day, s, heading] of [
    ['forest', 5.8, 29, -0.29],
    ['canyon', 6, 5, 0],
    ['coast', 6, 0, -0.135],
  ]) {
    const data = await page.evaluate(
      async ([route, h, s, angle]) => {
        const { road } = await import('/src/route.ts')
        sim.selectRoute(route)
        sim.hour = h
        sim.s = s
        sim.heading = angle
        sim.frame = road(s, route)
        view.draw(sim)
        const frame = document.querySelector('#drive')
        const cv = document.createElement('canvas')
        cv.width = 480
        cv.height = 270
        const ctx = cv.getContext('2d')
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(frame, 0, 0, cv.width, cv.height)
        return cv.toDataURL('image/webp', 0.88).split(',')[1]
      },
      [route, day, s, heading],
    )
    await writeFile('src/previews/' + route + '.webp', Buffer.from(data, 'base64'))
  }
} finally {
  await browser.close()
  await server.close()
}
