// Babylon.js GLSL, Apache-2.0. Three.js hosts the passes on the existing WebGL
// context. We resolve Babylon's shader includes here and use a soft highlight knee
// so small reflective studs don't blink as they cross pixel boundaries.
import { extractHighlightsPixelShader } from '@babylonjs/core/Shaders/extractHighlights.fragment.js'
import { kernelBlurPixelShader } from '@babylonjs/core/Shaders/kernelBlur.fragment.js'
import { kernelBlurFragment2 } from '@babylonjs/core/Shaders/ShadersInclude/kernelBlurFragment2.js'
import { bloomMergePixelShader } from '@babylonjs/core/Shaders/bloomMerge.fragment.js'
import * as T from 'three'

const extract = extractHighlightsPixelShader.shader
  .replace('#include<helperFunctions>', 'const vec3 LuminanceEncodeApprox=vec3(.2126,.7152,.0722);')
  // Integrate the footprint of a reduced-size pixel. A single tap can miss an
  // entire retroreflector when it moves between two low-resolution samples.
  .replace(
    'gl_FragColor=texture2D(textureSampler,vUV);',
    `
    vec2 dx=.75/vec2(textureSize(textureSampler,0));
    vec3 a=texture2D(textureSampler,vUV+dx).rgb;
    vec3 b=texture2D(textureSampler,vUV-dx).rgb;
    vec3 c=texture2D(textureSampler,vUV+vec2(dx.x,-dx.y)).rgb;
    vec3 d=texture2D(textureSampler,vUV+vec2(-dx.x,dx.y)).rgb;
    vec3 mean=(a+b+c+d)*.25;
    vec3 brightest=max(max(a,b),max(c,d));
    gl_FragColor=vec4(mix(mean,brightest,.21),1.);
  `,
  )
  .replace('step(threshold,luma)', 'smoothstep(threshold-.14,threshold+.23,luma)')

function gaussian(radius: number) {
  const sigma = radius / 2.36
  const bell = (i: number) => Math.exp(-0.5 * (i / sigma) ** 2)
  const taps = [[0, 1]]
  // Linear sampling combines two adjacent coefficients into a single fetch.
  for (let i = 1; i < radius; i += 2) {
    const a = bell(i),
      b = bell(i + 1)
    const offset = i + b / (a + b)
    taps.push([offset, a + b], [-offset, a + b])
  }
  const norm = taps.reduce((sum, [, w]) => sum + w, 0)
  const code = taps
    .map(([x, w]) =>
      kernelBlurFragment2.shader
        .replaceAll('KERNEL_DEP_WEIGHT{X}', (w / norm).toFixed(9))
        .replaceAll('KERNEL_DEP_OFFSET{X}', '(' + x.toFixed(6) + ')'),
    )
    .join('\n')
  return kernelBlurPixelShader.shader
    .replace('#include<kernelBlurFragment2>[0..depCount]', code)
    .replace(/#include<[^>]+>[^\n]*/g, '')
}
const vertexShader = `varying vec2 vUV;
varying vec2 sampleCenter;
void main(){vUV=uv;sampleCenter=uv;gl_Position=vec4(position.xy,0.,1.);}`

export class CameraBloom {
  private buffers: T.WebGLRenderTarget[] = []
  private stages: T.ShaderMaterial[] = []
  private mesh = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial())
  private screen = new T.Scene()
  private camera = new T.OrthographicCamera()
  constructor(image: T.Texture) {
    const push = (fragmentShader: string, params: Record<string, unknown>) => {
      const rt = new T.WebGLRenderTarget(1, 1, { type: image.type, depthBuffer: false })
      this.buffers.push(rt)
      this.stages.push(
        new T.ShaderMaterial({
          vertexShader,
          fragmentShader,
          depthTest: false,
          depthWrite: false,
          uniforms: Object.fromEntries(Object.entries(params).map(([k, value]) => [k, { value }])),
        }),
      )
      return rt.texture
    }
    const light = push(extract, { textureSampler: image, threshold: 0.64, exposure: 1 })
    const blur = (source: T.Texture, shader: string) => {
      const row = push(shader, { textureSampler: source, delta: new T.Vector2() })
      return push(shader, { textureSampler: row, delta: new T.Vector2() })
    }
    const core = blur(light, gaussian(8))
    const halo = blur(core, gaussian(12))
    push(bloomMergePixelShader.shader, { textureSampler: core, bloomBlur: halo, bloomWeight: 1.95 })
    this.mesh.frustumCulled = false
    this.screen.add(this.mesh)
  }
  get texture() {
    return this.buffers[5].texture
  }
  resize(width: number, height: number) {
    this.buffers.forEach((b, i) => {
      const wide = i === 3 || i === 4
      const divisor = wide ? 12 : 3
      b.setSize(Math.ceil(width / divisor), Math.ceil(height / divisor))
      const delta = this.stages[i].uniforms.delta?.value
      if (delta) {
        const radius = (wide ? 1.42 : 1.29) * Math.min(1.85, Math.max(0.72, height / 780))
        delta.set(i % 2 !== 0 ? radius / b.width : 0, i % 2 === 0 ? radius / b.height : 0)
      }
    })
  }
  render(gl: T.WebGLRenderer, day: number, cameraLook: number, mapOptics: number) {
    // Reuse the two existing blur scales. The overhead view needs a softer
    // threshold for sunlit surf and roofs, and more sensitivity in moonlight.
    const highlights = this.stages[0].uniforms
    const drive = 0.564 + (0.383 - 0.31 * cameraLook) * day
    highlights.threshold.value = T.MathUtils.lerp(drive, 0.49, mapOptics)
    highlights.exposure.value = 1 / (1 - 0.91 * mapOptics * (1 - day))
    this.stages[5].uniforms.bloomWeight.value = 1.95 + 0.55 * mapOptics
    for (let i = 0; i < this.buffers.length; i++) {
      this.mesh.material = this.stages[i]
      gl.setRenderTarget(this.buffers[i])
      gl.render(this.screen, this.camera)
    }
  }
}
