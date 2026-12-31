uniform float uStopped,uBrake,uHigh,uHazards;
uniform vec4 uResponse;
uniform sampler2D tBody,tPlate;
uniform float uPlate;
uniform vec3 uPaint,uBulb;

void main(){
  if(uDepth>.5){gl_FragColor=vec4(1.);return;}
  vec3 l=lampSpace(vP);
  float range=length(l);
  distanceFade(range,149.,209.);
  vec3 n=normalize(vN);
  vec3 v=normalize(cameraPosition-vP);
  if(dot(n,v)<0.)n=-n;
  float kind=vC.r;
  float visibility=shadow(vP);
  float lamp=beam(l)*(1.-.85*uDay)*lampVisibility(visibility);
  float facing=abs(dot(n,normalize(uLight-vP)));
  vec3 diffuse=ambient()*.95+sunlight()*uDay*(uHasShadow>1.5?1.:visibility)*(.13+.91*max(0.,dot(n,uSun)))
    +lamp*(.26+.40*facing)*vec3(1.,.974,.963)+blinkLight(l)*.61+patrol(l)*.77;
  vec3 flashes=responseLight(vP);
  diffuse+=flashes*.39;
  if(uStreetCount>0)diffuse+=streetLight(n,0.);
  vec3 color;
  vec3 texel=texture2D(tBody,vUv).rgb;
  texel*=.50+.50*texel;
  if(kind<2.5){
    // The original atlas contains liveries, weathering, baked AO and trim.
    // Tint only neutral paint on the civilian body, keeping red lenses intact.
    vec3 base=texel;
    bool glass=kind>1.5;
    if(glass) base=vec3(.021,.035,.048);
    else if(kind>.5){
      float tint=smoothstep(.045,.33,min(base.r,min(base.g,base.b)));
      base*=mix(vec3(1.),uPaint,tint);
    }
    vec3 reflection=reflect(-v,n);
    float rim=pow(1.-sat(dot(n,v)),3.);
    float horizon=smoothstep(-.02,.55,reflection.y);
    float trees=worldNoise(reflection.xz*vec2(259.,409.)+vP.xz,10.);
    vec3 sky=mix(vec3(.066,.092,.138),vec3(.31,.408,.541),uDay)*(.53+.47*trees)*horizon;
    float finish=glass?.98:mix(.28,.43,uWet);
    float highlight=pow(sat(dot(reflection,uSun)),98.)*uDay*(1.-uOvercast);
    float beamSpot=pow(sat(dot(reflection,normalize(uLight-vP))),65.);
    color=base*diffuse+sky*(.19+.61*rim)*finish;
    color+=(highlight*.57+lamp*beamSpot*.23)*finish;
    color+=vec3(.081,.095,.127)*rim*finish*(uDay+.7*lamp);
    color+=flashes*(.014+.079*rim)*finish;
  }else{
    // Surface-mounted diffusers, with individual LED cells at close range.
    vec2 p=abs(vC.gb*2.-1.);
    float facingEye=sat(dot(n,v));
    float core=1.-smoothstep(.1,1.,length(p));
    float running=uAutoLights*(1.-uStopped);
    float edge=length(max(p-vec2(.68,.49),vec2(0.))/vec2(.32,.51));
    float mask=1.-smoothstep(.51,1.,edge);
    float lens=(.34+.66*core)*mask;
    float rear=.28+.72*smoothstep(.14,.88,facingEye);
    if(kind<3.5){
      float power=1.4+5.3*smoothstep(.38,.94,facingEye);
      vec3 glass=texel*diffuse+vec3(.10,.12,.16)*uDay*(.3+.7*core);
      float glow=max(uAutoLights,uHigh)*(1.-uStopped);
      color=glass+glow*uBulb*power*(lens+.11)*(1.-uDay*.42)*(1.+uHigh*1.71);
    }else if(kind<5.5){
      bool stop=kind>4.5;
      float lit=stop?0.:running*.99;
      float brake=uBrake*(stop?6.8:5.7);
      vec3 housing=stop?vec3(.108,.003,.004):mix(texel,vec3(.26,.006,.012),.73);
      float rib=.84+.16*cos(vC.g*38.);
      color=housing*diffuse+vec3(1.,.014,.021)*rear*(lit+brake)*(lens+.07)*rib;
      color+=vec3(.15,.044,.021)*brake*core*core;
    }else if(kind<8.5){
      bool red=kind>7.5;
      vec3 bulb=red?vec3(1.,.022,.012):vec3(1.,.324,.018);
      float pulse=kind<6.5?uHazards*6.7:running*(red?1.31:.92);
      float scatter=kind<6.5?.22:.042;
      color=bulb*(diffuse*.19+(lens+scatter)*pulse);
    }else if(kind<9.5){
      color=vec3(.026,.029,.035)*diffuse;
    }else if(kind<13.5){
      // Red, blue, forward white takedowns and rear amber warnings.
      vec3 hue=kind<10.5?vec3(1.,.01,.018):kind<11.5?vec3(.012,.114,1.):
        kind<12.5?vec3(.8,.915,1.):vec3(1.,.278,.008);
      float flash=kind<10.5?uResponse.x:kind<11.5?uResponse.y:kind<12.5?uResponse.z:uResponse.w;
      float cells=1.-smoothstep(.18,.48,abs(fract(4.*vC.g)-.5));
      float bar=mix(cells,.67,smoothstep(4.,12.,range));
      float hot=exp(-sq(p.y*3.1))*bar*mask;
      float power=flash*(3.1+9.4*sq(facingEye))*(1.-.24*uDay);
      color=(hue*.168+vec3(.046,.055,.074))*diffuse;
      color+=power*(hue*(.55*lens+.59*hot)+vec3(.33,.36,.44)*hot*hot);
    }else{
      bool bus=kind>14.5;
      float row=bus?(uCoast>=.5?10.:uCanyon>=.5?9.:8.):uPlate;
      vec2 uv=clamp(vC.gb,.006,.994);
      vec3 label=texture2D(tPlate,vec2(uv.x,(row+1.-uv.y)/11.)).rgb;
      vec3 plateLight=min(diffuse*.81,vec3(.82))+vec3(.16,.15,.13)*running*(.45+.55*uv.y)+lamp*.049;
      color=bus?label*(1.73-.59*uDay):label*plateLight;
    }
  }
  gl_FragColor=vec4(mist(color,l),1.);
}
