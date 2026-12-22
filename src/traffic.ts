import * as T from 'three'
import { model } from './vehicle'
import { fleet } from './fleet'
import { MAX_OUTBOUND } from './outbound'
import { hazards, type Arrival } from './oncoming'
import { crossing, rampHeight } from './pavement'
import { smoke } from './smoke'
import { point, road, smooth, type Route } from './route'
import type { Simulation } from './sim'
import type { Uniforms } from './assets'
import vertexShader from './shaders/world.vert?raw'
import { lighting } from './atmosphere'

// The wheel rotations stay in the vertex stage so the whole vehicle is a
// single indexed placement even while its wheels turn.
const rolling = vertexShader
  .replace('void main(){', 'uniform float uRoll; uniform vec3 uAxles; void main(){')
  .replace(
    'vShade=1.;',
    `
    if(color.r>9.){
      vC.r-=10.;
      vec2 hub=vec2(uAxles.x,position.z>0.?uAxles.y:uAxles.z);
      float a=sin(uRoll),b=cos(uRoll);
      mat2 turn=mat2(b,a,-a,b);
      p.yz=hub+turn*(p.yz-hub);
      n.yz=turn*n.yz;
    }
    if(color.r==6. && color.g>.5){
      vC.gb=vec2(.5+(position.z-color.b)/1.287,(position.y-1.742)/1.208);
    }
    if(color.r==8.){
      bool bus=color.b>.5;
      vC.r=bus?8.75:8.;
      vC.gb=vec2(.5+sign(position.z)*position.x/(bus?1.465:.495),.5+(position.y-color.g)/(bus?.208:.137));
    }
    vShade=1.;
  `,
  )
