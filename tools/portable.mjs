// Make a self-contained, double-clickable copy. The normal site still gets split,
// cacheable assets. Both builds compile the same game.
import { build } from 'vite'
import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises'
const load = f => readFile(f, 'utf8')
const data = async (file, mime) => 'data:' + mime + ';base64,' + (await readFile(file)).toString('base64')
const dir = 'public/forest/'
const media = {}
for (const file of await readdir(dir)) {
  if (file.endsWith('.webp') || file.endsWith('.glb')) {
    media[file] = await data(dir + file, file.endsWith('.webp') ? 'image/webp' : 'model/gltf-binary')
  }
}
const { output } = await build({
  configFile: false,
  publicDir: false,
  logLevel: 'error',
  base: './',
  plugins: [
    {
      name: 'embed-forest',
      enforce: 'pre',
      transform(code, id) {
        if (!id.endsWith('assets.ts') || !code.includes('const assetUrl')) return
        return code.replace(
          /const assetUrl\s*=.+/,
          'const embedded:Record<string,string>=' +
            JSON.stringify(media) +
            '\nconst assetUrl=(file:string)=>embedded[file]',
        )
      },
    },
  ],
  build: {
    write: false,
    modulePreload: false,
    assetsInlineLimit: 10000000,
    cssCodeSplit: false,
    target: 'es2022',
    rolldownOptions: { output: { codeSplitting: false } },
  },
})
const scripts = output.filter(f => f.type === 'chunk')
if (scripts.length !== 1) throw Error('Expected a single JavaScript file')
const code = scripts[0].code.replaceAll(/<\/script/gi, '<\\/script')
const css = output.find(f => f.fileName.endsWith('.css')).source
const credits = (
  await Promise.all((await readdir(dir)).filter(f => f.endsWith('.txt')).map(f => load(dir + f)))
).join('\n\n')
const html = (await load('index.html'))
  .replace('./record.svg', await data('public/record.svg', 'image/svg+xml'))
  .replace('</head>', () => '<style>' + css + '</style></head>')
  .replace(
    '<script type="module" src="/src/main.ts"></script>',
    () => '<script type="module">' + code + '</script>',
  )
  .replace('</html>', () => '<!--\n' + credits.replaceAll('--', '—') + '\n-->\n</html>')
if (!html.includes('data:model/gltf-binary;base64,')) throw Error('Missing forest assets')
await mkdir('portable', { recursive: true })
await writeFile('portable/chilldrive.html', html)
console.log('portable/chilldrive.html  ' + (html.length / 1e6).toFixed(2) + ' MB')
