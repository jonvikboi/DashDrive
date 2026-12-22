import * as T from 'three'
import type { Uniforms } from './assets'

// One instanced draw only while this vehicle is disabled. The frames are
// camera-facing but move in world space with buoyancy and a light crosswind.
// Recycling in shader time keeps smoke still when the simulation is paused.
export function smoke(u: Uniforms) {
  const quad = new T.PlaneGeometry(1, 1)
  const geometry = new T.InstancedBufferGeometry()
  geometry.setIndex(quad.index)
  geometry.setAttribute('position', quad.attributes.position)
  geometry.setAttribute('uv', quad.attributes.uv)
  geometry.instanceCount = 22
  geometry.boundingSphere = new T.Sphere(new T.Vector3(0.4, 1.8, 0), 4.8)
  const material = new T.ShaderMaterial({
    uniforms: {
      uDay: u.uDay,
      uRain: u.uRain,
      uBeams: u.uBeams,
      uAge: { value: 0 },
      uPulse: { value: 0 },
      uSeed: { value: 0 },
      uTrail: { value: 0 },
    },
    vertexShader: `
      uniform float uAge,uSeed,uTrail;
      varying vec2 vUV;
      varying vec3 vPhase;
      void main(){
        float id=float(gl_InstanceID);
        float phase=mod(uAge-id*.152,3.344);
        float born=step(id*.152,uAge);
        float t=phase/3.344;
        float seed=id*4.173+uSeed;
        float spin=sin(seed)*2.+phase*(.25+.42*cos(seed*2.));
        float a=cos(spin),b=sin(spin);
        vUV=mat2(a,b,-b,a)*(uv-.5);
        vec4 center=modelMatrix*vec4(0.,0.,0.,1.);
        center.xyz+=vec3(phase*(.27+.12*sin(seed))+.12*sin(2.7*phase+seed),
            phase*(1.24-.14*cos(seed))+.075*sin(seed*3.),
            phase*.095+sin(phase+seed)*(.09+.14*phase));
        center.xyz -= modelMatrix[2].xyz * (phase * uTrail * .32);
        vec4 eye=viewMatrix*center;
        float size=(.48+phase*.77)*(.93+.2*cos(seed));
        eye.xy+=position.xy*size;
        gl_Position=projectionMatrix*eye;
        float fade=born*smoothstep(0.,.18,phase)*(1.-smoothstep(.24,1.,t));
        fade*=(1.-smoothstep(60.,117.,-eye.z))*(1.-.54*smoothstep(1.,20.,abs(uTrail)));
        vPhase=vec3(t,seed,fade);
      }`,
    fragmentShader: `
      uniform float uDay,uRain,uBeams,uPulse;
      varying vec2 vUV;
      varying vec3 vPhase;
      float hash(vec2 p){
        vec3 v=fract(p.xyx*vec3(.1031,.103,.0973));
        v+=dot(v,v.yzx+33.33);
        return fract((v.x+v.y)*v.z);
      }
      float cloud(vec2 p){
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
                   mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
      }
      void main(){
        float r=length(vUV);
        if(r>.5 || vPhase.z<.002)discard;
        vec2 p=vUV*5.8+vec2(vPhase.y,vPhase.x*.91);
        float f=cloud(p)*.57+cloud(p*2.17)*.29+cloud(p*4.81)*.14;
        float edge=1.-smoothstep(.045,.49,r+(f-.5)*.29);
        float density=edge*smoothstep(.19,.86,f)*vPhase.z*(1.-smoothstep(.41,.5,r));
        vec3 tone=mix(vec3(.061,.073,.094),vec3(.27,.281,.293),uDay);
        tone*=.59+f*.73+vPhase.x*.42;
        tone+=vec3(.129,.126,.117)*step(.5,uBeams)*(1.-uDay)*(1.-vPhase.x);
        tone+=vec3(.31,.092,.017)*uPulse*(1.-smoothstep(.02,.42,vPhase.x));
        gl_FragColor=vec4(tone,density*(.59-.14*uRain));
      }`,
    depthWrite: false,
    transparent: true,
    blending: T.CustomBlending,
    blendSrc: T.SrcAlphaFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
    blendSrcAlpha: T.ZeroFactor,
    blendDstAlpha: T.OneFactor,
  })
  const plume = new T.Mesh(geometry, material)
  plume.layers.set(1)
  plume.visible = false
  plume.renderOrder = 3
  return plume
}
