uniform sampler2D tSign;
// The warning panels share a 512 px per sign atlas. Clamp the filter
// footprint to this panel so distant cutouts never sample a neighbour.
vec4 signSample(vec2 uv,vec2 dx,vec2 dy){
  vec2 tile=512./vec2(textureSize(tSign,0));
  vec2 base=floor(uv/tile)*tile;
  vec2 inset=min(.465*tile,.55*(abs(dx)+abs(dy)));
  return textureGrad(tSign,clamp(uv,base+inset,base+tile-inset),dx,dy);
}
void main(){
  vec2 dx=dFdx(vUv),dy=dFdy(vUv);
  if(vC.r>4.5 && (abs(vUv.x)>(abs(vUv.y)-.36)*.42||abs(vUv.x)<(abs(vUv.y)-.84)*.42))discard;
  if(uDepth>.5){
    if(vC.r>.5 && vC.r<1.5 && signSample(vUv,dx,dy).a<.3)discard;
    gl_FragColor=vec4(1.);
    return;
  }
  distanceFade(distance(cameraPosition,vP),148.,209.);
  vec3 l=lampSpace(vP);
  vec3 n=normalize(vN);
  float kind=vC.r, brightness=vC.g;
  float light=beam(l);
  vec3 color;
  float ink=0.;
  if(kind<.5){
    vec2 uv=vUv;
    float stain=noise(vec2(uv.y*.34,uv.x*50.));
    float grit=.035*rnd(floor(uv*140.))+.08*stain;
    float band=.644+.39*n.y+grit;
    vec3 metal=vec3(.644,.672,.698)*band*brightness;
    vec3 viewDir=normalize(cameraPosition-vP);
    float sheen=pow(1.-abs(dot(n,viewDir)),4.);
    color=illuminate(metal,n,l,.95,.51);
    // Stamped horizontal folds and the fasteners on each joint.
    float h=vUv.x;
    float edge=exp(-sq((h-.579)*109.))+exp(-sq((h-.744)*98.));
    float seam=abs(fract(uv.y*.25+.5)-.5);
    float fastener=(1.-smoothstep(.014,.024,abs(h-.65)))*(1.-smoothstep(.004,.012,seam));
    color*=1.+edge*.24-.44*fastener-.18*(1.-smoothstep(.001,.006,seam));
    color+=vec3(.09,.115,.15)*sheen*(uDay+.86*light)+blinkLight(l)*sheen*.12;
    // Galvanized steel reflects the outboard edge of each headlight.
    if(uBeams>.5){
      float d=length(l);
      float pool=exp(-sq((abs(l.x)-1.37)/1.48)-sq(l.y/1.4));
      float near=smoothstep(.0,1.2,l.z)*(1.-smoothstep(4.,13.,d));
      float weight=near*pool*(1.-uDay)*brightness;
      color+=vec3(.78,.85,.93)*weight*(.58+.19*uBeams)*(.91+.32*n.y+.34*edge-.41*fastener);
    }
  }else if(kind<1.5){
    vec4 sign=signSample(vUv,dx,dy);
    if(sign.a<.3)discard;
    vec3 eye=normalize(cameraPosition-vP);
    float angle=smoothstep(.16,.85,abs(dot(n,eye)));
    float transmission=lampVisibility(shadow(vP));
    float retro=smoothstep(.012,.22,light*transmission)*angle*(1.-uDay*.94);
    float film=smoothstep(.13,.8,sign.r);
    ink=1.-film;
    color=sign.rgb*(ambient()+vec3(uDay*.71)+lights(light*.62,transmission)+blinkLight(l));
    // Only the beaded yellow layer sends the light back to the camera.
    color+=vec3(1.,.716,.108)*film*retro*(1.64+.58*min(1.5,light));
  }else if(kind<2.5){
    vec3 pigment=mix(vec3(.91,.953,1.),vec3(1.,.53,.094),brightness);
    float transmission=lampVisibility(shadow(vP));
    float retro=smoothstep(.012,.23,light*transmission)*(1.-uDay*.96);
    color=pigment*(ambient()+.39*uDay+lights(light*2.,transmission)+retro*(3.3+1.8*light)*transmission+blinkLight(l)*3.3);
  }else{
    float x=abs(vUv.x), t=abs(vUv.y);
    float grain=noise(vUv*vec2(32.,14.));
    float wear=.74+.22*grain-.19*(1.-smoothstep(.07,.27,abs(abs(x-1.86)-.79)));
    vec3 pigment;
    if(kind<3.5){
      // Interlocking rubber modules, separated by recessed seams and bolts.
      float unit=vUv.x/.454;
      float seam=abs(fract(unit)-.5);
      float gold=step(.5,fract(.5*unit));
      pigment=mix(vec3(.051,.052,.056),vec3(.96,.585,.059),gold);
      pigment*=1.-.52*smoothstep(.46,.5,seam);
      float bolt=length(vec2(seam-.26,(t-.43)*.86));
      pigment=mix(pigment,vec3(.115),1.-smoothstep(.033,.064,bolt));
    }else if(kind<4.5){
      float stripe=1.-smoothstep(.168,.188,abs(fract((x-.16)/.59)-.5));
      stripe*=smoothstep(.12,.18,t)*(1.-smoothstep(.79,.85,t))*step(.17,x)*step(x,3.52);
      pigment=mix(vec3(.128,.13,.138),vec3(.905,.868,.758),stripe);
    }else{
      pigment=vec3(.861,.848,.782);
    }
    color=illuminate(pigment*wear,n,l,.82,.35);
    color+=light*pigment*.105*(1.-uDay);
  }
  // Extra alpha range is available on HDR targets for preserving sign ink.
  gl_FragColor=vec4(mist(color,l),1.+ink);
}
