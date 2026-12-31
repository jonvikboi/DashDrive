import * as T from 'three'
import type { Uniforms } from './assets'
import type { Simulation } from './sim'
import { lighting } from './atmosphere'
import falling from './shaders/rain.vert?raw'

// A static instance buffer supplies all the drops. Their flight and shutter
// trails are evaluated on the GPU. One depth-tested draw, only while raining.
export class Rain {
  private geometry = new T.InstancedBufferGeometry()
  private sheet: T.Mesh
  private velocity = new T.Vector4()
  constructor(scene: T.Scene, u: Uniforms) {
    const geo = this.geometry
    geo.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
    geo.setIndex([0, 1, 2, 0, 2, 3])
    const seeds = new Float32Array(12288 * 4)
    let state = 18345
    for (let i = 0; i < seeds.length; i++) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0
      seeds[i] = state / 4294967296
    }
    geo.setAttribute('seed', new T.InstancedBufferAttribute(seeds, 4))
    const material = new T.ShaderMaterial({
      uniforms: { ...u, uVelocity: { value: this.velocity } },
      vertexShader: '#define RAIN_VERTEX 1\n' + lighting + falling,
      fragmentShader: `
        varying vec2 vLine;
        varying vec3 vWater;
        void main(){
          float width=1.-smoothstep(.06,1.,abs(vLine.x));
          float taper=(1.-smoothstep(.44,1.,abs(vLine.y)))*(.87+.13*vLine.y);
          gl_FragColor=vec4(vWater*(width*taper),0.);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneFactor,
    })
    material.forceSinglePass = true
    this.sheet = new T.Mesh(geo, material)
    this.sheet.layers.set(1)
    this.sheet.frustumCulled = false
    this.sheet.renderOrder = 20
    this.sheet.visible = false
    scene.add(this.sheet)
  }
  update(s: Simulation, quality: number, lift = 0) {
    this.sheet.visible = s.events.rain > 0.001 && lift < 0.34
    if (!this.sheet.visible) return
    const yaw = s.frame.yaw + s.heading - s.slip
    this.velocity.set(Math.sin(yaw) * s.speed, s.frame.grade * s.speed, -Math.cos(yaw) * s.speed, s.yawRate)
    this.geometry.instanceCount = Math.floor([4608, 8704, 12288][quality] * (1 - lift / 0.34))
  }
}
