uniform sampler2D tGravel,tSky;
uniform mat4 projectionMatrix;
#ifdef ROADSIDE
  uniform sampler2D tPanel;
#endif
#ifdef LOT_LIGHTS
  uniform vec4 uLotLights[LOT_LIGHTS];
  uniform vec3 uLotColors[LOT_LIGHTS];
  uniform sampler2D tSprig,tPine;

  vec3 porchLight(vec3 n) {
    vec3 sum=vec3(0.);
    for(int i=0;i<LOT_LIGHTS;i++){
      vec4 lamp=uLotLights[i];
      if(lamp.w==0.)break;
      vec3 delta=lamp.xyz-vSection;
      float r2=dot(delta,delta);
      float diffuse=max(0.,dot(n,delta)*inversesqrt(.04+r2));
      float falloff=(.2+.8*diffuse)*(1.-smoothstep(4.,21.,r2))/(.76+r2);
      vec3 tint=uLotColors[i];
      sum+=tint*abs(lamp.w)*falloff;
    }
    return sum;
  }
#endif
#ifdef MARINE
uniform float uHullFade;
#endif
float seam(float q, float width) {
  float aa = max(.001, fwidth(q)*.65);
  return (1.-smoothstep(width-aa,width+aa,abs(fract(q+.5)-.5)))*(1.-smoothstep(.28,.96,aa));
}
vec3 glazing(vec3 dir){
  vec3 sky=airColor();
  vec2 envUV=vec2(atan(dir.x,-dir.z)*.159155+.16+uTime*.00021,.5+asin(clamp(dir.y,.012,1.))*.31831);
  vec3 clouds=texture2D(tSky,envUV).rgb;
  float treeline=noise(dir.xz*33.)*.14-.026;
  float h=smoothstep(treeline-.038,treeline+.064,dir.y);
  vec3 env=mix(ambient()*vec3(.24,.36,.41),sky*(.48+.78*clouds),h);
  float sun=pow(max(0.,dot(dir,uSun)),220.)*uDay;
  return env+sunlight()*sun*1.85;
}

