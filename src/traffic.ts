import * as T from 'three'
import { placeVehicle, type Vehicle } from './vehicle'
import { fleet, PATROL_OFFSET, POLICE } from './fleet'
import { emergencyLights } from './emergency'
import { MAX_OUTBOUND } from './outbound'
import { hazards, type Arrival } from './oncoming'
import { smoke } from './smoke'
import { smooth, type Route } from './route'
import type { Simulation } from './sim'
import type { Uniforms } from './assets'
import vertexShader from './shaders/traffic.vert?raw'
import vehicleShader from './shaders/traffic.frag?raw'
import { lighting } from './atmosphere'

const paints = [
  [0.62, 0.68, 0.76],
  [0.16, 0.27, 0.5],
  [1, 1, 1],
  [0.68, 0.084, 0.041],
  [0.106, 0.125, 0.154],
  [0.19, 0.376, 0.296],
  [0.64, 0.485, 0.336],
]

// Contact darkening follows all the axle positions, including both sets of
// dual wheels on the articulated truck, independent of the direct shadow.
function contactMaterial(uniforms: Uniforms) {
  return new T.ShaderMaterial({
    uniforms,
    vertexShader: `
      uniform vec2 uSize;
      uniform float uHitch;
      uniform mat3 uTow;
      varying vec2 vGround;
      void main(){
        vGround=position.xz*(uSize+vec2(1.,1.35));
        vec3 p=vec3(vGround.x,.015,vGround.y);
        if(uHitch>0. && p.z<uHitch){
          vec3 pivot=vec3(0.,0.,uHitch);
          p=pivot+uTow*(p-pivot);
        }
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      uniform vec3 uHubs[5];
      uniform vec2 uSize;
      varying vec2 vGround;
      void main(){
        vec2 edge=abs(vGround)-.5*uSize+vec2(.27,.42);
        float body=1.-smoothstep(.0,.71,length(max(edge,vec2(0.))));
        float tyres=0.;
        for(int i=0;i<5;i++){
          vec3 hub=uHubs[i];
          if(hub.x<=0.)break;
          vec2 d=(vec2(abs(vGround.x),vGround.y)-hub.zy)/vec2(.21,hub.x);
          tyres=max(tyres,exp(-dot(d,d)));
        }
        gl_FragColor=vec4(.005,.008,.011,min(.96,.81*body+.55*tyres));
      }`,
    transparent: true,
    depthWrite: false,
    blending: T.CustomBlending,
    blendSrc: T.SrcAlphaFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
    blendSrcAlpha: T.ZeroFactor,
    blendDstAlpha: T.OneFactor,
  })
}

export class Traffic {
  private strobes = true
  private slots: T.Group[] = []
  private player: Arrival = { s: 0, lane: 0, lateral: 0, shape: 0, speed: 0, paint: 3, tint: 0.28 }
  private front = new T.Vector3()
  private direction = new T.Vector3()
  private lens = new T.Vector3()
  private eye = new T.Vector3()
  private roadside: Arrival = {
    s: 0,
    lateral: PATROL_OFFSET,
    lane: PATROL_OFFSET,
    speed: 0,
    shape: POLICE,
    paint: 0,
    tint: 0.54,
  }

