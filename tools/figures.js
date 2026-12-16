// The web viewer loads public GLBs. The offline version embeds both files.
import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { ArmSpring } from '../src/bobble.ts'

const $ = id => document.getElementById(id)
const canvas = $('display')
const labels = { ghost: 'Ghost', deadpool: 'Deadpool' }
const status = $('status')

async function start() {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.902
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(26, 1, 0.04, 50)
  const controls = new OrbitControls(camera, canvas)
  controls.enablePan = false
  controls.enableDamping = true
  controls.dampingFactor = 0.125
  controls.minPolarAngle = 0.35
  controls.maxPolarAngle = 1.72
  const generator = new T.PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  scene.environment = generator.fromScene(room, 0.036).texture
  scene.environmentIntensity = 0.614
  room.dispose()
  generator.dispose()
  scene.add(new T.HemisphereLight(0xfffaff, 0xa5a1a1, 0.883))
  const key = new T.DirectionalLight(0xfff3e2, 2.22)
  key.position.set(-3.8, 7, 4.6)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  Object.assign(key.shadow.camera, { left: -3.8, right: 3.8, top: 4.5, bottom: -3.5, near: 0.4, far: 19 })
  key.shadow.normalBias = 0.012
  key.shadow.bias = -0.0001
  key.shadow.radius = 6
  const back = new T.DirectionalLight(0xd0e6ff, 2.13)
  back.position.set(4, 4, -4)
  scene.add(key, back)
  const floor = new T.Mesh(
    new T.PlaneGeometry(24, 24),
    new T.ShadowMaterial({ opacity: 0.153, color: 0x272224 }),
  )
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -0.003
  floor.receiveShadow = true
  scene.add(floor)

  // Soft contact at the feet, independent of the angled cast shadow.
  const tile = document.createElement('canvas')
  tile.width = tile.height = 256
  const ctx = tile.getContext('2d')
  const fade = ctx.createRadialGradient(128, 128, 0, 128, 128, 128)
  for (const [at, strength] of [
    [0, 0.48],
    [0.24, 0.37],
    [0.46, 0.147],
    [0.78, 0.031],
    [1, 0],
  ])
    fade.addColorStop(at, 'rgba(33,26,19,' + strength + ')')
  ctx.fillStyle = fade
  ctx.fillRect(0, 0, 256, 256)
  const contact = new T.Mesh(
    new T.PlaneGeometry(3.7, 3),
    new T.MeshBasicMaterial({ map: new T.CanvasTexture(tile), transparent: true, depthWrite: false }),
  )
  contact.rotation.x = -Math.PI / 2
  contact.position.y = 0.003
  scene.add(contact)

  const loader = new GLTFLoader()
  const collection = {}
  const totalHeight = 2.9
  await Promise.all(
    Object.keys(labels).map(async id => {
      let data
      if (window.figures) {
        data = Uint8Array.from(atob(window.figures[id]), v => v.charCodeAt(0))
      } else {
        const response = await fetch(id === 'ghost' ? '../models/ghost.glb' : '../forest/deadpool.glb')
        if (!response.ok) throw Error('Unable to load ' + labels[id])
        data = new Uint8Array(await response.arrayBuffer())
      }
      const url = URL.createObjectURL(new Blob([data], { type: 'model/gltf-binary' }))
      const model = await loader.parseAsync(data.buffer, '')
      const root = model.scene
      const head = root.getObjectByName(labels[id] + '_Head')
      if (!head) throw new Error('Missing head joint')
      root.traverse(node => {
        if (!node.isMesh) return
        node.castShadow = node.receiveShadow = true
      })
      root.updateMatrixWorld(true)
      const box = new T.Box3().setFromObject(root, true)
      const scale = totalHeight / (box.max.y - box.min.y)
      root.scale.setScalar(scale)
      root.position.y = -box.min.y * scale
      root.visible = false
      const arms =
        id === 'deadpool'
          ? ['Spring_L', 'Spring_R'].map((name, i) => ({
              joint: root.getObjectByName(name),
              arm: new ArmSpring(i === 0 ? -1 : 1),
            }))
          : []
      collection[id] = { head, root, url, arms }
      scene.add(root)
    }),
  )
  delete window.figures
  let active,
    head,
    arms,
    queued = false,
    last = 0
  const offset = new T.Vector3(),
    velocity = new T.Vector3()
  const centre = new T.Vector3(0, totalHeight * 0.49, 0)
  const direction = new T.Vector3(-0.165, 0.09, 1).normalize()
  function invalidate() {
    if (!queued) {
      queued = true
      requestAnimationFrame(render)
    }
  }
  function reset() {
    velocity.set(0, 0, 0)
    offset.set(0, 0, 0)
    for (const { arm } of arms) arm.reset()
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    const compact = w <= 700 && h > w
    const fill = compact
      ? Math.min(0.71, (h - 247) / h, w / h)
      : Math.min(h < 565 ? 0.607 : Math.min(0.698, (h - 240) / h + 0.03), w / (h * 1.04))
    const distance = totalHeight / (2 * Math.tan((camera.fov * Math.PI) / 360) * Math.max(0.345, fill))
    camera.aspect = w / h
    camera.position.copy(centre).addScaledVector(direction, distance)
    camera.setViewOffset(w, h, 0, compact ? -13 : 0, w, h)
    camera.updateProjectionMatrix()
    controls.minDistance = distance * 0.37
    controls.maxDistance = distance * 1.5
    controls.target.copy(centre)
    controls.update()
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2.25))
    renderer.setSize(w, h, false)
    invalidate()
  }
  function show(id) {
    for (const [key, model] of Object.entries(collection)) {
      $(key).setAttribute('aria-pressed', String(key === id))
      model.root.visible = key === id
    }
    active = id
    const current = collection[id]
    head = current.head
    arms = current.arms
    document.querySelector('h1').textContent = labels[id]
    $('counter').textContent = id === 'ghost' ? '01 / 02' : '02 / 02'
    $('credit').hidden = id !== 'deadpool'
    $('download').href = current.url
    $('download').download = 'chilldrive - ' + labels[id] + '.glb'
    contact.scale.setScalar(id === 'ghost' ? 1 : 0.84)
    reset()
  }
  function nudge(force = 1) {
    velocity.x += 2.6
    velocity.y += 2.05 * force
    velocity.z += 5.55 * force
    velocity.clampLength(0, 9)
    for (const { arm } of arms) {
      arm.lift += arm.side * 3.1 * force
      arm.swing += arm.side * 1.8
    }
    invalidate()
  }
  function render(now) {
    queued = false
    let dt = Math.min((now - last) / 1000, 0.05)
    last = now
    while (dt > 0) {
      const t = Math.min(dt, 1 / 120)
      velocity.x -= (176 * offset.x + 5.9 * velocity.x) * t
      velocity.y -= (105 * offset.y + 5.1 * velocity.y) * t
      velocity.z -= (147 * offset.z + 5.35 * velocity.z) * t
      offset.addScaledVector(velocity, t).clampScalar(-0.405, 0.405)
      for (const { arm } of arms) arm.step(t, offset.z * 0.3, offset.x * 0.3, 0)
      dt -= t
    }
    const moving = velocity.lengthSq() + offset.lengthSq() > 0.000005
    if (!moving) {
      offset.set(0, 0, 0)
      velocity.set(0, 0, 0)
    }
    head.rotation.set(offset.x, offset.y, offset.z, 'ZXY')
    for (const { joint, arm } of arms)
      joint.rotation.set(-arm.side * arm.yaw * 0.57, arm.yaw, arm.roll, 'ZXY')
    const rotating = controls.update()
    renderer.render(scene, camera)
    if (moving || rotating) invalidate()
  }
  controls.addEventListener('change', invalidate)
  for (const key of Object.keys(labels)) $(key).onclick = () => show(key)
  $('reset').onclick = reset
  $('bobble').onclick = () => nudge()
  let start
  canvas.addEventListener('pointerdown', e => {
    start = e
  })
  canvas.addEventListener('pointerup', e => {
    if (!start || Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) > 5) return
    const point = new T.Vector2(
      (e.clientX / canvas.clientWidth) * 2 - 1,
      1 - (e.clientY / canvas.clientHeight) * 2,
    )
    const ray = new T.Raycaster()
    ray.setFromCamera(point, camera)
    const hit = ray.intersectObject(collection[active].root, true)[0]
    if (hit) nudge(hit.point.x < 0 ? 1 : -1)
  })
  window.addEventListener('resize', reset)
  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return
    if (e.code === 'Space' && e.target.tagName !== 'BUTTON') {
      e.preventDefault()
      nudge()
    }
    if (e.code === 'KeyR') reset()
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') show(active === 'ghost' ? 'deadpool' : 'ghost')
  })
  show(location.hash === '#deadpool' ? 'deadpool' : 'ghost')
  status.hidden = true
}
start().catch(error => {
  console.error(error)
  status.textContent = 'The 3D view could not load. Enable WebGL 2 in Chrome or Edge and reopen this file.'
})
