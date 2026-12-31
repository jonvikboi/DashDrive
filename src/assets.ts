import * as T from 'three'
import { cols, rows, drawOddSigns } from './signs'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { deadpoolFigure } from './deadpool'
import { readFleet } from './vehicle'
import { LOT_LIGHTS } from './houses'
import { streetSigns } from './street-signs'
import vert from './shaders/world.vert?raw'
import { lighting as light } from './atmosphere'
import asphalt from './shaders/road.frag?raw'
import land from './shaders/land.frag?raw'
import ridges from './shaders/ridges.frag?raw'
import fixtures from './shaders/fixtures.frag?raw'
import details from './shaders/details.frag?raw'
import bulbsVertex from './shaders/bulbs.vert?raw'
import holiday from './shaders/holiday.glsl?raw'
import bulbsFragment from './shaders/bulbs.frag?raw'
import plant from './shaders/plant.frag?raw'

export type Maps = Record<string, T.Texture>
export type Models = Record<string, T.BufferGeometry>
export type Uniforms = Record<string, T.IUniform>
export type Materials = Record<string, T.ShaderMaterial>
const keys = [
  'asphalt',
  'normal',
  'surface',
  'gravel',
  'litter',
  'rock',
  'sandstone',
  'sediment',
  'granite',
  'cracks',
  'sand',
  'outcrop',
  'cliff',
  'brush',
  'bark',
  'birch',
  'aspen',
  'oak',
  'pine',
  'grass',
  'shrub',
  'boulder',
  'fern',
  'sky',
  'twilight',
  'night',
]

export async function loadAssets(progress: (n: number) => void) {
  const maps: Maps = {}
  const models: Models = {}
  const loader = new T.TextureLoader()
  let loaded = 0
  const advance = () => progress(++loaded / (keys.length + 3))
  const assetUrl = (file: string) => import.meta.env.BASE_URL + 'forest/' + file
  const all = keys.map(async key => {
    const texture = await loader.loadAsync(assetUrl(key + '.webp'))
    // Decode in parallel before the texture reaches the GL thread.
    await texture.image.decode()
    texture.wrapS = texture.wrapT = T.RepeatWrapping
    texture.anisotropy = ['asphalt', 'surface', 'gravel', 'normal'].includes(key) ? 4 : 1
    maps[key] = texture
    advance()
  })
  const gltf = new GLTFLoader().loadAsync(assetUrl('flora.glb')).then(g => {
    g.scene.traverse(o => {
      if (o instanceof T.Mesh) {
        models[o.name] = o.geometry
        o.geometry.computeBoundingBox()
      }
    })
    advance()
  })
  const toy = new GLTFLoader().loadAsync(assetUrl('deadpool.glb')).then(g => {
    const figure = deadpoolFigure(g.scene)
    advance()
    return figure
  })
  const traffic = new GLTFLoader().loadAsync(assetUrl('fleet.glb')).then(g => {
    const vehicles = readFleet(g.scene)
    // Include vehicle atlases in the renderer's startup upload budget.
    vehicles.forEach((car, i) => (maps['vehicle' + i] = car.map))
    advance()
    return vehicles
  })
  const [deadpool, vehicles] = await Promise.all([toy, traffic, gltf, ...all])
  maps.sign = signs()
  return { maps, models, deadpool, vehicles }
}
function signs() {
  const canvas = document.createElement('canvas')
  canvas.width = cols * 512
  canvas.height = rows * 512
  const g = canvas.getContext('2d')!
  for (let i = 0; i < 3; i++) {
    g.save()
    g.translate(i * 512 + 256, 256)
    if (i !== 0) g.scale(i === 2 ? -1 : 1, 1)
    const ink = '#171714',
      yellow = '#ffbf19'
    if (i === 0) {
      g.save()
      g.rotate(Math.PI / 4)
      g.fillStyle = yellow
      g.beginPath()
      g.roundRect(-178, -178, 356, 356, 22)
      g.fill()
      g.strokeStyle = ink
      g.lineWidth = 9
      g.beginPath()
      g.roundRect(-165, -165, 330, 330, 16)
      g.stroke()
      g.restore()
      g.strokeStyle = ink
      g.lineWidth = 40
      g.beginPath()
      g.moveTo(0, 149)
      g.lineTo(0, 108)
      g.bezierCurveTo(0, 67, -88, 57, -50, 13)
      g.bezierCurveTo(-18, -23, 89, -24, 33, -88)
      g.stroke()
      g.fillStyle = ink
      g.beginPath()
      g.moveTo(-20, -137)
      g.lineTo(12, -43)
      g.lineTo(79, -111)
      g.fill()
    } else {
      g.fillStyle = yellow
      g.beginPath()
      g.roundRect(-241, -249, 482, 498, 18)
      g.fill()
      g.fillStyle = ink
      g.beginPath()
      g.moveTo(176, -245)
      g.lineTo(-21, -245)
      g.lineTo(-199, 0)
      g.lineTo(-21, 245)
      g.lineTo(176, 245)
      g.lineTo(-2, 0)
      g.fill()
    }
    g.restore()
  }
  drawOddSigns(g)
  const map = new T.CanvasTexture(canvas)
  map.anisotropy = 4
  return map
}

