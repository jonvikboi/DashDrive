import * as T from 'three'
import { pedestal, helmet } from './mascot'
import { ghostHead, ghostBody, neckHeight } from './ghost'
import { maskFabric } from './ghost-mask'
import type { Deadpool } from './deadpool'
import type { Uniforms } from './assets'
import type { Simulation } from './sim'
import fragmentShader from './shaders/mascot.frag?raw'

const vertexShader = `
attribute vec4 ink;
uniform mat3 uFlex[3];
uniform vec3 uPivots[3];
varying vec4 vInk;
varying vec3 vPosition,vNormal,vLocal;
void main(){
  vInk=ink;
  vLocal=position;
  vec3 p=position, n=normal;
  // Each coil transitions from the fixed body to a rigid moving part.
  // The skin's three active joints fit in three rotation uniforms.
  if(ink.a>2.5 && ink.z>0.){
    int joint=int(ink.a-2.5);
    vec3 pivot=uPivots[joint];
    mat3 flex=uFlex[joint];
    p=mix(p,pivot+flex*(p-pivot),ink.z);
    n=mix(n,flex*n,ink.z);
  }
  vNormal=mat3(modelMatrix)*n;
  vPosition=(modelMatrix*vec4(p,1.)).xyz;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`

// The toy sits between the lens and the windshield. Render only its small
// footprint, then composite inside the dashcam lens after the wipers. Its
// depth can never leak into the road reflections or high-speed blur.
export class Dashboard {
  private scene = new T.Scene()
  private camera = new T.PerspectiveCamera(22.7, 1, 3, 14)
  private target = new T.WebGLRenderTarget(256, 256, {
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  private figures: (T.Mesh | undefined)[] = []
  private mat: T.ShaderMaterial
  private key = new T.Vector3()
  private cabin = new T.Vector3()
  private mount = new T.Vector3()
  private flex = [new T.Matrix3(), new T.Matrix3(), new T.Matrix3()]
  private turn = new T.Euler()
  private temp = new T.Matrix4()
  constructor(
    private u: Uniforms,
    private deadpool: Deadpool,
  ) {
    this.mat = new T.ShaderMaterial({
      uniforms: {
        ...u,
        uKey: { value: this.key },
        uCabin: { value: this.cabin },
        tMask: { value: null },
        uFlex: { value: this.flex },
        uPivots: { value: deadpool.pivots },
        tDeadpool: { value: deadpool.map },
      },
      vertexShader,
      fragmentShader,
    })
    this.camera.position.set(0, 3.14, 8.65)
    this.camera.lookAt(0, 1.355, 0)
    u.tMascot = { value: this.target.texture }
    u.uMount = { value: this.mount }
    u.uDashLift = { value: 0 }
    u.uCabin = { value: this.cabin }
  }
  private figure(index: number) {
    const ghost = index === 2
    const dp = index === 3
    const body = new T.Mesh(dp ? this.deadpool.body : ghost ? ghostBody() : pedestal(), this.mat)
    const head = new T.Mesh(dp ? this.deadpool.head : ghost ? ghostHead() : helmet(), this.mat)
    if (ghost) this.mat.uniforms.tMask.value = maskFabric()
    head.position.y = dp ? this.deadpool.pivots[0].y : ghost ? neckHeight : 1.059
    body.add(head)
    body.rotation.y = dp ? 0.146 : ghost ? 0.179 : 0.27
    this.scene.add(body)
    this.figures[index] = body
    return body
  }
  tap(s: Simulation, model: number, x: number, y: number) {
    const body = this.figures[model]
    if (!body?.visible || !this.mount.z) return
    // Trace the pointer through the same barrel distortion and dashboard
    // placement as tape.frag, including the higher mount on portrait phones.
    const u = this.u
    const dx = (x - 0.5) * u.uAspect.value,
      dy = 0.5 - y
    const r = (4 * (dx * dx + dy * dy)) / (1 + u.uAspect.value ** 2)
    const k = 1 + (1 / u.uOverscan.value - 1) * r * (0.84 + 0.16 * r)
    const xLocal = (dx * k - this.mount.x) / this.mount.z
    const yLocal = (0.5 + dy * k - this.mount.y - u.uDashLift.value) / this.mount.z + 0.129
    if (Math.abs(xLocal) > 0.5 || yLocal < 0 || yLocal > 1) return
    const ray = new T.Raycaster()
    ray.setFromCamera(new T.Vector2(2 * xLocal, 2 * yLocal - 1), this.camera)
    const hit = ray.intersectObject(body, true)[0]
    if (hit) s.bobble.tap(hit.point.x < 0 ? -1 : 1)
  }
  render(gl: T.WebGLRenderer, s: Simulation, cam: T.PerspectiveCamera, model: number, touch: boolean) {
    const u = this.u
    // Light spilling into the cabin from nearby traffic also catches the
    // textured dash pad when the ornament is hidden.
    this.cabin.set(0, 0, 0)
    for (let i = 0; i < u.uCars.value; i++) {
      const light = u.uCarLights.value[i]
      const dx = light.x - cam.position.x,
        dz = light.z - cam.position.z
      this.cabin.addScaledVector(u.uCarColor.value[i], (light.w * 0.64) / (1 + (dx * dx + dz * dz) * 0.013))
    }
    for (let i = 0; i < u.uTailCount.value; i++) {
      const tail = u.uTails.value[i]
      const dx = tail.x - cam.position.x,
        dz = tail.z - cam.position.z
      this.cabin.x += (tail.w * 0.39) / (1 + (dx * dx + dz * dz) * 0.016)
    }
    const portrait = touch && cam.aspect <= 1
    u.uDashLift.value = portrait ? 0.065 : 0
    if (!model) {
      this.mount.z = 0
      return
    }
    const aspect = cam.aspect
    const scale = Math.min(0.258, 0.086 + 0.197 * aspect)
    this.mount.set(-aspect * (touch && !portrait ? 0.206 : 0.338), 0.085, scale)
    this.key.copy(u.uSun.value).transformDirection(cam.matrixWorldInverse)
    const bob = s.bobble
    const body = this.figures[model] ?? this.figure(model)
    for (const figure of this.scene.children) figure.visible = figure === body
    const head = body.children[0]
    head.rotation.set(bob.pitch - (model === 2 ? 0.124 : 0.061), bob.yaw, bob.roll, 'ZXY')
    if (model === 3) {
      head.updateMatrix()
      this.flex[0].setFromMatrix4(head.matrix)
      for (let i = 0; i < 2; i++) {
        const arm = bob.arms[i]
        this.turn.set(-arm.side * arm.yaw * 0.57, arm.yaw, arm.roll, 'ZXY')
        this.flex[i + 1].setFromMatrix4(this.temp.makeRotationFromEuler(this.turn))
      }
    }
    const resolution = [152, 256, 352][u.uQuality.value]
    this.target.setSize(resolution, resolution)
    const alpha = gl.getClearAlpha()
    gl.setRenderTarget(this.target)
    gl.setClearAlpha(0)
    gl.render(this.scene, this.camera)
    gl.setClearAlpha(alpha)
  }
}