  constructor(
    scene: T.Scene,
    private u: Uniforms,
    private bodies: Vehicle[],
  ) {
    const plates = numberPlates()
    const footprint = new T.PlaneGeometry(1, 1, 1, 24).rotateX(-Math.PI / 2)
    for (let i = 0; i < 4 + MAX_OUTBOUND; i++) {
      const uniforms = {
        ...u,
        uDrive: { value: 0 },
        uHubs: { value: bodies[0].hubs },
        uSize: { value: new T.Vector2() },
        uHitch: { value: 0 },
        uTow: { value: new T.Matrix3() },
        uHazards: { value: 0 },
        uHigh: { value: 0 },
        uStopped: { value: 0 },
        uBrake: { value: 0 },
        tPlate: { value: plates },
        uPlate: { value: 0 },
        tBody: { value: bodies[0].map },
        uResponse: { value: new T.Vector4(0, 0, 0, 0) },
        uPaint: { value: new T.Vector3() },
        uBulb: { value: new T.Vector3() },
      }
      const body = new T.Mesh(
        bodies[0].geometry,
        new T.ShaderMaterial({
          uniforms,
          vertexShader,
          fragmentShader: lighting + vehicleShader,
          side: T.DoubleSide,
        }),
      )
      const car = new T.Group()
      const contact = new T.Mesh(footprint, contactMaterial(uniforms))
      contact.layers.set(1)
      // The vertex stage expands the unit plane to the chassis dimensions.
      contact.frustumCulled = false
      car.add(body, contact)
      car.userData.body = body
      car.userData.contact = contact
      car.userData.tow = uniforms.uTow.value
      if (i !== 2) {
        const plume = smoke(u)
        car.userData.plume = plume
        car.add(plume)
      }
      car.visible = false
      this.slots.push(car)
      scene.add(car)
    }
  }
  private rearPose(car: T.Group, rig: Vehicle, anchor: T.Vector3) {
    const dir = this.direction.set(0, 0, 1)
    if (rig.hitch) {
      const tow = car.userData.tow
      anchor.z -= rig.hitch
      anchor.applyMatrix3(tow)
      anchor.z += rig.hitch
      dir.applyMatrix3(tow)
    }
    return dir.applyQuaternion(car.quaternion)
  }
  private drive(
    car: T.Group,
    v: Arrival,
    origin: number,
    route: Route,
    camera: T.PerspectiveCamera,
    brake?: number,
  ) {
    const outgoing = brake !== undefined
    const spec = fleet[v.shape],
      rig = this.bodies[v.shape]
    const body = car.userData.body as T.Mesh<T.BufferGeometry, T.ShaderMaterial>
    const mat = body.material.uniforms
    placeVehicle(car, rig, car.userData.tow, v.s, v.lateral, outgoing, origin, route)
    if (v.laneSpeed && v.crashAge === undefined) {
      // Turn into the shoulder, then straighten as the lateral motion settles.
      car.rotateY((outgoing ? -1 : 1) * Math.atan2(v.laneSpeed, Math.max(spec.length * 1.6, v.speed)))
    }
    body.geometry = rig.geometry
    mat.tBody.value = rig.map
    mat.uPlate.value = Math.floor(v.tint * 8) % 8
    mat.uHubs.value = rig.hubs
    mat.uHitch.value = rig.hitch
    mat.uSize.value.set(spec.width, spec.length)
    mat.uDrive.value = outgoing ? v.s : -v.s
    mat.uPaint.value.fromArray(paints[v.paint])
    mat.uBrake.value = brake ?? 0
    mat.uHigh.value = v.flash ?? 0
    const stopped = v.crashAge !== undefined
    mat.uStopped.value = +(stopped || v === this.roadside)
    const blink = (mat.uHazards.value = hazards(v))
    mat.uResponse.value.set(0, 0, 0, 0)
    if (this.strobes && rig.bar)
      emergencyLights(this.u, car, rig, v.shape, v.tint, outgoing, camera, mat.uResponse.value)
    const plume = car.userData.plume as ReturnType<typeof smoke>
    if (plume) plume.visible = stopped
    if (stopped) {
      const [x, y, z] = outgoing ? rig.rearSignal : rig.frontSignal
      const end = (outgoing ? -1 : 1) * (spec.length / 2 + 0.12)
      plume.position.set(spec.width * (v.tint < 0.5 ? -0.27 : 0.27), spec.heavy ? 0.97 : 0.74, end)
      if (outgoing) this.rearPose(car, rig, plume.position)
      const shader = plume.material.uniforms
      shader.uAge.value = v.crashAge
      shader.uPulse.value = blink
      shader.uSeed.value = v.tint * 74
      shader.uTrail.value = (outgoing ? 1 : -1) * (v.impactVelocity ?? 0)
      const u = this.u,
        j = u.uWarningCount.value
      if (blink > 0.001 && j < 2) {
        const p = this.front.set(0, y, z)
        const dir = outgoing
          ? this.rearPose(car, rig, p)
          : this.direction.set(0, 0, 1).applyQuaternion(car.quaternion)
        p.applyQuaternion(car.quaternion).add(car.position)
        u.uWarnings.value[j].set(p.x, p.y, p.z, blink)
        u.uWarningDir.value[j].set(dir.x, dir.y, dir.z, x)
        u.uWarningCount.value++
      }
    }
    return mat.uBulb.value.set(1.04 - 0.18 * v.tint, 0.84 + 0.13 * v.tint, 0.61 + 0.48 * v.tint)
  }
  update(sim: Simulation, origin: number, camera: T.PerspectiveCamera, strobes: boolean, overhead = false) {
    const car = this.slots[3 + MAX_OUTBOUND]
    car.visible = overhead
    if (overhead) {
      this.drive(car, this.player, 0, sim.route, camera, +sim.braking)
      const p = sim.pos
      car.position.set(p.x, p.y + 0.035, p.z)
      car.rotation.set(sim.pitch, -sim.bearing, sim.roll, 'YXZ')
      car.userData.contact.visible = !sim.airborne
      car.rotateY(Math.PI)
    }
    this.strobes = strobes
    const u = this.u
    const service = this.slots[2]
    const e = sim.events
    service.visible = e.kind === 'Roadside assistance'
    u.uResponders.value = 0
    u.uWarningCount.value = 0
    if (service.visible) {
      this.roadside.s = e.position
      this.drive(service, this.roadside, origin, sim.route, camera, 0)
    }
    const vehicles = sim.traffic.cars
    const light = sim.sky.trafficLights
    u.uCars.value = light > 0 || vehicles.some(v => (v.flash ?? 0) > 0.001) ? vehicles.length : 0
    for (let i = 0; i < 2; i++) {
      const car = this.slots[i],
        v = vehicles[i]
      car.visible = !!v
      if (!v) continue
      const [headX, headY, headZ] = this.bodies[v.shape].head
      const high = v.flash ?? 0
      u.uCarHigh.value[i] = high
      const hue = u.uCarColor.value[i] as T.Vector3
      hue.copy(this.drive(car, v, origin, sim.route, camera))
      const dir = this.direction.set(0, 0, 1).applyQuaternion(car.quaternion)
      const center = this.front
        .set(0, headY, headZ + 0.04)
        .applyQuaternion(car.quaternion)
        .add(car.position)
      // The aperture reacts to daylight. A high-beam warning is visible
      // at noon without bleaching the asphalt like a second sun.
      const output = v.crashAge === undefined ? light + (1.48 - light) * high : 0
      const power = output * (1 - smooth(130, 199, v.s - sim.s)) * (0.84 - 0.17 * e.rain)
      u.uCarLights.value[i].set(center.x, center.y, center.z, power * (0.74 - 0.702 * u.uDay.value))
      u.uCarDir.value[i].set(dir.x, dir.y, dir.z, headX)
      this.eye.subVectors(camera.position, center)
      const dist = this.eye.length()
      const facing = dir.dot(this.eye.normalize())
      const strength =
        smooth(0.18, 0.94, facing) *
        (1 - smooth(48, 140, dist)) *
        (1 - smooth(0, 68, dist) * 0.69) *
        power *
        (1 + 0.32 * high) *
        (1 - 0.71 * u.uDay.value)
      for (let j = 0; j < 2; j++) {
        const uv = u.uLenses.value[2 * i + j]
        this.lens
          .set(j ? headX : -headX, headY, headZ + 0.038)
          .applyQuaternion(car.quaternion)
          .add(car.position)
          .applyMatrix4(camera.matrixWorldInverse)
        const depth = -this.lens.z
        if (depth < 0.2 || !strength) {
          uv.set(0, 0, 0, 0)
          continue
        }
        this.lens.applyMatrix4(camera.projectionMatrix)
        uv.set(0.5 + 0.5 * this.lens.x, 0.5 + 0.5 * this.lens.y, 1 / depth, strength)
      }
    }
    u.uTailCount.value = 0
    for (let i = 0; i < MAX_OUTBOUND; i++) {
      const car = this.slots[3 + i],
        v = sim.outbound.cars[i]
      car.visible = !!v && v.s - sim.s < 216
      if (!car.visible) continue
      this.drive(car, v, origin, sim.route, camera, v.brake)
      const running = v.crashAge === undefined ? light : 0
      const j = u.uTailCount.value
      const range = v.s - sim.s
      if (j === 2 || range <= -26 || range >= 115 || !(running || v.brake)) continue
      const rig = this.bodies[v.shape]
      const tail = this.front.set(0, rig.tail[1], rig.tail[2])
      const dir = this.rearPose(car, rig, tail)
      tail.applyQuaternion(car.quaternion).add(car.position)
      const fade = 1 - smooth(68, 115, range)
      // The rear lights disappear from the cabin before the dipped
      // beams leave the pavement alongside us during an overtake.
      const power = (0.137 * running + 1.13 * v.brake) * fade * smooth(-3, 2, range)
      u.uTails.value[j].set(tail.x, tail.y, tail.z, power)
      u.uTailDir.value[j].set(dir.x, dir.y, dir.z, rig.tail[0])
      // The tractor's headlights can point away from the trailer on a bend.
      const [x, y, z] = rig.head
      const beam = this.front.set(0, y, z).applyQuaternion(car.quaternion).add(car.position)
      const aim = this.direction.set(0, 0, 1).applyQuaternion(car.quaternion)
      u.uForwardLights.value[j].set(beam.x, beam.y, beam.z, running * fade * smooth(-26, -4, range))
      u.uForwardDir.value[j].set(aim.x, aim.y, aim.z, x)
      u.uTailCount.value++
    }
  }
}