export function shaders(u: Uniforms, t: Maps): Materials {
  const make = (frag: string, maps: Maps, defines: Record<string, number> = {}, tint?: number[]) => {
    const uniforms = { ...u, uTint: { value: new T.Vector3(...(tint ?? [1, 1, 1])) } }
    Object.assign(uniforms, Object.fromEntries(Object.entries(maps).map(([k, v]) => [k, { value: v }])))
    return new T.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: light + frag,
      uniforms,
      defines,
      side: T.DoubleSide,
      vertexColors: true,
    })
  }
  const mats: Materials = {
    road: make(asphalt, { tTar: t.asphalt, tSurface: t.surface, tGravel: t.gravel, tNormal: t.normal }),
    ridges: make(ridges, {
      tRock: t.rock,
      tGravel: t.gravel,
      tGranite: t.granite,
      tSandstone: t.sandstone,
      tSediment: t.sediment,
    }),
    land: make(
      land,
      {
        tLitter: t.litter,
        tRock: t.rock,
        tGravel: t.gravel,
        tSand: t.sand,
        tGranite: t.granite,
        tCracks: t.cracks,
      },
      { YARDS: 1 },
    ),
    fixtures: make(fixtures, { tSign: t.sign }),
    roadside: make(details, { tGravel: t.gravel, tSky: t.sky, tPanel: streetSigns() }, { ROADSIDE: 1 }),
    homes: make(
      holiday + '\n' + details,
      { tGravel: t.gravel, tSky: t.sky, tSprig: t.oak, tPine: t.pine },
      { LOT_LIGHTS },
    ),
    marine: make(details, { tGravel: t.gravel, tSky: t.sky }, { MARINE: 1 }),
    bulbs: new T.ShaderMaterial({
      uniforms: u,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneFactor,
      vertexShader: bulbsVertex,
      fragmentShader: bulbsFragment,
    }),
    glints: new T.ShaderMaterial({
      uniforms: u,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      // Preserve the surface mask in alpha when blending glints over wet tar.
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneFactor,
      vertexShader: `
        varying vec3 vP,vC;
        uniform vec2 uPixel;
        uniform float uDepth,uBloom;
        void main(){
          vP=position;
          vC=color;
          vec4 p=projectionMatrix*viewMatrix*vec4(position,1.);
          p.z-=.000028*p.w+.00092;
          gl_Position=p;
          gl_PointSize=clamp((.022+.42/max(5.,p.w))/uPixel.y,5.,74.);
          if(uDepth>.5||uBloom<.001||p.w>118.)gl_Position=vec4(2.,2.,2.,1.);
        }`,
      fragmentShader:
        light +
        `
        uniform float uBloom;
        void main(){
          vec3 l=lampSpace(vP);
          float light=beam(l)*lampVisibility(shadow(vP));
          if(light<.01)discard;
          vec2 p=2.*gl_PointCoord-1.;
          float d=dot(p,p);
          float iris=exp(-d*8.)*.29+exp(-d*69.)*1.75;
          iris+=.12*exp(-34.*abs(p.y)-3.4*abs(p.x));
          float response=smoothstep(.01,.245,light)*(.44+.56*min(1.,light));
          float haze=exp(-length(l)*(.013+.012*uRain+.066*uFog));
          vec3 tone=mix(vec3(.89,.94,1.),vec3(1.,.52,.084),vC.x);
          gl_FragColor=vec4(tone*iris*response*haze*uBloom*2.25,1.);
        }`,
    }),
    grass: make(plant, { tColor: t.grass }, { BLADE: 1 }, [0.82, 0.94, 0.69]),
    shrub: make(plant, { tColor: t.shrub }, {}, [0.85, 0.98, 0.82]),
    fern: make(plant, { tColor: t.fern }, {}, [0.8, 0.96, 0.76]),
    cliff: make(plant, { tColor: t.cliff }, { STONE: 1, BLUFF: 1 }),
    outcrop: make(plant, { tColor: t.outcrop }, { STONE: 1, BLUFF: 1 }),
    brush: make(plant, { tColor: t.brush }, { BRUSH: 1 }),
    boulder: make(plant, { tColor: t.boulder }, { STONE: 1 }),
  }
  for (let i = 0; i < 5; i++) {
    const pine = i < 3
    mats['tree' + i] = make(
      plant,
      { tColor: pine ? t.pine : i === 3 ? t.aspen : t.oak, tWood: i === 3 ? t.birch : t.bark },
      { CANOPY: 1 },
      pine ? [0.465, 0.525, 0.566] : i === 3 ? [0.71, 0.81, 1.02] : [0.78, 0.91, 0.8],
    )
  }
  // The distant hillside and plain share the land shader but have no
  // near-field gardens, so bind a constant in place of that attribute.
  Object.assign(mats.land.defaultAttributeValues, { yard: [0, 0, 0, 0] })
  mats.homes.uniforms.uLotLights = { value: new Float32Array(4 * LOT_LIGHTS) }
  mats.homes.uniforms.uLotColors = { value: new Float32Array(3 * LOT_LIGHTS) }
  mats.marine.uniforms.uHullFade = { value: 1 }
  return mats
}
// Capture an orthographic view of each tree for the outer forest, using the same models
// as the near layer. Each species needs just one draw per frame for all distant trees.
export function canopyAtlas(renderer: T.WebGLRenderer, models: Models, mats: Materials, u: Uniforms) {
  const target = new T.WebGLRenderTarget(5 * 256, 768, {
    minFilter: T.LinearMipmapLinearFilter,
    generateMipmaps: true,
  })
  const scene = new T.Scene()
  const cards: Record<string, T.BufferGeometry> = {}
  const col = new T.Color()
  renderer.getClearColor(col)
  const alpha = renderer.getClearAlpha()
  renderer.setClearColor(0, 0)
  renderer.setRenderTarget(target)
  renderer.clear()
  renderer.autoClear = false
  for (let i = 0; i < 5; i++) {
    const id = 'tree' + i,
      geo = models[id],
      mat = mats[id]
    const bounds = geo.boundingBox!
    const w = Math.max(-bounds.min.x, bounds.max.x, -bounds.min.z, bounds.max.z) * 2.06,
      h = bounds.max.y - bounds.min.y
    const cam = new T.OrthographicCamera(-w / 2, w / 2, bounds.max.y, bounds.min.y, 0.1, 100)
    cam.position.z = 30
    const m = new T.ShaderMaterial({
      uniforms: mat.uniforms,
      vertexShader: vert,
      vertexColors: true,
      side: T.DoubleSide,
      fragmentShader: `
      varying vec2 vUv; varying vec3 vC,vN;
      uniform sampler2D tWood,tColor;
      uniform vec3 uTint;
      void main(){
        vec4 t=vC.g>.5?texture2D(tColor,vUv)*vec4(uTint,1.):texture2D(tWood,vUv);
        if(t.a<.38)discard;
        gl_FragColor=vec4(t.rgb*vC.r*(.88+.28*vN.y),1.);
      }`,
    })
    const tree = new T.Mesh(geo, m)
    scene.add(tree)
    renderer.setViewport(256 * i, 0, 256, 512)
    renderer.render(scene, cam)
    // The same distant-tree card can turn to face a descending camera.
    // Bake its crown from the original species in the remaining atlas row.
    cam.top = w / 2
    cam.bottom = -w / 2
    cam.position.set(0, 50, 0)
    cam.up.set(0, 0, -1)
    cam.lookAt(0, 0, 0)
    cam.updateProjectionMatrix()
    renderer.setViewport(256 * i, 512, 256, 256)
    renderer.render(scene, cam)
    scene.remove(tree)
    m.dispose()
    const plane = new T.PlaneGeometry(w, h)
    plane.translate(0, bounds.min.y + h / 2, 0)
    const uv = plane.attributes.uv
    const crown = []
    for (let j = 0; j < 4; j++) {
      const v = uv.getY(j)
      crown.push(plane.attributes.position.getX(j), bounds.min.y + h * 0.69, (0.5 - v) * w)
      uv.setXY(j, (uv.getX(j) * 0.986 + 0.007 + i) / 5, v * 0.99 + 0.005)
    }
    plane.setAttribute('crown', new T.Float32BufferAttribute(crown, 3))
    plane.setAttribute('color', new T.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 0.86, 1, 0, 0.86, 1, 0], 3))
    cards['far' + i] = plane
  }
  renderer.autoClear = true
  renderer.setRenderTarget(null)
  renderer.setClearColor(col, alpha)
  const mat = new T.ShaderMaterial({
    vertexShader: vert,
    fragmentShader: light + plant,
    vertexColors: true,
    side: T.DoubleSide,
    defines: { BACKDROP: 1 },
    uniforms: { ...u, tColor: { value: target.texture }, uTint: { value: new T.Vector3(1, 1, 1) } },
  })
  for (const id in cards) {
    models[id] = cards[id]
    mats[id] = mat
  }
  return target
}
