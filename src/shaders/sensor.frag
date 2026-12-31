// The complete view, including the hood, toy, dashboard and wipers, is the
// input to the camera. Alpha carries optical defocus, not transparency.
varying vec2 vUv;
uniform sampler2D tExposure, tGlow;
uniform vec2 uPixel;
uniform float uSignalLost, uMapLift, uMapOptics;
uniform float uTime,uAspect,uStrength,uDay,uRain,uQuality,uCameraLook,uBloom;
float lensLook(){return uCameraLook*(1.-smoothstep(0.,.27,uMapLift));}
float sat(float x){return clamp(x,0.,1.);}
float hash(vec2 a){
  vec3 p=fract(vec3(a.xyx)*vec3(.1031,.103,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
float sq(float x){return x*x;}
const vec3 luma=vec3(.254,.666,.08);
// A small sensor has a narrow useful range. It exposes for the road, lifts
// shaded detail and rolls the sky into warm, nearly colourless highlights.
vec3 develop(vec3 c,float radius2){
  float k=lensLook();
  float day=k*uDay;
  float Y=dot(c,luma);
  float nightLamp=(1.-uDay)*smoothstep(.42,1.2,max(c.r,max(c.g,c.b)));
  float white=smoothstep(.54,1.02,Y);
  float chroma=1.-k*(.35+.33*uDay+.12*white-.21*nightLamp);
  c=vec3(Y)+(c-vec3(Y))*chroma;
  // In shade the black level has a slight plum cast. Hold painted lane
  // lines and clouds close to white and keep the lamps distinct at night.
  float toe=1.-smoothstep(.06,.59,Y);
  c*=1.+k*(.028+.258*uDay);
  c+=k*toe*mix(vec3(.014,.009,.019),vec3(.048,.037,.044),uDay);
  c+=day*vec3(.017,.026,-.015)*smoothstep(.18,.74,Y);
  // The smoked strip across the top of the windshield attenuates the
  // white sky and gives the upper glass its blue-green cast.
  float strip=smoothstep(.717,1.047,vUv.y-.073*sq(vUv.x-.5));
  c*=1.-day*strip*vec3(.438,.212,.293);
  c+=day*strip*vec3(.004,.022,.020);
  float falloff=(.11+.31*k-.145*day)*smoothstep(.17,1.08,radius2);
  // Normalized screen coordinates give portrait and landscape the same
  // gently shaded border. Only the island passes through this lens.
  vec2 edge=vUv*2.-1.;
  float rim=smoothstep(.21,1.7,dot(edge,edge));
  float vignette=rim*(.53+.10*abs(edge.y));
  c*=1.-mix(falloff,vignette,uMapOptics);
  float peak=max(c.r,max(c.g,c.b));
  if(peak>.715)c*=(.715+.333*(1.-exp(-3.*(peak-.715))))/peak;
  return c*.985+.003;
}
// Fine sensor grain changes at the camera's frame rate. Chroma is lower
// resolution, with weak row noise from the line readout.
vec3 recordingNoise(vec2 p,float tick,float row,float exposure){
  vec2 timeKey=mod(tick,4096.)*vec2(1.357,3.913);
  float grain=hash(floor(p)+timeKey)-.5;
  vec2 group=floor(p/vec2(3.,2.))+timeKey;
  vec2 tint=vec2(hash(group+41.52),hash(group+107.3))-.5;
  float shadow=1.-smoothstep(.04,.52,exposure);
  float gain=.109+.047*shadow+.049*shadow*(1.-uDay);
  float field=sin(p.y*2.87+sin(uTime*1.7)*.16);
  float readout=.015*(row-.5)+.009*field+.003*sin(vUv.y*176.+uTime*3.2);
  vec3 noise=vec3(grain*gain+readout);
  noise+=vec3(tint.x,-.344*tint.x-.19*tint.y,tint.y)*(.048+.029*shadow);
  return noise*uStrength*(1.-.65*smoothstep(.78,1.,exposure));
}
vec3 sampleSensor(vec2 uv){return texture2D(tExposure,uv).rgb;}

// The lens is focused down the road. Softness increases toward the edge
// and for the bonnet and cabin inside the near limit of acceptable focus.
// Ring samples record colour at lower resolution than brightness.
vec3 optics(vec2 p,vec2 d,float radius2){
  vec4 centre=texture2D(tExposure,p);
  float look=lensLook();
  if(look+uStrength<.0001)return centre.rgb;
  float close=centre.a;
  float pitch=max(.72,1./(740.*uPixel.y));
  float spread=.43+look*pitch*(.37+.72*radius2+1.17*close);
  vec2 stepUV=uPixel*spread;
  vec2 aberration=d*(.00042+.0036*radius2+.00125*close)*look;
  aberration.x+=.0016*uStrength/uAspect;
  vec2 axis=stepUV*vec2(1.06,.43);
  vec3 a=sampleSensor(p+axis+aberration);
  vec3 b=sampleSensor(p-axis-aberration);
  vec3 soft=.5*(a+b);
  vec3 fringe=(a-b)*vec3(.123,0.,-.123);
  if(uQuality>.5){
    vec2 crossAxis=stepUV*vec2(-.38,.94);
    vec3 top=sampleSensor(p+crossAxis+aberration);
    vec3 bottom=sampleSensor(p-crossAxis-aberration);
    soft=.5*soft+.25*(top+bottom);
    fringe=.5*fringe+(top-bottom)*vec3(.0615,0.,-.0615);
    if(close>.01){
      vec2 inner=vec2(stepUV.x*.48,-stepUV.y*.24);
      soft=.68*soft+.16*(sampleSensor(p+inner)+sampleSensor(p-inner));
    }
  }
  vec3 diff=soft-centre.rgb;
  float blend=clamp(.12+look*(.645+.23*close),0.,.9);
  return centre.rgb+diff*blend+(diff-dot(diff,luma))*.178*look+fringe*look;
}

// A dropped feed replaces the entire picture for a handful of frames.
// Density and line timing move, while mean luminance stays nearly constant.
vec3 lostSignal(vec2 uv){
  float frame=floor(42.*uTime);
  vec2 p=uv*vec2(uAspect,1.)*425.;
  float line=floor(p.y);
  float shift=hash(vec2(line,frame));
  float sync=fract(uv.y+.96*uTime);
  float band=1.-smoothstep(.013,.093,abs(sync-.41));
  float roll=smoothstep(.821,.857,sync)-smoothstep(.872,.889,sync);
  p.x+=28.*shift*band+9.*sin(13.*sync)+frame*37.;
  float speck=hash(floor(p)+vec2(0.,frame));
  float grain=hash(floor(gl_FragCoord.xy)+frame*11.);
  float tear=hash(vec2(floor(p.x*.076),line+frame*5.));
  float y=.036+.56*speck*speck+.11*grain+.08*shift;
  y+=band*(.29*tear-.19)+roll*.17;
  y*=.87+.13*step(.5,fract(p.y*.5));
  vec3 c=vec3(y)*vec3(.97,1.,1.025);
  c+=vec3(1.,-.23,-.89)*(.018+.074*band)*(tear-.5);
  return clamp(c,0.,1.);
}
void main(){
  if(uSignalLost>.5){
    gl_FragColor=vec4(lostSignal(vUv),1.);
    return;
  }
  vec2 d=vUv-.5;
  float tick=floor(uTime*30.);
  float row=hash(vec2(floor(vUv.y*392.),tick));
  vec2 p=vUv+vec2(uStrength*(row-.5)*.0015/uAspect,0.);
  vec2 axis=vec2(uAspect,1.);
  float radius2=4.*dot(d*axis,d*axis)/dot(axis,axis);
  vec3 c=optics(p,d,radius2);
  c+=texture2D(tGlow,p).rgb*uBloom*(.58+uRain*.12);
  // Expose moonlit terrain while retaining the actual time and weather.
  float high=smoothstep(.106,.65,uMapLift);
  float moon=high*(1.-smoothstep(.02,.68,uDay));
  c*=1.+.12*high+2.62*moon;
  vec3 shadows=sqrt(max(c,vec3(0.)))*vec3(.82,.94,1.08);
  c+=moon*(shadows-c)*.94*(1.-smoothstep(.05,.65,dot(c,luma)));
  c=develop(c,radius2);
  if(uStrength>.0)c+=recordingNoise(gl_FragCoord.xy,tick,row,dot(c,luma));
  gl_FragColor=vec4(c,1.);
}