// A single atlas for all plate numbers and the bus destination displays.
function numberPlates() {
  const canvas = document.createElement('canvas')
  const ids = ['RG 7241', 'ZN 1508', 'PP 3186', 'KL 2072', 'TL 9071', 'FD 4158', 'BX 0612', 'SN 5377']
  const destinations = ['05 PINES', '12 CANYON', '07 COAST']
  canvas.width = 320
  canvas.height = (ids.length + destinations.length) * 108
  const g = canvas.getContext('2d')!
  g.textAlign = 'center'
  g.fillStyle = '#080a0e'
  g.fillRect(0, 0, canvas.width, canvas.height)
  for (const id of ids) {
    g.fillStyle = '#e4dfc8'
    g.fillRect(6, 5, 308, 98)
    g.fillStyle = '#304468'
    g.fillRect(6, 5, 22, 98)
    g.fillStyle = '#171b23'
    g.font = 'bold 67px monospace'
    g.fillText(id, 170, 78, 268)
    g.translate(0, 108)
  }
  g.fillStyle = '#ffc250'
  g.font = 'bold 84px monospace'
  for (const name of destinations) {
    g.fillText(name, 160, 83, 290)
    g.translate(0, 108)
  }
  const map = new T.CanvasTexture(canvas)
  map.flipY = false
  return map
}
