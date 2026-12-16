// Capture real WebGL output at fixed poses so the dry/rain comparison
// measures only the extra light scattered by the windscreen.
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

await mkdir('work/checks', { recursive: true })
const server = await createServer({
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 5292, hmr: false },
})
await server.listen()
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true })
const errors = []
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  p.on('pageerror', err => errors.push(err.message))
  p.on('console', msg => {
    if (msg.type() === 'error') errors.push(msg.text().slice(0, 450))
  })
  await p.goto(server.resolvedUrls.local[0] + '?test')
  await p.waitForFunction(() => !!window.view)
  await p.evaluate(async () => {
    window.pathMath = await import('/src/route.ts')
    controls.paused = true
    sim.outbound.density = 0
    view.motion = false
    view.quality = 1
    view.resize()
    sim.time = 22
    window.driverCanvas = document.querySelector('#drive')
    const tmp = document.createElement('canvas')
    tmp.width = 480
    tmp.height = 270
    const ctx = tmp.getContext('2d', { willReadFrequently: true })
    window.measure = (bounds, weight = [0.25, 0.65, 0.1]) => {
      ctx.drawImage(driverCanvas, 0, 0, 480, 270)
      const pixels = ctx.getImageData(...bounds).data
      let sum = 0
      for (let i = 0; i < pixels.length; i += 4)
        sum += pixels[i] * weight[0] + pixels[i + 1] * weight[1] + pixels[i + 2] * weight[2]
      return (sum * 4) / pixels.length
    }
  })
  const scene = async (name, car, rain, lights, s = 40, shape = 1, dist = 14, bloom = 0.64) => {
    const { frame, ...metrics } = await p.evaluate(
      ({ car, rain, lights, s, shape, dist, bloom }) => {
        sim.s = s
        sim.frame = pathMath.road(s)
        sim.lateral = -1.88
        sim.lights = lights
        sim.events.rain = rain
        sim.events.wet = 0.14 + 0.86 * rain
        sim.hour = 0
        view.bloomAmount = bloom
        sim.traffic.cars = car
          ? [{ s: s + dist, lateral: 1.93, speed: 22, lane: 1.93, tint: 0.79, shape, paint: 1 }]
          : []
        view.draw(sim)
        const frame = driverCanvas.toDataURL('image/jpeg', 0.94).split(',')[1]
        const road = measure([144, 152, 270, 57])
        const face = measure([138, 89, 81, 74])
        const region = [219, 93, 136, 71]
        const normal = measure(region)
        const tint = measure([28, 133, 424, 74], [1, 0, -1])
        const left = measure([28, 135, 133, 71], [1, 0, -1])
        const right = measure([319, 135, 133, 71], [1, 0, -1])
        const calls = view.stats.calls
        // Isolate the optical scatter. Leave the bulbs and their beams in place.
        const uniforms = view.tapeMat.uniforms
        const saved = uniforms.uCars
        uniforms.uCars = { value: 0 }
        view.draw(sim)
        const scatter = normal - measure(region)
        uniforms.uCars = saved
        return { frame, road, scatter, face, tint, left, right, calls }
      },
      { car, rain, lights, s, shape, dist, bloom },
    )
    await writeFile('work/checks/' + name + '.jpg', Buffer.from(frame, 'base64'))
    return metrics
  }
  const dark = await scene('no-traffic', false, 0, 0)
  const dry = await scene('dry-pass', true, 0, 0)
  const wet = await scene('wet-pass', true, 1, 0)
  const plain = await scene('dull-sign', false, 0, 0, 78)
  const dim = await scene('unbloomed-sign', false, 0, 2, 78, 0, 14, 0)
  const lit = await scene('bright-sign', false, 0, 2, 78)
  await scene('paired-lights', true, 0.58, 1, 77, 2, 12)
  await scene('crest', true, 0.87, 1, 251, 0, 26)
  await scene('next-section', true, 0.87, 1, 258, 1, 14)
  await p.evaluate(() => {
    sim.police.toggle()
    sim.police.step(0.154)
  })
  const red = await scene('patrol-red', false, 0.75, 1, 77)
  await scene('patrol-red-main', true, 0.74, 2, 77)
  await scene('patrol-red-dark', false, 0, 0)
  await p.evaluate(() => sim.police.step(0.49))
  const blue = await scene('patrol-blue', false, 0.75, 1, 77)
  await scene('patrol-blue-main', true, 0.74, 2, 77)
  await scene('patrol-blue-dark', false, 0, 0)
  await p.evaluate(() => {
    sim.police.toggle()
    sim.speed = 25
    sim.runoff = 0.28
  })
  await scene('rain-90', false, 1, 2, 49)
  await p.evaluate(() => {
    sim.stroke = 0.207
    sim.hasSwept = true
    sim.parkedFor = 0
    sim.wipe = 0.5 - 0.5 * Math.cos(2 * Math.PI * sim.stroke)
  })
  await scene('wipers-90', true, 1, 2, 78)
  await p.evaluate(() => {
    sim.parkedFor = 3
    sim.wipe = 0
    sim.speed = 0
  })
  await scene('rain-0', false, 1, 2, 49)
  // Isolate the falling 3D layer from the drops on the glass. Measure the
  // dominant orientation of the trails on each side of a parked/moving car.
  const rainChecks = await p.evaluate(() => {
    // Use the initial straight heading. Around a bend the world-space wind
    // can blow nearly along the road, reversing the tilt on one side.
    sim.s = 0
    sim.frame = pathMath.road(0)
    const sheet = view.rain.sheet
    const canvas = document.createElement('canvas')
    const w = (canvas.width = driverCanvas.width),
      h = (canvas.height = driverCanvas.height)
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    const capture = () => {
      view.draw(sim)
      ctx.drawImage(driverCanvas, 0, 0)
      return ctx.getImageData(0, 0, w, h).data
    }
    return [0, 25].map(speed => {
      sim.speed = speed
      sheet.layers.set(1)
      const rain = capture()
      const calls = view.stats.calls
      // Visibility on the colour camera only. Shadows are unaffected.
      sheet.layers.disableAll()
      const base = capture()
      sheet.layers.set(1)
      const extra = calls - view.stats.calls
      const delta = i => rain[i * 4 + 1] - base[i * 4 + 1]
      function slope(x0, x1) {
        let xx = 0,
          yy = 0,
          xy = 0
        for (let y = Math.round(0.12 * h); y < 0.78 * h; y++) {
          for (let x = Math.round(x0 * w); x < x1 * w; x++) {
            const i = y * w + x
            const dx = delta(i + 1) - delta(i - 1)
            const dy = delta(i + w) - delta(i - w)
            xx += dx * dx
            yy += dy * dy
            xy += dx * dy
          }
        }
        return (Math.atan2(-2 * xy, xx - yy) * 90) / Math.PI
      }
      return { extra, left: slope(0.1, 0.44), right: slope(0.56, 0.9) }
    })
  })
  console.log('Rain streak angles from vertical at 0 and 90 km/h', rainChecks)
  assert.ok(
    rainChecks.every(r => r.extra === 1),
    'Falling rain takes exactly one extra draw call',
  )
  assert.ok(rainChecks[0].left > 5 && rainChecks[0].right > 5, 'Rain must slant across the view at rest')
  assert.ok(rainChecks[1].right - rainChecks[1].left > 30, 'Rain must fan out with forward motion')
  await p.evaluate(() => {
    sim.speed = 0
  })
  console.log({ dark, dry, wet, lit, red, blue })
  assert.ok(
    red.tint > blue.tint + 12 && red.left > red.right + 4 && blue.left > blue.right + 4,
    'Red and blue must wash the correct sides of the actual scene',
  )
  const periods = await p.evaluate(() => {
    sim.traffic.cars = []
    sim.time = 12
    sim.s = 70
    sim.frame = pathMath.road(sim.s)
    sim.lateral = -1.88
    sim.events.clear()
    sim.lights = 2
    const modes = []
    for (let i = 0; i < 4; i++) {
      sim.setPeriod(i)
      view.draw(sim)
      modes.push({
        sky: measure([175, 25, 138, 66]),
        road: measure([177, 155, 144, 65]),
        colour: measure([175, 25, 138, 66], [1, 0, -1]),
        frame: driverCanvas.toDataURL('image/jpeg', 0.94).split(',')[1],
      })
    }
    return modes
  })
  for (const [id, value] of periods.entries()) {
    await writeFile('work/checks/period-' + id + '.jpg', Buffer.from(value.frame, 'base64'))
  }
  console.log(
    'Sky sequence',
    periods.map(({ frame, ...values }) => values),
  )
  assert.ok(
    periods[1].sky > periods[0].sky + 30 &&
      Math.abs(periods[1].sky - periods[2].sky) > 5 &&
      periods[3].colour > periods[2].colour + 5,
  )
  assert.deepEqual(errors, [])
  assert.ok(dry.road > dark.road + 6, 'Oncoming headlights must illuminate the road')
  assert.ok(dry.scatter > 0.05, 'Dry glass catches a little headlight glare')
  assert.ok(wet.scatter > dry.scatter * 1.12, 'Rain should strengthen the glare')
  assert.ok(
    plain.face + 5 < lit.face && lit.face > dim.face + 1,
    'The sign should reflect and bloom under high beams',
  )
} finally {
  await browser.close()
  await server.close()
}
