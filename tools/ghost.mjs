// Build the downloadable model from the same geometry used at runtime.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { build, createServer } from 'vite'
import assert from 'node:assert/strict'

const server = await createServer({
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 5386, hmr: false },
})
await server.listen()
let browser, ghost
try {
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true })
  const page = await browser.newPage()
  page.on('console', m => {
    if (m.type() === 'error' || m.type() === 'warning') console.log(m.text().slice(0, 350))
  })
  await page.route('**/blank', r =>
    r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Model export</title>' }),
  )
  await page.goto(server.resolvedUrls.local[0] + 'blank')
  ghost = await page.evaluate(async () => (await import('/tools/ghost-export.js')).makeModel())
  const data = Buffer.from(ghost, 'base64')
  assert.equal(data.toString('ascii', 0, 4), 'glTF')
  const meta = JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12)))
  assert.ok(meta.nodes.some(n => n.name === 'Ghost_Base'))
  assert.ok(meta.nodes.some(n => n.name === 'Ghost_Head'))
  assert.equal(meta.animations[0].name, 'Bobble')
  assert.equal(meta.images.length, 1)
  await mkdir('portable', { recursive: true })
  await mkdir('public/models', { recursive: true })
  await writeFile('public/models/ghost.glb', data)
  await writeFile('portable/chilldrive - Ghost.glb', data)
  console.log('Ghost', data.length, 'bytes,', meta.materials.length, 'materials')
} finally {
  await browser?.close()
  await server.close()
}

if (!process.argv.includes('--model-only')) {
  const { output } = await build({
    configFile: false,
    publicDir: false,
    logLevel: 'error',
    build: {
      write: false,
      modulePreload: false,
      target: 'es2022',
      rolldownOptions: { input: 'tools/figures.js', output: { codeSplitting: false } },
    },
  })
  const chunks = output.filter(f => f.type === 'chunk')
  assert.equal(chunks.length, 1)
  const js = chunks[0].code.replaceAll(/<\/script/gi, '<\\/script')
  const dp = await readFile('public/forest/deadpool.glb')
  await writeFile('portable/chilldrive - Deadpool.glb', dp)
  const deadpool = dp.toString('base64')
  const font = (
    await readFile('node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2')
  ).toString('base64')
  const notices = (
    await Promise.all(
      ['Three-LICENSE.txt', 'Inter-LICENSE.txt'].map(f => readFile('public/forest/' + f, 'utf8')),
    )
  ).join('\n')
  const html = (await readFile('figures/index.html', 'utf8'))
    .replace(
      '/record.svg',
      'data:image/svg+xml;base64,' + (await readFile('public/record.svg')).toString('base64'),
    )
    .replace(
      '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
      'data:font/woff2;base64,' + font,
    )
    .replace('</html>', () => '<!--\n' + notices.replaceAll('--', '—') + '\n-->\n</html>')
    .replace(
      '<script type="module" src="../tools/figures.js"></script>',
      () =>
        '<script type="module">window.figures=' +
        JSON.stringify({ ghost, deadpool }) +
        ';\n' +
        js +
        '</script>',
    )
  assert.ok(html.includes('window.figures='))
  await writeFile('portable/chilldrive - Figures.html', html)
  console.log('Figure viewer', html.length, 'bytes')
}
