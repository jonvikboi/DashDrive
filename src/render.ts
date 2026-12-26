import * as T from 'three'
import type { Simulation } from './sim'
import { clamp, point, road, visibilityRange } from './route'
import { canopyAtlas, shaders, type Maps, type Models, type Uniforms } from './assets'
import { Traffic } from './traffic'
import type { Vehicle } from './vehicle'
import { Dashboard } from './dashboard'
import type { Deadpool } from './deadpool'
import { Forest } from './world'
import type { Decor } from './decor'
import { Rain } from './rain'
import { Pacific } from './coast'
import { Vistas } from './vistas'
import { Scenery } from './scenery'
import { skyFrag } from './atmosphere'
import { CameraBloom } from './bloom'
import tape from './shaders/tape.frag?raw'
import sensor from './shaders/sensor.frag?raw'

const quadVS = `varying vec2 vUv;
void main(){vUv=uv; gl_Position=vec4(position.xy,0.,1.);}`
function target(depthBuffer: boolean) {
  return new T.WebGLRenderTarget(1, 1, { depthBuffer })
}
export class DriveView {
  private renderer: T.WebGLRenderer
  private world = new T.Scene()
  private camera = new T.PerspectiveCamera(61, 1, 0.082, 3600)
  private forest: Forest
  private traffic: Traffic
  private dashboard: Dashboard
  private rain: Rain
  private pacific: Pacific
  private vistas: Vistas
  private queue = new Scenery()
  readonly ready: Promise<unknown>
  private focus = new T.Vector3()
  private lampCamera = new T.PerspectiveCamera(58, 1.95, 0.28, 88)
  private shadow = new T.OrthographicCamera(-49, 49, 49, -49, 1, 208)
  private buffer = target(true)
  private exposure = target(false)
  private bloom: CameraBloom
  bloomAmount = 0.64
  private shadowBuffer = target(true)
  private pass = new T.Scene()
  private screen = new T.OrthographicCamera()
  private tapeMat: T.ShaderMaterial
  private sensorMat: T.ShaderMaterial
  private quad = new T.Mesh(new T.PlaneGeometry(2, 2))
  private u: Uniforms = {}
  private ratio = 1
  private width = 0
  private height = 0
  private frames = 0
  private duration = 0
  private scale = 1
  private autoQuality = 2
  private fastSamples = 0
  private slowFrames = 0
  private atlas: T.WebGLRenderTarget
  quality = -1
  cameraLook = 0.78
  filter = 0.23
  trafficStrobes = true
  motion = true
  motionBlur = 0.45
  bobblehead = 2
  decor: Decor = 0
  touch = false
  stats = { fps: 0, calls: 0, triangles: 0, width: 0, height: 0, quality: 2 }
  constructor(
    canvas: HTMLCanvasElement,
    maps: Maps,
    models: Models,
    deadpool: Deadpool,
    vehicles: Vehicle[],
  ) {
    const gl = new T.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
      alpha: false,
    })
    gl.info.autoReset = false
    this.renderer = gl
    // Layer 0 casts shadows. Layer 1 holds camera-only surfaces, 2 the fine
    // ground cover and 3 the road, which casts only into the sun map.
    this.camera.layers.enableAll()
    // A vertical up axis makes the sunlight's shadow map spin as the sun
    // passes overhead between the woods and the canyon. Keep it north-up.
    this.shadow.up.set(0, 0, -1)
    this.shadow.layers.enable(3)
    const depth = new T.DepthTexture(1, 1, T.UnsignedIntType)
    depth.compareFunction = T.LessEqualCompare
    depth.magFilter = depth.minFilter = T.LinearFilter
    this.shadowBuffer.depthTexture = depth
    const u = this.u
    for (const key of [
      'Time',
      'Day',
      'Dusk',
      'Sunrise',
      'Canyon',
      'Coast',
      'AutoLights',
      'Overcast',
      'Angle',
      'Strike',
      'Wet',
      'Rain',
      'Fog',
      'Flash',
      'Beams',
      'Depth',
      'HasShadow',
      'Aspect',
      'Strength',
      'CameraLook',
      'ScanSkew',
      'Overscan',
      'Speed',
      'Wipe',
      'Motor',
      'Quality',
      'SignalLost',
      'Decor',
    ])
      u['u' + key] = { value: 0 }
    for (const key of ['Sun', 'Light', 'Dir', 'Right', 'Viewer']) u['u' + key] = { value: new T.Vector3() }
    u.uResponders = { value: 0 }
    u.uBars = { value: Array.from({ length: 4 }, () => new T.Vector4()) }
    u.uStrobes = { value: Array.from({ length: 4 }, () => new T.Vector3()) }
    u.uBarLenses = { value: Array.from({ length: 4 }, () => new T.Vector4()) }
    u.uHorizon = { value: 185 }
    u.uCars = { value: 0 }
    u.uCarHigh = { value: new Float32Array(2) }
    u.uWarningCount = { value: 0 }
    u.uWarnings = { value: [new T.Vector4(), new T.Vector4()] }
    u.uWarningDir = { value: [new T.Vector4(), new T.Vector4()] }
    u.uTailCount = { value: 0 }
    u.uForwardLights = { value: [new T.Vector4(), new T.Vector4()] }
    u.uForwardDir = { value: [new T.Vector4(), new T.Vector4()] }
    u.uTails = { value: [new T.Vector4(), new T.Vector4()] }
    u.uTailDir = { value: [new T.Vector4(), new T.Vector4()] }
    u.uCarLights = { value: [new T.Vector4(), new T.Vector4()] }
    u.uCarDir = { value: [new T.Vector4(), new T.Vector4()] }
    u.uCarColor = { value: [new T.Vector3(), new T.Vector3()] }
    u.uLenses = { value: Array.from({ length: 4 }, () => new T.Vector4()) }
    u.uBlink = { value: new T.Vector2() }
    u.uPolice = { value: new T.Vector2() }
    u.uSweep = { value: new T.Vector2() }
    u.uRunoff = { value: new T.Vector2() }
    u.uPixel = { value: new T.Vector2() }
    u.uShadowProj = { value: new T.Matrix4() }
    u.uShadowMap = { value: null }
    u.uBloom = { value: 0 }
    const mats = shaders(u, maps)
    this.atlas = canopyAtlas(gl, models, mats, u)
    this.forest = new Forest(this.world, models, mats, this.queue)
    this.pacific = new Pacific(this.world, u, maps, mats.marine, this.queue)
    this.vistas = new Vistas(this.world, mats, this.queue)
    this.traffic = new Traffic(this.world, u, vehicles)
    this.dashboard = new Dashboard(u, deadpool)
    this.rain = new Rain(this.world, u)
    const sky = new T.Mesh(
      new T.SphereGeometry(267, 24, 16),
      new T.ShaderMaterial({
        uniforms: {
          ...u,
          tSky: { value: maps.sky },
          tDusk: { value: maps.twilight },
          tNight: { value: maps.night },
        },
        side: T.BackSide,
        depthWrite: false,
        vertexShader: `varying vec3 vRay;
      void main(){vRay=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}`,
        fragmentShader: skyFrag,
      }),
    )
    sky.layers.set(1)
    sky.frustumCulled = false
    sky.renderOrder = 6
    this.world.add(sky)
    // Read the depth we already rasterize for wet-road reflections. No extra scene pass.
    this.buffer.depthTexture = new T.DepthTexture(1, 1, T.UnsignedIntType)
    if (gl.extensions.has('EXT_color_buffer_float')) this.buffer.texture.type = T.HalfFloatType
    // The sensor sees a single HDR exposure of the world and cabin.
    // Reuse the scene depth for the windshield pass only.
    this.exposure.texture.type = this.buffer.texture.type
    this.bloom = new CameraBloom(this.exposure.texture)
    u.uRoadUp = { value: new T.Vector3() }
    u.uTravel = { value: new T.Vector3() }
    u.uShutter = { value: new T.Vector2() }
    u.uHalfFov = { value: new T.Vector2() }
    u.uInverseClips = { value: new T.Vector2(1 / this.camera.near, 1 / this.camera.far) }
    this.tapeMat = new T.ShaderMaterial({
      uniforms: {
        ...u,
        tImage: { value: this.buffer.texture },
        tDepth: { value: this.buffer.depthTexture },
      },
      vertexShader: quadVS,
      fragmentShader: tape,
      depthTest: false,
    })
    this.sensorMat = new T.ShaderMaterial({
      uniforms: {
        ...u,
        tExposure: { value: this.exposure.texture },
        tGlow: { value: this.bloom.texture },
      },
      vertexShader: quadVS,
      fragmentShader: sensor,
      depthTest: false,
    })
    this.quad.frustumCulled = false
    this.pass.add(this.quad)
    this.resize()
    // Warm the program variants before driving. Several are first visible
    // kilometres later. Compiling them on the approach can stall a frame.
    this.ready = this.prime([mats.road, mats.land, mats.ridges, mats.fixtures, mats.homes, mats.marine], maps)
  }
  private async prime(materials: T.Material[], maps: Maps) {
    const gl = this.renderer
    const plane = new T.PlaneGeometry()
    plane.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(12).fill(1), 3))
    plane.translate(0, 0, -2)
    const tiles = materials.map(mat => new T.Mesh(plane, mat))
    this.world.add(...tiles)
    // Use the actual colour attachment. Three.js compiles a different set
    // of programs when drawing directly to the default sRGB framebuffer.
    // Upload before kicking off shader compilation. A synchronous texture
    // upload after compileAsync can force the driver to finish every program
    // before control returns to the loading animation.
    const textures = Object.values(maps)
    let batch = performance.now()
    for (const texture of textures) {
      gl.initTexture(texture)
      if (performance.now() - batch > 7) {
        await new Promise(requestAnimationFrame)
        batch = performance.now()
      }
    }
    gl.setRenderTarget(this.buffer)
    const world = gl.compileAsync(this.world, this.camera)
    this.quad.material = this.tapeMat
    gl.setRenderTarget(this.exposure)
    const cabin = gl.compileAsync(this.pass, this.screen)
    this.quad.material = this.sensorMat
    gl.setRenderTarget(null)
    const screen = gl.compileAsync(this.pass, this.screen)
    await Promise.all([world, cabin, screen])
    const batches = this.world.children.filter((o): o is T.InstancedMesh => o instanceof T.InstancedMesh)
    for (const b of batches) b.count = 1
    this.pacific.prime(true)
    gl.setRenderTarget(this.buffer)
    gl.setViewport(0, 0, 32, 18)
    gl.render(this.world, this.camera)
    gl.setRenderTarget(null)
    gl.setViewport(0, 0, this.width, this.height)
    this.pacific.prime(false)
    for (const b of batches) b.count = 0
    this.world.remove(...tiles)
    plane.dispose()
  }
  tapFigure(s: Simulation, x: number, y: number) {
    this.dashboard.tap(s, this.bobblehead, x, y)
  }
  resize() {
    const w = window.innerWidth,
      h = window.innerHeight
    const ratio = w / h
    this.ratio = ratio
    const res = this.quality < 0 ? this.scale : [0.69, 0.9, 1.15][this.quality]
    const cap = this.quality === 2 ? 2400000 : 1638400
    const dpr = Math.min(window.devicePixelRatio, Math.sqrt(cap / (w * h)), 1.55) * res
    const width = Math.max(2, Math.floor(w * dpr)),
      height = Math.max(2, Math.floor(h * dpr))
    if (width === this.width && height === this.height) return
    this.width = width
    this.height = height
    this.renderer.setSize(width, height, false)
    this.buffer.setSize(width, height)
    this.exposure.setSize(width, height)
    this.bloom.resize(width, height)
    this.u.uPixel.value.set(1 / width, 1 / height)
    this.u.uAspect.value = ratio
    this.camera.aspect = ratio
    this.camera.fov = clamp(60 + Math.max(0, 1.45 - ratio) * 20, 59, 80)
    this.projectLens()
    this.stats.width = width
    this.stats.height = height
  }
  private projectLens() {
    // Render extra field of view at the edges so barrel distortion keeps
    // the same magnification in the middle of the road.
    this.u.uOverscan.value = this.camera.zoom = 1 - 0.148 * this.cameraLook
    this.u.uCameraLook.value = this.cameraLook
    this.camera.updateProjectionMatrix()
    const projection = this.camera.projectionMatrix.elements
    this.u.uHalfFov.value.set(1 / projection[0], 1 / projection[5])
  }
  sample(dt: number) {
    if (dt <= 0 || dt >= 0.35) return
    // A sustained sequence under 15 fps needs a faster response than
    // waiting for several full quality windows. Ignore isolated spikes
    // from shader compilation and leave explicit presets unchanged.
    this.slowFrames = this.quality < 0 && dt > 1 / 15 ? this.slowFrames + 1 : 0
    if (this.slowFrames >= 5 && this.scale > 0.62) {
      this.scale = 0.62
      this.autoQuality = 0
      this.slowFrames = this.fastSamples = this.frames = this.duration = 0
      this.resize()
      return
    }
    this.frames++
    this.duration += dt
    if (this.duration < 1.75) return
    const fps = this.frames / this.duration
    this.stats.fps = Math.round(fps)
    this.frames = 0
    this.duration = 0
    if (this.quality >= 0) return
    const before = this.scale
    this.fastSamples = fps >= 58 ? this.fastSamples + 1 : 0
    if (fps < 48) {
      this.scale = Math.max(0.57, this.scale * 0.87)
      if (fps < 32 || this.scale < 0.67) this.autoQuality = 0
      else this.autoQuality = 1
    } else if (this.fastSamples >= 2 && this.scale < 1) {
      this.scale = Math.min(1, this.scale + 0.04)
      this.autoQuality = this.scale < 0.67 ? 0 : this.scale > 0.91 && this.fastSamples >= 4 ? 2 : 1
    }
    if (before !== this.scale) this.resize()
  }
  private shadowPass(sim: Simulation, origin: number, quality: number) {
    const u = this.u
    const night = u.uDay.value < 0.18
    // Rebuild every rendered frame, including while parked. Passing traffic,
    // sunlight and foliage can change without the driver's car moving at all.
    if (night && !sim.beams && !sim.police.active && !sim.indicators) {
      u.uHasShadow.value = 0
      return
    }
    const width = [512, 960, 1408][quality]
    const height = night ? [320, 576, 832][quality] : width
    this.shadowBuffer.setSize(width, height)
    const lens = night ? this.lampCamera : this.shadow
    if (quality === 2) lens.layers.enable(2)
    else lens.layers.disable(2)
    if (night) {
      lens.position.copy(u.uLight.value)
      if (!sim.beams && sim.police.active) lens.position.addScaledVector(u.uDir.value, -1.64).y += 0.98
      lens.lookAt(this.focus.copy(lens.position).add(u.uDir.value))
    } else {
      const p = point(road(sim.s + 27, sim.route), 0)
      this.focus.set(p.x, p.y, p.z + origin)
      lens.position.copy(this.focus).addScaledVector(u.uSun.value, 113)
      lens.lookAt(this.focus)
    }
    lens.updateMatrixWorld()
    if (!night) {
      // Stabilise the directional projection on the world texel grid. Keep
      // the same grid across the streamed world's 256 m origin changes.
      const projection = this.shadow.projectionMatrix
      projection.elements[12] = projection.elements[13] = 0
      const localZero = this.focus
        .set(0, 0, origin)
        .applyMatrix4(lens.matrixWorldInverse)
        .applyMatrix4(projection)
      const perTexel = 2 / width
      projection.elements[12] = Math.round(localZero.x / perTexel) * perTexel - localZero.x
      projection.elements[13] = Math.round(localZero.y / perTexel) * perTexel - localZero.y
      lens.projectionMatrixInverse.copy(projection).invert()
    }
    u.uShadowProj.value.multiplyMatrices(lens.projectionMatrix, lens.matrixWorldInverse)
    u.uDepth.value = 1
    u.uHasShadow.value = 0
    u.uShadowMap.value = null
    this.renderer.setRenderTarget(this.shadowBuffer)
    this.renderer.render(this.world, lens)
    u.uShadowMap.value = this.shadowBuffer.depthTexture
    u.uDepth.value = 0
    u.uHasShadow.value = night ? 2 : 1
  }
  draw(sim: Simulation) {
    const gl = this.renderer,
      cam = this.camera,
      u = this.u
    const r = sim.frame,
      start = sim.pos
    if (u.uCameraLook.value !== this.cameraLook) this.projectLens()
    const t = sim.time
    const quality = this.quality < 0 ? this.autoQuality : this.quality
    const origin = Math.floor(sim.s / 256) * 256
    const yaw = r.yaw + sim.heading
    const pitch = Math.atan(r.grade)
    const speed = clamp(Math.abs(sim.speed) / 65)
    const grit = speed * (0.003 + sim.roughness * 0.017)
    const idle = sim.ignition ? 0.00046 : 0
    const bounce =
      (Math.sin(11 * t) * 0.5 + Math.sin(21 * t) * 0.32 + Math.sin(36 * t) * 0.28) *
        (grit + sim.shake * 0.045 + Math.abs(sim.slip) * 0.009) +
      Math.sin(44 * t) * idle
    const ride = sim.suspension
    const lean = r.bank * 0.74 + (sim.sideG * 0.036 + sim.slip * 0.047 + ride.roll) * (this.motion ? 1 : 0.11)
    const amount = this.motion ? 1 : 0.11
    const camPitch = pitch - 0.001 + amount * (bounce + sim.accel * 0.003 + ride.pitch * 0.72)
    const camYaw = yaw + amount * sim.shake * 0.02 * Math.sin(33 * t)
    cam.rotation.set(camPitch, -camYaw, lean + amount * bounce * 0.41, 'YXZ')
    cam.position.set(start.x, start.y + 1.46 + amount * (bounce + ride.lift), start.z + origin)
    const { day, dusk, sunrise, angle, elevation, overcast, trafficLights } = sim.sky
    u.uSun.value
      .set(
        (0.86 * Math.cos(angle) + 0.43) * (1 - sunrise) + 0.18 * sunrise,
        Math.max(0.18 - 0.153 * sunrise, elevation),
        -0.53 - 0.47 * sunrise,
      )
      .normalize()
    const scenic = (r.region.coast + r.region.canyon) * Math.min(1, Math.max(0, (elevation - 0.18) * 1.7))
    if (scenic) {
      // Cross-light the cliff faces instead of silhouetting them at noon.
      const sun = u.uSun.value
      sun
        .set(
          sun.x * (1 - scenic) - (0.68 + 0.41 * r.region.canyon) * scenic,
          sun.y,
          sun.z * (1 - scenic) + 0.42 * scenic,
        )
        .normalize()
    }
    u.uDir.value.set(Math.sin(yaw), pitch + 0.002 * sim.accel + ride.pitch * 0.65, -Math.cos(yaw)).normalize()
    u.uRight.value.set(Math.cos(yaw), r.bank + ride.roll, Math.sin(yaw)).normalize()
    u.uLight.value
      .set(start.x, start.y + 0.663 + ride.lift, start.z + origin)
      .addScaledVector(u.uDir.value, 1.42)
    u.uViewer.value.set(r.x, 0, origin - sim.s)
    u.uTime.value = t
    u.uAngle.value = angle
    u.uDay.value = day
    u.uCoast.value = r.region.coast
    u.uCanyon.value = r.region.canyon
    u.uHorizon.value = visibilityRange(r.region)
    u.uDusk.value = dusk
    u.uSunrise.value = sunrise
    u.uAutoLights.value = trafficLights
    u.uOvercast.value = overcast
    u.uWet.value = sim.events.wet
    u.uRain.value = sim.events.rain
    u.uFog.value = sim.events.fog
    u.uFlash.value = sim.events.lightning
    u.uStrike.value = sim.events.strikes
    u.uSpeed.value = this.motion ? Math.abs(sim.speed) : 0
    u.uShutter.value.set(clamp(this.motionBlur), clamp(sim.turnSpeed, -1.1, 1.1))
    u.uMotor.value = sim.ignition ? amount : 0
    u.uWipe.value = sim.wipe
    u.uSweep.value.set(sim.sweepPhase, sim.parkedFor)
    u.uRunoff.value.set(sim.runoff, sim.flowRate)
    u.uBlink.value.set(sim.leftLamp, sim.rightLamp)
    u.uPolice.value.set(sim.police.red, sim.police.blue)
    u.uBeams.value = sim.beams
    u.uStrength.value = this.filter
    u.uScanSkew.value = this.motion ? clamp(sim.yawRate, -1.1, 1.1) * 0.009 : 0
    u.uQuality.value = quality
    u.uSignalLost.value = +sim.signalLost
    u.uDecor.value = this.decor
    u.uBloom.value = this.bloomAmount * (1 - (0.83 - 0.19 * this.cameraLook) * day)
    gl.info.reset()
    this.queue.trim(sim.s, sim.route)
    this.forest.update(sim.s, quality, camYaw, this.ratio, sim.route, this.decor)
    cam.updateMatrixWorld()
    // The body can be looking into a drift while momentum still carries
    // the camera straight on. Use travel, in view space, for the shutter.
    const travel = yaw - sim.slip
    u.uTravel.value
      .set(Math.sin(travel), r.grade, -Math.cos(travel))
      .transformDirection(cam.matrixWorldInverse)
      .multiplyScalar(sim.speed)
    this.pacific.update(sim, origin, quality, u.uHorizon.value)
    this.vistas.update(sim.s, sim.route, origin, u.uHorizon.value)
    this.traffic.update(sim, origin, cam, this.trafficStrobes)
    this.shadowPass(sim, origin, quality)
    this.rain.update(sim, quality)
    gl.setRenderTarget(this.buffer)
    gl.render(this.world, cam)
    u.uRoadUp.value
      .set(-r.grade * r.sin - r.bank * r.cos, 1, r.grade * r.cos - r.bank * r.sin)
      .transformDirection(cam.matrixWorldInverse)
    this.dashboard.render(gl, sim, cam, this.bobblehead, this.touch)
    this.quad.material = this.tapeMat
    gl.setRenderTarget(this.exposure)
    gl.render(this.pass, this.screen)
    if (this.bloomAmount > 0) this.bloom.render(gl, day, this.cameraLook)
    this.quad.material = this.sensorMat
    gl.setRenderTarget(null)
    gl.render(this.pass, this.screen)
    this.stats.calls = gl.info.render.calls
    this.stats.triangles = gl.info.render.triangles
    this.stats.quality = quality
  }
}
