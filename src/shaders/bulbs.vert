// The point size includes the soft halo. Scale down the energy of
// subpixel bulbs so the eaves don't turn into a solid line at a distance.
attribute vec2 lamp;
uniform vec2 uPixel;
uniform float uTime, uRain, uDay, uFog, uDecor;
varying vec3 radiance;

float pattern(float x){
  x=fract(x*.1031);
  x*=x+33.33;
  return fract(x*(x+x));
}
float brightness(float phase){
  if(phase<0.)return 1.;
  if(uDecor<1.5){
    // Opposite phases swap roughly every 0.69 s with a small filament fade.
    float wave=sin(4.55*uTime+phase);
    return mix(.012,1.34,smoothstep(-.24,.24,wave));
  }
  // Uneven electrical faults: a short dip, a few false starts, then
  // steady light. Each section has its own timing and length of outage.
  float beat=uTime*(.67+.27*fract(phase*3.7))+phase;
  float fault=pattern(floor(beat)+phase*47.);
  float age=fract(beat);
  float contact=pattern(floor(uTime*13.+phase*4.)+phase*73.);
  if(fault>.39 && age<.15+.29*fault){
    if(age<.055+.072*fault)return .009;
    return contact<.45?.029:1.14;
  }
  return .85+.2*contact;
}
void main(){
  vec4 p=modelViewMatrix*vec4(position,1.);
  gl_Position=projectionMatrix*p;
  float d=length(p.xyz);
  float pixels=lamp.x*projectionMatrix[1][1]/(2.*uPixel.y*max(.8,-p.z));
  gl_PointSize=clamp(4.5*pixels,4.,56.);
  float energy=pow(min(1.,pixels/.97),1.45);
  float pulse=brightness(lamp.y);
  float visibility=(1.-smoothstep(119.,158.,d))*exp(-d*(.0065+.007*uRain+.029*uFog));
  radiance=color*(5.8-3.9*uDay)*energy*visibility*pulse;
}
