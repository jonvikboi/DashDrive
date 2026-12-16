// The volume repeats every 32 metres in XZ, so the floating world origin may
// move 256 metres without breaking a drop's trajectory.
attribute vec4 seed;
uniform vec2 uPixel;
uniform vec4 uVelocity;
varying vec2 vLine;
varying vec3 vWater;
void main(){
  gl_Position=vec4(2.,2.,2.,1.);
  if(uDepth>.5 || seed.w>.21+.79*uRain) return;
  vec3 extent=vec3(32.,16.,32.);
  vec3 center=cameraPosition+uDir*6.5+vec3(0.,4.6,0.);
  float gust=.43*uTime;
  float wind=3.05+.86*(seed.z-.5);
  vec3 fall=vec3(wind,-5.9-3.1*rnd(seed.xz),.64+.7*seed.x);
  vec3 flight=fall*uTime-vec3(2.15*cos(gust),0.,0.);
  vec3 r=mod(seed.xyz*extent+flight-center,extent)-extent*.5;
  vec3 pos=center+r;
  vec3 eye=pos-cameraPosition;
  vec3 v=mat3(viewMatrix)*eye;
  if(v.z>-.94 || abs(v.x)>-v.z*2.3 || abs(v.y)>-v.z*.91)return;
  float edge=max(max(abs(r.x),abs(r.z)),abs(r.y)*2.);
  float coverage=(1.-smoothstep(12.6,16.,edge))*smoothstep(.94,2.5,-v.z);
  if(coverage<.001)return;
  vec3 relative=fall+vec3(.9245*sin(gust),0.,0.)-uVelocity.xyz;
  // Express a streak as the true projected relative motion over the exposure.
  relative.xz+=vec2(eye.z,-eye.x)*uVelocity.w;
  vec3 speed=mat3(viewMatrix)*relative;
  vec2 travel=speed.xy-v.xy*speed.z/v.z;
  float len=max(.001,length(travel));
  vec2 axis=travel/len;
  float halfSize=min(-v.z*.054,len*(.0068+.0072*seed.x));
  float width=max(.0022,-v.z*uPixel.y*(.84+.43*seed.y));
  vec2 offset=axis*position.y*halfSize+vec2(axis.y,-axis.x)*position.x*width;
  gl_Position=projectionMatrix*vec4(v.xy+offset,v.z,1.);
  vLine=position.xy;
  vec3 l=lampSpace(pos);
  vec3 ambientLight=vec3(.055,.063,.084)+vec3(.15,.173,.191)*uDay+uFlash*.26;
  vec3 scattered=vec3(.172,.181,.194)*beam(l)+.28*visitor(pos)+.146*patrol(l)+.14*blinkLight(l);
  float energy=(.41+.86*seed.x*seed.x)*coverage*smoothstep(0.,.21,uRain);
  energy*=1./(1.+.076*abs(v.z)+.019*len);
  vWater=(ambientLight+scattered)*energy;
}
