import { chromium } from 'playwright'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
const s = await createServer({ logLevel: 'error', server: { host: '127.0.0.1', port: 5314, hmr: false } })
await s.listen()
const b = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true })
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  p.on('pageerror', e => errors.push(e.message))
  p.on('console', m => {
    if (m.type() === 'error' || /INVALID_|Shader Error/.test(m.text())) errors.push(m.text().slice(0, 400))
  })
  await p.goto(s.resolvedUrls.local[0] + '?test&sky=midday&road=island&toy=off')
  await p.waitForFunction(
    () => window.view && window.controls && document.querySelector('#loading.done'),
    null,
    { timeout: 70000 },
  )
  const data = await p.evaluate(async () => {
    controls.paused = true
    const { island } = await import('/src/island.ts')
    const { StreetModels } = await import('/src/street-models.ts')
    const { geometryFromSurface } = await import('/src/world.ts')
    const { residence } = await import('/src/houses.ts')
    const T = await import('/node_modules/three/build/three.module.js')
    const source = await import('/src/shaders/world.vert?raw')
    // Match the real world projection, replacing only shading so animated
    // lamps, lens noise and changing shadows can't mask a depth conflict.
    const mat = new T.ShaderMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      vertexShader: source.default,
      fragmentShader:
        'varying vec3 vC;void main(){float f=floor(vC.r); gl_FragColor=vec4(f==5.||f==6.||f==7.?1.:0.,f==32.?1.:0.,f==36.||f==37.?1.:0.,1.);}',
    })
    const w = island(),
      gl = view.renderer,
      scene = new T.Scene(),
      cam = view.camera.clone()
    const size = 112
    const target = new T.WebGLRenderTarget(size, size)
    target.depthTexture = new T.DepthTexture(size, size, T.UnsignedIntType)
    const previous = gl.getRenderTarget()
    gl.setRenderTarget(target)
    const rows = []
    const a = new Uint8Array(size * size * 4),
      ref = a.slice()
    function capture(out, near) {
      cam.near = near
      cam.updateProjectionMatrix()
      gl.render(scene, cam)
      gl.readRenderTargetPixels(target, 0, 0, size, size, out)
    }
    function measure(name, surface, pos, facing, width, channel) {
      const mesh = new T.Mesh(geometryFromSurface(surface), mat)
      scene.add(mesh)
      const near = view.camera.near
      let missing = 0,
        excess = 0,
        samples = 0,
        worst = 0,
        frames = 0
      for (const d of [65.12, 93.4, 117.38, 144.63, 159.13])
        for (let j = 0; j < 5; j++) {
          const z = d - j * 0.073,
            angle = facing + 0.12 + 0.086 * j
          cam.position.set(pos.x - z * Math.sin(angle), pos.y - 0.8, pos.z + z * Math.cos(angle))
          cam.lookAt(pos.x, pos.y, pos.z)
          cam.aspect = 1
          // Narrow the crop, preserving the depth of each surface.
          cam.fov = (2 * Math.atan((width * 0.5) / z) * 180) / Math.PI
          capture(a, near)
          // A long near distance only for the reference increases depth precision
          // while leaving x/y projection and visibility unchanged.
          capture(ref, 14)
          let n = 0,
            loss = 0
          for (let i = channel; i < a.length; i += 4) {
            if (ref[i] > 0) {
              n++
              if (!a[i]) loss++
            } else if (a[i]) excess++
          }
          if (!n) continue
          worst = Math.max(worst, loss / n)
          missing += loss
          samples += n
          frames++
        }
      rows.push({
        name,
        near,
        frames,
        samples,
        missing,
        excess,
        hidden: +((100 * missing) / samples).toFixed(3),
        worst: +(100 * worst).toFixed(2),
      })
      scene.remove(mesh)
      mesh.geometry.dispose()
    }
    for (const kind of ['board', 'limit', 'works', 'chevron']) {
      const f = w.fixtures.find(v => v.kind === kind && v.side === -1)
      const models = new StreetModels()
      models.add(f)
      const surface = models.finish()
      measure(
        kind,
        surface,
        { x: f.x, y: f.y + (kind === 'board' ? 2.36 : kind === 'limit' ? 1.96 : 1.54), z: f.z },
        Math.atan2(f.sin, f.cos),
        kind === 'board' ? 5 : 2,
        kind === 'chevron' ? 2 : 1,
      )
      if (kind === 'works')
        measure(
          'barricade',
          surface,
          { x: f.x, y: f.y + 0.64, z: f.z },
          Math.atan2(f.sin, f.cos) + Math.PI * 0.5,
          3,
          2,
        )
    }
    for (const coast of [true, false]) {
      const lot = w.lots.find(l => l.plot.coastal === coast)
      const r = lot.plot.frame
      const surf = residence(lot.plot, 0)
      measure(
        coast ? 'villa' : 'house',
        surf,
        { x: lot.center.x, y: lot.plot.y + 3.7, z: lot.center.z },
        r.yaw + Math.PI * 0.5 * lot.plot.side,
        18,
        0,
      )
    }
    mat.dispose()
    target.dispose()
    gl.setRenderTarget(previous)
    return rows
  })
  console.table(data)
  assert.deepEqual(errors, [])
  for (const row of data) {
    assert.equal(row.frames, 25, row.name + ' needs a visible target in every reference frame')
    assert.ok(row.samples > 1000, row.name + ' needs enough visible reference pixels')
    assert.ok((row.missing + row.excess) / row.samples < 0.006, row.name + ' changes surface at distance')
    assert.ok(row.worst < 5, row.name + ' has a frame with severe depth fighting')
  }
} finally {
  await b.close()
  await s.close()
}