void main(){
  vec2 du=dFdx(vUv),dv=dFdy(vUv);
  vec2 footprint=abs(du)+abs(dv);
  float d=distance(vP,cameraPosition);
  #ifndef MARINE
    distanceFade(d,128.,166.);
  #else
    if(uHullFade<1. && coverage()>uHullFade)discard;
  #endif
  #ifdef ROADSIDE
    if(uAltitude>380.&&coverage()<smoothstep(380.,565.,uAltitude))discard;
  #endif
  // Finish codes match Details.quad. The patterned fence is cut out in
  // both the shadow and colour passes so the slats cast individual shadows.
  int kind=int(floor(vC.x));
  vec2 uv=vUv;
  float coverageWidth=footprint.x;
  float picket=abs(fract(uv.x)-.5);
  // Close gaps gradually once individual fence slats no longer span a
  // pixel. Use the same coverage for the shadow and colour passes.
  float solid=smoothstep(.22,.64,coverageWidth);
  if(kind==10 && (picket>mix(.329,.501,solid) || uv.y>1.-.225*mix(picket,.16,solid))) discard;
  #ifdef LOT_LIGHTS
    vec4 sprig=vec4(0.);
    if(kind==26 && webThread(uv)<0.)discard;
    if(kind==19 || kind==31) {
      sprig=kind==19?texture2D(tSprig,uv):texture2D(tPine,uv);
      if(sprig.a<.31) discard;
    }
  #endif
  if(uDepth>.5){gl_FragColor=vec4(1.);return;}
  vec3 albedo=vec3((fract(vC.x)-.1)/.8,vC.yz);
  vec3 eye=normalize(cameraPosition-vP);
  vec3 n=normalize(vN);
  if(dot(eye,n)<0.)n=-n;
  vec3 l=lampSpace(vP);
  float grit=texture2D(tGravel,uv*.612).r;
  float night=max(uAutoLights,.51*(uDusk+uSunrise));
  float ao=.91;
  albedo*=.907+.26*grit;
  if(kind==1){
    float row=uv.y*5.83;
    // The lower lip of each clapboard receives a narrow contact shadow.
    float lip=1.-smoothstep(.0,.24,fract(row));
    float siding=1.-.22*seam(row,.047)-.13*lip+.068*fract(row);
    albedo*=mix(siding,1.,smoothstep(.28,.88,footprint.y*5.83));
    albedo*=.71+.29*smoothstep(.0,.61,uv.y);
    albedo*=.92+.119*noise(uv*vec2(1.2,.4))+.043*noise(uv*vec2(9.5,.33));
  }else if(kind==2 || kind==11){
    bool brick=kind==11;
    vec2 tiling=brick?vec2(3.91,10.8):vec2(2.82,5.2);
    vec2 cell=uv*tiling, pixel=footprint*tiling;
    float row=floor(cell.y);
    cell.x+=brick?mod(row,2.)*.5:rnd(vec2(row,.367));
    float joint=max(seam(cell.y,.071),seam(cell.x,.027));
    float finish=(.76+.28*rnd(floor(cell))+.06*grit)*(1.+(brick?.37:-.41)*joint);
    if(!brick)finish*=.75+.29*fract(cell.y);
    albedo*=mix(finish,brick?.995:.77,smoothstep(.3,.95,max(pixel.x,pixel.y)));
  }else if(kind==3 || kind==13){
    vec2 grain=kind==3?uv:uv.yx;
    float board=grain.x*6.5;
    float span=kind==3?footprint.x:footprint.y;
    float fibre=mix(noise(grain*vec2(70.,2.)),.5,smoothstep(.25,1.,span*70.));
    float planks=.84+.21*rnd(vec2(floor(board),.13))+.17*fibre-.54*seam(board,.029);
    albedo*=mix(planks,1.,smoothstep(.25,.82,span*6.5));
  }else if(kind==4){
    // Raised panels inside the horizontal door sections, with a lit
    // lower bevel and a shadow along the top of the recess.
    vec2 size=vec2(1.29,2.05),cell=uv*size;
    vec2 bevel=abs(fract(cell)-.5)-vec2(.419,.383);
    float edge=max(bevel.x,bevel.y);
    float aa=clamp(.54*fwidth(edge),.007,.15);
    float relief=smoothstep(-.095-aa,-.032+aa,edge)*(1.-smoothstep(.0,.047+aa,edge));
    float shade=mix(.69,1.09,step(fract(cell.y),.5)*step(bevel.x,bevel.y));
    albedo*=1.-.34*seam(cell.y,.038)-.094*seam(cell.x,.021);
    albedo*=mix(1.,shade,relief*(1.-smoothstep(.1,.29,fwidth(cell.y))));
    albedo*=.67+.33*smoothstep(.0,.31,uv.y);
  }else if(kind==10){
    albedo*=mix(1.-.24*smoothstep(.22,.32,picket),.69,solid);
  }else if(kind==12){
    albedo*=.73+.66*grit;
    albedo*=1.-.2*seam(uv.y*.534,.008);
    albedo*=1.-.24*uWet;
  }else if(kind==14){
    albedo*=.86+.37*noise(uv*vec2(12.,4.)+vec2(.12,uTime*1.3))+.14*seam(uv.x*7.,.028);
  }else if(kind==17){
    float leaves=texture2D(tGravel,uv*1.23).r;
    albedo*=.48+1.2*leaves+.22*noise(uv*16.);
    ao=.67+.29*abs(n.y);
    float flower=smoothstep(.66,.72,leaves)*smoothstep(.35,.69,noise(uv*13.));
    albedo=mix(albedo,vec3(.79,.29,.121),flower);
  }
  #ifdef LOT_LIGHTS
    if(kind==19 || kind==31){
      albedo*=.35+sprig.rgb/max(sprig.a,.5)*2.3;
      ao=.54+.46*uv.y;
      n=normalize(n+vec3(0.,.51,0.));
    }
  #endif
  #ifdef ROADSIDE
    float retro=1.;
    if(kind==32){
      // Decode the printed panel before applying retroreflection. The
      // dark, uncoated lettering must stay legible in high beams.
      // Filter within one atlas cell, including when the entire lettering
      // is smaller than one pixel. Leave the nearby print sharp.
      vec2 cell=(floor(uv*4.)+.5)*.25;
      vec2 inset=min(.58*footprint,vec2(.115));
      vec2 st=clamp(uv,cell-.125+inset,cell+.125-inset);
      float filterScale=mix(.86,1.24,smoothstep(.006,.036,max(footprint.x,footprint.y)));
      vec3 paint=textureGrad(tPanel,st,du*filterScale,dv*filterScale).rgb;
      float film=smoothstep(.205,.56,max(paint.r,max(paint.g,paint.b)));
      albedo=paint*paint*(.085+.915*film);
    }else if(kind==36){
      // Both directions of the trail see a chevron toward the inside bend.
      vec2 p=uv-.5;
      vec2 aa=clamp(.55*footprint,vec2(.001),vec2(.24));
      vec2 edge=1.-smoothstep(vec2(.46)-aa,vec2(.46)+aa,abs(p));
      float offset=abs(p.x+.9*abs(p.y)-.226);
      float fade=aa.x+.9*aa.y;
      float yellow=edge.x*edge.y*smoothstep(.187-fade,.187+fade,offset);
      albedo=mix(vec3(.011,.015,.018),albedo,yellow);
    }else if(kind==37){
      // Integrate the slanted paint over the pixel instead of laying
      // diagonal polygons on top of the work barrier.
      vec2 p=uv-.5;
      float stripe=(p.x*2.48-p.y*.156)/.322;
      float span=max(.002,dot(footprint,vec2(2.48,.156))/.322);
      vec2 ends=stripe+.242+vec2(-.5,.5)*span;
      vec2 integral=floor(ends)*.484+min(fract(ends),vec2(.484));
      retro=clamp((integral.y-integral.x)/span,0.,1.)*(1.-smoothstep(.414,.49,abs(p.x)));
      albedo=mix(vec3(.912,.891,.729),albedo,retro);
    }
  #endif
  vec3 color=illuminate(albedo,n,l,ao,.18);
  #ifdef LOT_LIGHTS
    if(night>.001 && d<86.) color+=albedo*porchLight(n)*night*(1.-smoothstep(57.,86.,d));
  #endif
  float fresnel=pow(sat(1.-abs(dot(eye,n))),4.);
  float mask=1.;
  if(kind>=5 && kind<=7){
    // Cool glass reflects the sky at grazing angles. Recessed curtains,
    // a warm ceiling and dark interior silhouettes parallax behind it.
    vec3 r=reflect(-eye,n);
    float grazing=clamp(dot(eye,n),.25,1.);
    // Derive one colour temperature and curtain offset per pane from
    // its plane, so it stays fixed as the camera and world origin move.
    float roomSeed=.45;
    #ifdef LOT_LIGHTS
      roomSeed=noise(vec2(2.37*dot(vSection.xz,n.xz),n.x*3.67));
    #endif
    vec2 back=uv-vec2(dot(eye,cross(n,vec3(0,1,0))),eye.y)*.41/grazing;
    back.x+=roomSeed*8.5;
    float blind=.5+.5*cos(back.x*26.)*(1.-smoothstep(.065,.205,footprint.x));
    float curtain=smoothstep(.27,.78,sin(back.x*2.6+1.3))*(.56+.44*blind);
    float furniture=smoothstep(.22,.31,back.y-.66*noise(vec2(back.x*2.45,1.1)));
    float lights=exp(-sq((back.y-2.64)*3.9))*pow(.5+.5*cos(back.x*3.4),7.);
    float lighting=(.14+.42*furniture+.29*curtain+.13*smoothstep(1.,2.7,back.y)+lights*.82);
    vec3 room=(vec3(.036,.052,.063)*lighting+vec3(.186,.155,.109)*curtain)*uDay;
    vec3 bulb=mix(vec3(1.,.457,.18),vec3(.96,.778,.593),roomSeed);
    if(kind==6) room+=bulb*night*(lighting+.034*blind)*.88;
    room*=.7+.3*smoothstep(.0,.119,min(uv.x,uv.y));
    color=mix(room+color*.24,glazing(r)*vec3(.53,.78,.92),.39+.45*fresnel);
    if(kind==7)color*=.63;
  }else if(kind==8){
    color+=albedo*night*3.75;
  }else if(kind==9){
    vec2 p=uv*vec2(3.1,5.6);
    float a=noise(p+vec2(uTime*.31,uTime*.51));
    float b=noise(p.yx*1.61-vec2(uTime*.48,-uTime*.36));
    vec3 ripple=normalize(n+vec3(a-.5,0.,b-.5)*(.049+.11*uRain));
    vec3 r=reflect(-eye,ripple);
    vec3 reflection=glazing(r);
    float caustic=pow(sat(1.-abs(a-b)*3.6),3.);
    vec3 water=albedo*(.72+caustic*.37)*(.27+uDay*.68)+vec3(.012,.36,.43)*night;
    color=mix(water,reflection,.12+.45*fresnel)+color*.23;
    // Feed the rippled ray into the existing shoreline reflection pass.
    vec3 ray=mat3(viewMatrix)*r;
    mask=-1.-sat(.5+.5*ray.y*projectionMatrix[1][1]/max(.28,-ray.z));
  }else if(kind==14){
    color+=albedo*night*.46;
  }else if(kind==18){
    color+=albedo*night*(.16+.28*pow(.5+.5*cos(uv.x*2.9),3.));
  }else if(kind==15){
    color+=albedo*(.59+night*5.);
  }else{
    vec3 r=reflect(-eye,n);
    color+=sunlight()*pow(sat(dot(r,uSun)),39.)*uDay*(.027+.13*uWet);
  }
  #ifdef LOT_LIGHTS
    if(kind>=20 && kind<=30)color=trimFinish(kind,color,albedo,uv,n,eye,night);
  #endif
  #ifdef ROADSIDE
    if(kind==32 || kind==33 || kind==36 || kind==37) {
      float returned=smoothstep(.026,.26,beam(l)*lampVisibility(shadow(vP)));
      if(kind==32)color/=1.+.53*(1.-uDay)*max(color.r,max(color.g,color.b));
      color+=albedo*retro*returned*(1.-.94*uDay)*(.49+.51*abs(dot(n,eye)))*(kind==32?1.26:2.31);
    }else if(kind==34){
      float blink=smoothstep(.68,.91,cos(uTime*7.55));
      color+=albedo*(.14+blink*(.92+2.85*night));
    }else if(kind==35){
      color+=albedo*(.24+8.26*night);
    }
  #endif
  gl_FragColor=vec4(mist(color,l),mask);
}