const fragmentShader =
  lighting +
  `
uniform float uStopped,uBrake,uPlate,uHigh,uHazards;
uniform sampler2D tPlate;
uniform mat4 modelMatrix;
uniform vec3 uPaint, uBulb;
void main(){
  if(uDepth>.5){gl_FragColor=vec4(1.);return;}
  vec3 l=lampSpace(vP);
  vec3 n=normalize(vN);
  vec3 v=normalize(cameraPosition-vP);
  if(dot(n,v)<0.)n=-n;
  float kind=vC.r;
  float visibility=shadow(vP);
  float lamp=beam(l)*(1.-.85*uDay)*lampVisibility(visibility);
  float facing=abs(dot(n,normalize(uLight-vP)));
  vec3 diffuse=ambient()*.86+sunlight()*uDay*(uHasShadow>1.5?1.:visibility)*(.105+.87*max(0.,dot(n,uSun)))
    +lamp*(.26+.39*facing)*vec3(1.,.974,.963)+blinkLight(l)*.61+patrol(l)*.77;
  vec3 color;
  if(kind<2.5||abs(kind-6.)<.5){
    bool glazing=kind>5.5;
    bool painted=kind>1.5&&!glazing;
    vec3 base=glazing?vec3(.038,.062,.084):(painted?uPaint:vC);
    vec3 reflection=reflect(-v,n);
    float rim=pow(1.-abs(dot(n,v)),3.);
    float horizon=smoothstep(.025,.65,reflection.y);
    float treeline=worldNoise(reflection.xz*vec2(281.6,435.2)+vP.xz,10.);
    vec3 sky=mix(vec3(.066,.092,.138),vec3(.31,.408,.541),uDay)*(.53+.47*treeline)*horizon;
    float clearcoat=glazing?.92:(painted?.42:.09);
    float highlight=pow(max(0.,dot(reflection,uSun)),98.)*uDay*(1.-uOvercast);
    float beamSpot=pow(max(0.,dot(reflection,normalize(uLight-vP))),65.);
    color=base*diffuse+sky*(.19+.61*rim)*clearcoat;
    color+=(highlight+lamp*beamSpot*.24)*clearcoat;
    color+=vec3(.092,.109,.125)*rim*clearcoat*(uDay+.7*lamp);
    if(glazing){
      color+=vec3(.048,.056,.07)*smoothstep(.39,.88,treeline)*uDay;
      if(vC.g>0.){
        // A glimpse of the far windows and pairs of seat backs behind
        // the tinted glass. These stay in the vehicle's local coordinates.
        float column=abs(fract(2.*vC.g)-.5);
        float seat=(1.-smoothstep(.31,.36,column))*(1.-smoothstep(.41,.46,vC.b+.24*column));
        float light=smoothstep(.14,.32,vC.b)*(1.-smoothstep(.72,.91,vC.b));
        color+=vec3(.086,.102,.114)*light*(1.-.91*seat)*(.09+.91*uDay);
      }
    }
  }else if(kind>7.5){
    vec2 plate=clamp(vC.gb,.005,.995);
    bool bus=kind>8.5;
    vec3 base=texture2D(tPlate,vec2(plate.x,(plate.y+(bus?8.:uPlate))/9.)).rgb;
    color=bus ? base*(1.73-.59*uDay) : base*(min(diffuse*.81,vec3(.82))+vec3(.16,.15,.13)*uAutoLights*(.45+.55*plate.y)+lamp*.049);
  }else if(kind<3.5||kind>6.5){
    float angle=dot(v,normalize(mat3(modelMatrix)*vec3(0.,0.,1.)));
    float power=kind>6.5?1.45:1.23+5.18*smoothstep(.38,.94,angle);
    vec3 glass=vec3(.31,.345,.38)*diffuse+vec3(.19,.21,.24)*uDay*(.3+.7*abs(n.y));
    float glow=max(uAutoLights,uHigh)*(1.-uStopped);
    color=mix(glass,uBulb*power*(1.-uDay*.42)*(1.+uHigh*1.71),glow);
  }else if(kind<4.5){
    // The running light is only the perimeter of the lens. Braking also
    // lights the inner diode banks and the separate high-mounted strip.
    float aim=dot(v,normalize(mat3(modelMatrix)*vec3(0.,0.,-1.)));
    float rear=.32+.68*smoothstep(.14,.89,aim);
    float running=(1.-step(.5,vC.g))*uAutoLights*(1.-uStopped);
    vec3 housing=vec3(.294,.007,.012)*diffuse*(1.-.78*step(1.5,vC.g));
    vec3 diode=vec3(1.,.012,.014)*(.92*running+uBrake*(3.65+1.6*vC.g));
    diode+=vec3(.0,.224,.109)*step(.5,vC.g)*uBrake;
    color=housing+rear*diode;
  }
  else{
    float pulse=vC.g<.5?uBeacon.w:vC.g<1.5?uHazards:mix(.39*uAutoLights,uHazards,uStopped);
    color=vec3(.41,.136,.014)*diffuse+vec3(1.,.314,.016)*pulse*(vC.g>1.5?1.72:6.51);
  }
  distanceFade(length(l),149.,209.);
  gl_FragColor=vec4(mist(color,l),1.);
}`
function flare() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const g = canvas.getContext('2d')!
  const gradient = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [radius, a] of [
    [0, 1],
    [0.061, 0.98],
    [0.15, 0.41],
    [0.28, 0.17],
    [0.52, 0.063],
    [1, 0],
  ]) {
    gradient.addColorStop(radius, 'rgba(255,255,255,' + a + ')')
  }
  g.fillStyle = gradient
  g.fillRect(0, 0, 128, 128)
  return new T.CanvasTexture(canvas)
}
const paints = [
  [0.42, 0.47, 0.52],
  [0.16, 0.24, 0.36],
  [0.63, 0.66, 0.68],
  [0.47, 0.059, 0.032],
  [0.096, 0.114, 0.134],
  [0.184, 0.31, 0.259],
  [0.465, 0.367, 0.271],
]
export class Traffic {
  private bodies = fleet.map((_, i) => model(i))
  private map = flare()
  private slots: T.Group[] = []
  private front = new T.Vector3()
  private direction = new T.Vector3()
  private lens = new T.Vector3()
  private eye = new T.Vector3()
  private beacon: T.SpriteMaterial
  constructor(
    scene: T.Scene,
    private u: Uniforms,
  ) {
    this.beacon = new T.SpriteMaterial({
      map: this.map,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    })
    this.beacon.color.setRGB(1, 0.33, 0.028)
    // Block the sky under the chassis and deepen the four tyre contacts,
    // independently of which side of the car faces the sun or our headlights.
    const shadow = new T.ShaderMaterial({
      vertexShader: `
        varying vec2 vGround;
        void main(){
          vGround=position.xy;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: `
        varying vec2 vGround;
        void main(){
          vec2 p=abs(vGround);
          vec2 edge=p-vec2(.70,1.7);
          float body=1.-smoothstep(.0,.65,length(max(edge,vec2(0.))));
          vec2 contact=(p-vec2(.856,1.41))/vec2(.195,.295);
          float tyres=exp(-dot(contact,contact));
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
    const footprint = new T.PlaneGeometry(2.85, 5.3)
    const plates = numberPlates()
    for (let i = 0; i < 3 + MAX_OUTBOUND; i++) {
      const stopped = i === 2
      const body = new T.Mesh(
        this.bodies[0],
        new T.ShaderMaterial({
          uniforms: {
            ...u,
            uRoll: { value: 0 },
            uAxles: { value: new T.Vector3(0.34, 1.365, -1.45) },
            uHazards: { value: 0 },
            uHigh: { value: 0 },
            uStopped: { value: +stopped },
            uBrake: { value: 0 },
            uPlate: { value: 0 },
            tPlate: { value: plates },
            uPaint: { value: new T.Vector3(0.82, 0.68, 0.31) },
            uBulb: { value: new T.Vector3(1, 0.76, 0.34) },
          },
          vertexShader: rolling,
          fragmentShader,
          vertexColors: true,
          side: T.DoubleSide,
        }),
      )
      const car = new T.Group()
      const contact = new T.Mesh(footprint, shadow)
      contact.layers.set(1)
      contact.rotation.x = -Math.PI / 2
      contact.position.y = 0.022
      car.add(body, contact)
      car.userData.body = body
      if (!stopped) {
        const plume = smoke(u)
        car.userData.plume = plume
        car.add(plume)
      }
      if (stopped) {
        const bar = new T.Mesh(new T.BoxGeometry(0.97, 0.136, 0.19), body.material)
        const colors = []
        for (let j = 0; j < 24; j++) colors.push(5, 0, 0)
        bar.geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
        bar.position.set(0, 1.594, -0.5)
        car.add(bar)
        for (const side of [-1, 0, 1]) {
          const glow = new T.Sprite(this.beacon)
          glow.layers.set(1)
          glow.position.set(0.72 * side, side ? 0.62 : 1.72, side ? -2.32 : -0.5)
          glow.scale.set(side ? 2.62 : 5.7, side ? 1.92 : 2.34, 1)
          car.add(glow)
        }
      }
      car.visible = false
      this.slots.push(car)
      scene.add(car)
    }
  }
  private pose(car: T.Group, s: number, d: number, origin: number, route: Route) {
    const r = road(s, route),
      p = point(r, d)
    car.position.set(p.x, p.y + 0.016, p.z + origin)
    car.rotation.set(Math.atan(r.grade), -r.yaw, r.bank, 'YXZ')
  }
  private drive(car: T.Group, v: Arrival, origin: number, route: Route, brake?: number) {
    this.pose(car, v.s, v.lateral, origin, route)
    const outgoing = brake !== undefined
    if (outgoing) car.rotateY(Math.PI)
    const spec = fleet[v.shape],
      end = spec.length / 2
    const body = car.userData.body as T.Mesh<T.BufferGeometry, T.ShaderMaterial>
    body.geometry = this.bodies[v.shape]
    const contact = car.children[1]
    contact.scale.set(spec.width / fleet[0].width, spec.length / fleet[0].length, 1)
    // Lift each axle over the same curved profile the player drives on.
    const site = crossing(v.s)
    if (Math.abs(v.s - site.s) < 7) {
      const r = road(v.s, route)
      const scale = (outgoing ? 1 : -1) / (r.len * (1 - v.lateral * r.curve))
      const a = rampHeight(site, v.s + spec.front * scale, v.lateral)
      const b = rampHeight(site, v.s + spec.rear * scale, v.lateral)
      const slope = (a - b) / (spec.front - spec.rear)
      car.position.y += a - slope * spec.front
      car.rotateX(-Math.atan(slope))
    }
    const mat = body.material.uniforms
    mat.uPaint.value.fromArray(paints[v.paint])
    mat.uPlate.value = Math.floor(v.tint * 8) % 8
    mat.uBrake.value = brake ?? 0
    mat.uAxles.value.set(spec.heavy ? spec.radius : 0.34, spec.front, spec.rear)
    mat.uRoll.value = ((outgoing ? v.s : -v.s) / spec.radius) % (Math.PI * 2)
    mat.uHigh.value = v.flash ?? 0
    const stopped = v.crashAge !== undefined
    mat.uStopped.value = +stopped
    const blink = (mat.uHazards.value = hazards(v))
    const plume = car.userData.plume as ReturnType<typeof smoke>
    plume.visible = stopped
    if (stopped) {
      const face = outgoing ? -1 : 1
      plume.position.set(
        spec.width * (v.tint < 0.5 ? -0.27 : 0.27),
        spec.heavy ? 0.97 : 0.74,
        face * (end + (spec.heavy ? 0.16 : -0.14)),
      )
      const shader = plume.material.uniforms
      shader.uAge.value = v.crashAge
      shader.uPulse.value = blink
      shader.uSeed.value = v.tint * 74
      shader.uTrail.value = (outgoing ? 1 : -1) * (v.impactVelocity ?? 0)
      const u = this.u,
        j = u.uWarningCount.value
      if (blink > 0.001 && j < 2) {
        const p = this.front
          .set(0, outgoing ? spec.tailY : spec.headY, face * end)
          .applyQuaternion(car.quaternion)
          .add(car.position)
        const dir = this.direction.set(0, 0, 1).applyQuaternion(car.quaternion)
        u.uWarnings.value[j].set(p.x, p.y, p.z, blink)
        u.uWarningDir.value[j].set(dir.x, dir.y, dir.z, spec.width * 0.43)
        u.uWarningCount.value++
      }
    }
    return mat.uBulb.value.set(1.04 - 0.18 * v.tint, 0.84 + 0.13 * v.tint, 0.61 + 0.48 * v.tint)
  }
  update(sim: Simulation, origin: number, camera: T.PerspectiveCamera) {
    const u = this.u
    const service = this.slots[2]
    const e = sim.events
    service.visible = e.kind === 'Roadside assistance'
    u.uBeacon.value.w = 0
    if (service.visible) {
      this.pose(service, e.position, 3.15, origin, sim.route)
      service.rotateY(Math.PI)
      this.beacon.opacity = e.age % 0.72 < 0.363 ? 1 : 0
      const p = service.position
      u.uBeacon.value.set(p.x, p.y + 1.5, p.z, this.beacon.opacity)
    }
    const vehicles = sim.traffic.cars
    const light = sim.sky.trafficLights
    u.uWarningCount.value = 0
    u.uCars.value = light > 0 || vehicles.some(v => (v.flash ?? 0) > 0.001) ? vehicles.length : 0
    for (let i = 0; i < 2; i++) {
      const car = this.slots[i],
        v = vehicles[i]
      car.visible = !!v
      if (!v) continue
      const spec = fleet[v.shape]
      const high = v.flash ?? 0
      u.uCarHigh.value[i] = high
      const hue = u.uCarColor.value[i] as T.Vector3
      hue.copy(this.drive(car, v, origin, sim.route))
      const dir = this.direction.set(0, 0, 1).applyQuaternion(car.quaternion)
      const center = this.front
        .set(0, spec.headY, spec.length / 2 + 0.04)
        .applyQuaternion(car.quaternion)
        .add(car.position)
      // The aperture reacts to daylight. A high-beam warning is visible
      // at noon without bleaching the asphalt like a second sun.
      const output = v.crashAge === undefined ? light + (1.48 - light) * high : 0
      const power = output * (1 - smooth(130, 199, v.s - sim.s)) * (0.84 - 0.17 * e.rain)
      u.uCarLights.value[i].set(center.x, center.y, center.z, power * (0.74 - 0.702 * u.uDay.value))
      u.uCarDir.value[i].set(dir.x, dir.y, dir.z, spec.headX)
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
          .set(j ? spec.headX : -spec.headX, spec.headY, spec.length / 2 + (spec.heavy ? 0.15 : -0.025))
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
      this.drive(car, v, origin, sim.route, v.brake)
      const running = v.crashAge === undefined ? light : 0
      const spec = fleet[v.shape]
      const j = u.uTailCount.value
      const range = v.s - sim.s
      if (j === 2 || range <= -26 || range >= 115 || !(running || v.brake)) continue
      const dir = this.direction.set(0, 0, 1).applyQuaternion(car.quaternion)
      const tail = this.front
        .set(0, spec.tailY, -spec.length / 2)
        .applyQuaternion(car.quaternion)
        .add(car.position)
      const fade = 1 - smooth(68, 115, range)
      // The rear lights disappear from the cabin before the dipped
      // beams leave the pavement alongside us during an overtake.
      const power = (0.137 * running + 1.13 * v.brake) * fade * smooth(-3, 2, range)
      u.uTailBeam.value[j] = running * fade * smooth(-26, -4, range)
      u.uTails.value[j].set(tail.x, tail.y, tail.z, power)
      u.uTailDir.value[j].set(dir.x, dir.y, dir.z, spec.tailX)
      u.uTailLength.value[j] = spec.length - 0.1
      u.uTailCount.value++
    }
  }
}

function numberPlates() {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 648
  const g = canvas.getContext('2d')!
  const ids = ['RG 7241', 'ZN 1508', 'PP 3186', 'KL 2072', 'TL 9071', 'FD 4158', 'BX 0612', 'SN 5377']
  g.textAlign = 'center'
  g.fillStyle = '#080a0e'
  g.fillRect(0, 0, 256, 72)
  g.fillStyle = '#ffc250'
  g.font = 'bold 40px monospace'
  g.fillText('07 COAST', 128, 50)
  g.translate(0, 72)
  for (const id of ids) {
    g.fillStyle = '#e4dfc8'
    g.fillRect(0, 0, 256, 72)
    g.fillStyle = '#304468'
    g.fillRect(0, 0, 22, 72)
    g.fillStyle = '#171b23'
    g.font = 'bold 51px monospace'
    g.fillText(id, 137, 58)
    g.translate(0, 72)
  }
  return new T.CanvasTexture(canvas)
}
