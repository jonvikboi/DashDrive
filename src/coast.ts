import * as T from 'three'
import { BAY_APRON, BAY_END, bayOffset, type Route } from './route'
import { island, COLS, ROWS } from './island'
import { bathymetry } from './shore'
import type { Scenery } from './scenery'
import type { Uniforms, Maps } from './assets'
import type { Simulation } from './sim'
import waterVS from './shaders/ocean.vert?raw'
import { waterFS } from './atmosphere'

import { spectrum } from './navigation'
import { Marine } from './marine'

function grid(quality: number) {
  const geo = new T.BufferGeometry()
  const positions = [],
    triangles = []
  const step = [1.32, 1.02, 0.71][quality]
  const axis = (limit: number) => {
    const a = [0]
    for (let x = 0; x < limit;) {
      x += step * (1 + Math.pow(x / 56, 1.83))
      a.push(Math.min(limit, x))
    }
    return a
  }
  const half = axis(16000)
  const cross = [
    ...half
      .slice(1)
      .reverse()
      .map(x => -x),
    ...half,
  ]
  const along = cross
  const stride = cross.length
  for (let i = 0; i < along.length; i++) {
    for (let j = 0; j < stride; j++) {
      positions.push(cross[j], 0, along[i])
      if (!i || !j) continue
      const a = i * stride + j
      triangles.push(a - stride - 1, a - 1, a, a - stride - 1, a, a - stride)
    }
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setIndex(triangles)
  return geo
}
export class Pacific {
  private marine: Marine
  private field = new Uint8Array(512 * 1024)
  private depth = new T.DataTexture(this.field, 512, 1024, T.RedFormat, T.UnsignedByteType)
  private coastMap?: T.DataTexture

  private waves = spectrum.map(() => new T.Vector4())
  private sea: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  private grids: T.BufferGeometry[] = []
  private anchor = new T.Vector2()
  private bay = new T.Vector3(0, BAY_END, BAY_APRON)
  private origin = Infinity
  private route: Route = 'trip'
  constructor(
    scene: T.Scene,
    u: Uniforms,
    maps: Maps,
    hull: T.ShaderMaterial,
    private queue: Scenery,
  ) {
    this.marine = new Marine(scene, hull)
    this.depth.minFilter = this.depth.magFilter = T.LinearFilter
    this.depth.wrapS = this.depth.wrapT = T.ClampToEdgeWrapping
    const mat = new T.ShaderMaterial({
      vertexShader: waterVS,
      fragmentShader: waterFS,
      side: T.DoubleSide,
      uniforms: {
        ...u,
        ...this.marine.uniforms,
        tShore: { value: this.depth },
        uAnchor: { value: this.anchor },
        uBay: { value: this.bay },
        uWaves: { value: this.waves },
        tRipples: { value: maps.normal },
        tFoam: { value: maps.surface },
        tSky: { value: maps.sky },
      },
    })
    this.sea = new T.Mesh(new T.BufferGeometry(), mat)
    this.sea.layers.set(1)
    this.sea.frustumCulled = false
    this.sea.visible = false
    this.sea.renderOrder = 4
    scene.add(this.sea)
  }
  prime(active: boolean) {
    this.sea.visible = active
    if (active) {
      this.sea.geometry = this.grids[0] = grid(0)
      this.depth.needsUpdate = true
    }
  }
  update(sim: Simulation, origin: number, quality: number, horizon: number, eye: T.Vector3) {
    const free = sim.route === 'island'
    const trip = sim.route === 'trip'
    const edge = Math.abs(bayOffset(sim.s)) - BAY_END - BAY_APRON
    this.sea.visible = free || sim.route === 'coast' || (trip && edge < horizon + 16)
    this.marine.update(sim, origin, this.sea.visible ? horizon : 0)
    if (!this.sea.visible) {
      if (trip && edge < horizon + 446) {
        if (!this.grids[quality]) this.grids[quality] = grid(quality)
        for (let d = -256; d <= 512; d += 256) this.queue.prepare('sea', origin + d, sim.route)
      }
      return
    }
    // The level belongs to each point in the bay, independent of where
    // the car is. Far inland the mesh is buried beneath dry terrain.
    this.bay.set(trip ? bayOffset(origin) : 0, trip ? BAY_END : 8192, BAY_APRON)
    if (!free) {
      this.queue.prepare('sea', origin + 256, sim.route)
      this.queue.prepare('sea', origin - 256, sim.route)
    }
    this.sea.geometry = this.grids[quality] ??= grid(quality)
    const uniforms = this.sea.material.uniforms
    if (free) {
      if (!this.coastMap) {
        const data = Uint8Array.from(island().shore, d => Math.max(0, Math.min(255, -d * 6)))
        const map = (this.coastMap = new T.DataTexture(data, COLS, ROWS, T.RedFormat))
        map.minFilter = map.magFilter = T.LinearFilter
        map.needsUpdate = true
      }
      uniforms.tShore.value = this.coastMap
      this.anchor.set(eye.x, eye.z)
    } else {
      uniforms.tShore.value = this.depth
      this.anchor.set(sim.frame.x, origin - sim.s)
    }
    if (!free && (this.origin !== origin || this.route !== sim.route)) {
      this.origin = origin
      this.route = sim.route
      const field = this.queue.take('sea', origin, sim.route)
      if (field) this.field.set(field)
      else bathymetry(this.field, origin, sim.route)
      this.depth.needsUpdate = true
    }
    for (let i = 0; i < spectrum.length; i++) {
      const w = spectrum[i]
      // Subtract the floating origin in double precision, keeping GPU
      // phases small and continuous across arbitrary distances and times.
      const phase = (w.phase - sim.time * w.omega - origin * w.kz) % (2 * Math.PI)
      this.waves[i].set(w.kx, w.kz, w.amp, phase)
    }
  }
}
