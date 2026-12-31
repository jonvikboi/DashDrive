varying vec2 vUv;
varying vec3 vP,vN,vC;
varying float vShade;
uniform float uAutoLights,uWet,uBeams,uDepth,uHasShadow;
uniform vec3 uSun,uLight,uDir,uRight;

uniform vec2 uBlink;
uniform vec2 uPolice;
uniform mat4 uShadowProj;
uniform highp sampler2DShadow uShadowMap;
uniform int uStreetCount;
uniform vec4 uStreet[6];
uniform int uResponders;
uniform vec4 uBars[4];
uniform vec3 uStrobes[4];
uniform int uCars;
uniform vec4 uCarLights[2],uCarDir[2];
uniform vec3 uCarColor[2];
uniform float uCarHigh[2];

float sq(float x){return x*x;}
float sat(float x){return clamp(x,0.,1.);}
float rnd(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
  vec2 a=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(rnd(a),rnd(a+vec2(1,0)),f.x),mix(rnd(a+vec2(0,1)),rnd(a+1.),f.x),f.y);
}
// Keep the lattice centred on the same rocks even when the moving
// coordinate system shifts by 256 metres. Only the second axis wraps.
float worldNoise(vec2 xz,float cells){
  vec2 p=xz*(cells/256.);
  vec2 a=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  vec2 b=a+1.;
  a.y=mod(a.y,cells);
  b.y=mod(b.y,cells);
  return mix(mix(rnd(a),rnd(vec2(b.x,a.y)),f.x),mix(rnd(vec2(a.x,b.y)),rnd(b),f.x),f.y);
}
vec3 lampSpace(vec3 p){
  vec3 v=p-uLight;
  return vec3(dot(v,uRight),dot(v,cross(uRight,uDir)),dot(v,uDir));
}
// Project each dipped reflector in its own angular coordinates. The
// left-hand traffic optics lift the verge and dip toward opposing drivers.
// Feather the shield over a small angle so the step follows hills and walls.
float dipped(vec3 l,float side){
  float z=max(0.,l.z);
  float x=(l.x-.685*side)/(z+.86)-side*.019;
  float rise=.043*smoothstep(.024,.24,-x);
  float notch=.012*exp(-sq((x-.365)/.155));
  float wing=.023*smoothstep(.42,.86,abs(x));
  float edge=z*(-.013+rise-notch+wing+.0016*side)-.012;
  float cut=l.y-edge;
  float blur=.047+.0048*z+.009*z*abs(x);
  float shield=1.-smoothstep(-blur,blur,cut);
  float fan=exp(-sq(x/.58)-sq((l.y+.32+.042*z)/(.62+.123*z)));
  // The filament image is concentrated just below the lip of the shield.
  float focus=exp(-sq((x+.018)/.139)-sq((cut+.057+.014*z)/(.19+.022*z)));
  float wash=exp(-sq(x/.31)-sq((l.y+.31+.05*z)/(.42+.068*z)));
  float veil=exp(-sq(x/.92)-sq(l.y/(.96+.17*z)));
  return (.88*fan+.69*wash+3.18*focus+.31*veil)*shield+.074*veil;
}
float beam(vec3 l){
  if(uBeams<.5 || l.z<-.32)return 0.;
  float z=max(l.z,0.);
  float nearFade=smoothstep(-.32,1.7,l.z);
  if(uBeams<1.5){
    return nearFade*.5*(dipped(l,-1.)+dipped(l,1.))/(1.+sq(z/31.));
  }
  float lx=abs(l.x)-.69;
  float y=l.y+z*.016;
  float spread=z*.372+1.30;
  float flank=1.-smoothstep(.29,1.55,abs(lx)/spread);
  float cutoff=1.-smoothstep(-.15+.121*z,.25+.519*z,y);
  float core=exp(-sq(lx/(.81+z*.148))-sq((y+.13)/(.69+.116*z)));
  float pool=exp(-sq(lx/spread)-sq((y+.32)/(z*.12+.62)));
  float sides=exp(-sq(l.x/(2.7+z*.97))-sq(y/(1.6+z*.27)));
  return nearFade*((.303*flank+pool*.47+core*1.624)*cutoff+.248*sides)/(1.+sq(z/54.));
}
// One short, outboard-facing beam per front corner. The source positions are
// fixed to the car in the same coordinate system as the dipped and main beams.
float cornerLamp(vec3 l,float side){
  vec3 p=vec3(side*l.x-.91,l.y+.034,l.z-.39);
  float r2=dot(p,p);
  vec3 ray=p*inversesqrt(r2+.008);
  float forward=dot(ray,vec3(.535,-.13,.835));
  float lens=smoothstep(.21,.96,forward);
  float fan=1.-smoothstep(.20,.68,abs(ray.y+.08));
  float spill=smoothstep(.12,.87,ray.x)*smoothstep(-.44,.19,ray.z);
  float range=(1.-smoothstep(39.,155.,r2))/(1.+.32*r2);
  return (lens*(.28+.72*fan)+.33*spill)*range;
}
vec3 blinkLight(vec3 l){
  if(uBlink.x+uBlink.y<.001||l.z>13.||l.z<-.7)return vec3(0.);
  float lamp=0.;
  if(uBlink.x>.0) lamp+=uBlink.x*cornerLamp(l,-1.);
  if(uBlink.y>.0) lamp+=uBlink.y*cornerLamp(l,1.);
  return vec3(1.,.439,.019)*lamp*5.28*(1.-uDay*.873);
}
float shadow(vec3 p){
  if(uHasShadow<.5)return 1.;
  vec4 pos=uShadowProj*vec4(p,1.);
  vec3 q=pos.xyz/pos.w*.5+.5;
  float edge=max(abs(q.x-.5),abs(q.y-.5));
  if(pos.w<=0.||edge>.5||q.z>1.||q.z<0.)return 1.;
  vec2 texel=1./vec2(textureSize(uShadowMap,0));
  // Bilinear hardware PCF at four rotated offsets. The varying depth of a
  // headlamp's perspective map needs a different bias from the sun.
  float bias=uHasShadow>1.5 ? .000075+.00184/max(1.,pos.w) : .00049;
  float depth=q.z-bias*max(1.,texel.y*900.);
  vec2 dx=texel*vec2(.85,.34);
  vec2 dy=texel*vec2(-.34,.85);
  float v=texture(uShadowMap,vec3(q.xy+dx,depth))
         +texture(uShadowMap,vec3(q.xy-dx,depth))
         +texture(uShadowMap,vec3(q.xy+dy,depth))
         +texture(uShadowMap,vec3(q.xy-dy,depth));
  return mix(.12+v*.22,1.,smoothstep(.398,.5,edge));
}
float lampVisibility(float visibility){
  return uHasShadow>1.5 ? mix(.18,1.,visibility) : 1.;
}
vec3 sunlight(){
  return mix(vec3(.99,.925,.825),vec3(1.,.55,.286),uDusk+uSunrise*.87)*(.86-.64*uRain-.63*uFog)*(1.-.88*uOvercast);
}
vec3 ambient(){
  vec3 sky=mix(vec3(.38,.464,.545),vec3(.5,.46,.486),uDusk+uSunrise*.53);
  sky=mix(sky,vec3(.522,.569,.618),uOvercast);
  return mix(vec3(.048,.057,.091),sky,uDay)+(uDusk+uSunrise*.89)*vec3(.139,.091,.088)+vec3(.56,.62,.82)*uFlash;
}
// Horizontal lightbar optics, plus weaker spill below the roofline. Use
// the same two coloured sources on the verge, car bodies and road.
vec3 responseLight(vec3 p){
  vec3 light=vec3(0.);
  for(int i=0;i<4;i++){
    if(i>=uResponders)break;
    vec3 d=p-uBars[i].xyz;
    float r2=dot(d,d);
    if(r2>625.)continue;
    float band=1.-smoothstep(.23,1.,abs(d.y)*inversesqrt(1.+r2));
    float falloff=(1.-smoothstep(110.,625.,r2))/(1.+.126*r2);
    light+=uStrobes[i]*uBars[i].w*(.57+1.29*band)*falloff;
  }
  return light;
}
vec3 visitor(vec3 p){
  vec3 light=responseLight(p);
  for(int i=0;i<2;i++){
    if(i>=uCars)break;
    vec3 d=p-uCarLights[i].xyz;
    vec3 dir=uCarDir[i].xyz;
    float z=dot(d,dir);
    if(z<.0||z>73.)continue;
    // Two dipped beams. The beam cut-off and width follow the car's grade and yaw.
    float x=abs(dot(d.xz,vec2(dir.z,-dir.x)))-uCarDir[i].w;
    float y=d.y-z*dir.y;
    float high=uCarHigh[i];
    float dip=1.-smoothstep(.01+(.092*high-.019)*z,.37+(.046+.19*high)*z,y);
    float lamps=exp(-sq(x/(.55+z*.148))-sq((y+.48)/(.58+z*.074)));
    float fringe=exp(-sq(x/(1.26+z*.43))-sq(y/(1.3+z*.17)));
    float power=smoothstep(0.,1.6,z)*(1.-smoothstep(43.+high*11.,73.,z))/(1.+sq(z/(17.+12.*high)));
    light+=uCarColor[i]*uCarLights[i].w*(1.88*lamps*dip+.66*fringe*(.18+.82*dip))*power;
  }
  return light;
}
// Roof-mounted lamps light the verges above the dipped beam cut-off. A lower,
// narrower pair at the grille casts the corresponding pools on the pavement.
vec3 patrol(vec3 l){
  if(uPolice.x+uPolice.y<.001||l.z>58.)return vec3(0.);
  vec3 roof=l-vec3(0.,.98,-1.64);
  float distance2=dot(roof,roof);
  float falloff=(1.-smoothstep(1050.,3200.,distance2))/(1.+distance2*.013);
  float z=max(0.,l.z);
  float stripe=exp(-sq(roof.y/(1.65+z*.21)));
  float right=smoothstep(-1.,1.,l.x/(2.8+z*.25));
  vec3 red=vec3(1.,.016,.029)*uPolice.x;
  vec3 blue=vec3(.027,.173,1.)*uPolice.y;
  vec3 wide=(red*(1.-right*.81)+blue*(.19+.81*right))*(.42+1.82*stripe)*falloff;
  vec3 near=mix(red,blue,right)*exp(-sq((abs(l.x)-1.12)/(.96+.19*z))-sq((l.y+.4)/(.73+.1*z)));
  float throwLight=smoothstep(0.,1.05,z)/(1.+sq(z/13.));
  return (wide+near*throwLight*2.12)*(1.-.81*uDay);
}
vec3 lights(float intensity, float transmission){
  vec3 beamColor=vec3(1.,.984,.979)*(intensity*(1.-uDay*.81));
  return visitor(vP)+beamColor*transmission+patrol(lampSpace(vP))*(.29+.71*transmission);
}
// A downward, soft-edged pool from each luminaire. The wet road adds a
// broken, stretched lobe along the reflection of the matching emitter.
vec3 streetLight(vec3 n,float wet){
  vec3 result=vec3(0.);
  for(int i=0;i<6;i++){
    if(i>=uStreetCount)break;
    vec3 q=uStreet[i].xyz-vP;
    float d2=dot(q.xz,q.xz);
    if(q.y<.01||d2>360.)continue;
    vec3 lamp=q*inversesqrt(dot(q,q)+.0001);
    float face=max(0.,dot(n,lamp));
    float falloff=1.-smoothstep(90.,338.,d2);
    float beam=smoothstep(.33,.81,lamp.y);
    float power=falloff*(.23+.77*face)*(.17+.92*beam)/(1.+.009*d2);
    vec3 tint=uStreet[i].w>0.?vec3(1.,.721,.408):vec3(.78,.88,1.);
    if(wet>.015){
      vec3 eye=normalize(cameraPosition-vP);
      vec3 axis=normalize(lamp+eye);
      float along=dot(axis.xz,eye.xz);
      float across=dot(axis.xz,vec2(-eye.z,eye.x));
      power+=wet*falloff*exp(-11.*along*along-260.*across*across)*3.4;
    }
    result+=tint*abs(uStreet[i].w)*power;
  }
  return result;
}
vec3 mist(vec3 col,vec3 l){
  vec3 delta=vP-cameraPosition;
  float d=length(delta);
  float openSky=openness();
  float f=density(d);
  vec3 air=airColor();
  #ifndef RAIN_VERTEX
    // Beyond the last visible slope, softly reveal the matching sky. High
    // peaks need silhouette coverage too, even when their colour is fogged.
    if(delta.y>.032*d){
      float reach=uHorizon;
      distanceFade(d,.62*reach,.96*reach);
    }
  #endif
  vec3 c=mix(col,air,f);
  if(uBeams>.5&&l.z>0.){
    float cone=exp(-sq(l.x/(1.+l.z*.58))-sq(l.y/(1.+l.z*.212)));
    float haze=(1.-exp(-d*.044))*(.123+.106*uRain+.218*uFog)*(1.-openSky*(.58*uDay+.24));
    c+=cone*haze*vec3(.91,.94,1.)*(1.-uDay*.79)*(1.-smoothstep(.46,1.,f))*airPath();
  }
  if(uPolice.x+uPolice.y>.001){
    float side=smoothstep(-1.,1.,l.x/(1.4+abs(l.z)*.48));
    vec3 scatter=mix(vec3(1.,.036,.04)*uPolice.x,vec3(.036,.25,1.)*uPolice.y,side);
    c+=airPath()*(1.-f)*scatter*(.021+.071*uRain+.134*uFog)*(1.-uDay*.83)*smoothstep(0.,14.,d);
  }
  return c;
}
vec3 illuminate(vec3 surface,vec3 n,vec3 l,float ao,float softness){
  float key=max(dot(n,uSun),0.);
  float lamp=beam(l);
  float facing=abs(dot(n,normalize(uLight-vP)));
  float face=mix(facing,1.,softness);
  float visibility=shadow(vP);
  float transmission=lampVisibility(visibility);
  vec3 direct=sunlight()*(uDay*(uHasShadow>1.5?1.:visibility))*(key+.11*softness);
  vec3 lit=ambient()*ao+direct+(lights(lamp,transmission)+blinkLight(l)*transmission)*face;
  #if defined(ROADSIDE) || defined(YARDS) || defined(LOT_LIGHTS)
    if(uStreetCount>0) lit+=streetLight(n,0.);
  #endif
  return surface*lit;
}
