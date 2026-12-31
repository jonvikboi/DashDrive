uniform sampler2D tTar, tNormal, tSurface, tGravel;
uniform int uTailCount;
uniform float uIsland;
uniform vec4 uTails[2],uTailDir[2];
uniform vec4 uForwardLights[2],uForwardDir[2];
uniform int uWarningCount;
uniform vec4 uWarnings[2],uWarningDir[2];
float strip(float x,float range){
  float aa=max(fwidth(x)*.55,.002);
  return 1.-smoothstep(range-aa,range+aa,abs(x));
}
void main(){
  if(uDepth>.5){gl_FragColor=vec4(1.);return;}
  float canyon=mix(uCanyon,vC.z,uIsland);
  vec3 l=lampSpace(vP);
  vec2 uv=vUv;
  float x=abs(uv.x);
  vec2 m=vec2(uv.x,uv.y);
  float tile=texture2D(tTar,m/5.28).r;
  float grain=texture2D(tTar,m/1.35).r;
  float patches=texture2D(tSurface,m/11.6).r;
  float grime=texture2D(tSurface,m/vec2(1.3,4.3)).r;
  float grooves=1.-smoothstep(.02,.34,abs(abs(x-1.84)-.84));
  float crown=1.-smoothstep(.18,1.15,abs(x-1.84));
  float edge=smoothstep(3.64,4.34,x);
  float shade=1.+.095*crown-.092*grooves-.155*edge;
  float wear=(tile*.58+grain*.36+patches*.7+grime*.16-.316)*shade*.77;
  float ls=texture2D(tTar,vec2(x*.45,uv.y*.024)).g;
  float join=strip(x-2.92-.022*sin(uv.y*.45),.012);
  vec3 asphalt=vec3(.94,.942,.979)*(wear+.32*(ls-.28)-.05*join);
  float gravel=smoothstep(3.98,4.23,x+.37*(grain-.28)+.42*(patches-.42));
  vec3 grit=texture2D(tGravel,m*.4).rgb;
  asphalt=mix(asphalt,grit*vec3(.72,.8,.85),gravel);
  // Paired amber centre lines, a white fog line and worn edges.
  float scratch=clamp(.24+1.72*grain+.86*(tile-.29)+1.8*(grime-.42),.07,.98);
  float yellow=strip(x-.128,.056)*scratch*.89;
  float white=strip(x-3.73,.075)*scratch;
  vec3 paint=mix(vec3(.932,.627,.129),vec3(.967),step(1.,x));
  paint*=1.-.38*(1.-uDay)*step(x,.5);
  asphalt*=mix(vec3(1.),vec3(1.104,.908,.854),canyon);
  yellow+=canyon*(strip(x-.128,.07)*min(1.,scratch+.17)-yellow);
  yellow*=vC.y;
  white*=vC.y;
  vec3 surface=mix(asphalt,paint,yellow+white);
  if(vC.x>.5){
    // Twin wheel ruts and loose material on the shoulders of a dirt trail.
    float rut=1.-smoothstep(.06,.52,abs(x-.85+.14*(patches-.46)));
    float gritShade=dot(grit,vec3(.32,.54,.14));
    float bed=.38+.7*gritShade+.33*grain+.18*patches;
    surface=mix(vec3(.61,.438,.268),vec3(.76,.427,.207),canyon)*bed;
    surface*=1.-.19*rut-.16*smoothstep(2.,3.,x)+.13*grime;
    grooves=rut;
    gravel=.65-.43*rut;
  }
  vec3 tex=texture2D(tNormal,m/4.55).xyz*2.-1.;
  vec3 n=normalize(vN+vec3(tex.x,0.,tex.y)*.22);
  vec3 eye=normalize(cameraPosition-vP);
  float fresnel=pow(1.-sat(dot(eye,n)),4.);
  float water=uWet*smoothstep(.23,.55,patches+(grain-.3)*.45+.036*grooves)*(1.-gravel);
  float wet=smoothstep(.16,.86,uWet)*(1.-gravel);
  // Water collects in small depressions and the worn wheel tracks before
  // joining up. Reserve the render target's alpha for this reflection mask.
  float low=patches+.52*(grain-.31)+.32*(tile-.29)+.05*grooves;
  float pool=wet*(.18+.82*smoothstep(.32,.56,low+.067*wet))*(1.-.74*(yellow+white));
  surface*=.99-.27*water-.19*wet;
  float cone=beam(l);
  float visibility=shadow(vP);
  float transmission=lampVisibility(visibility);
  float vis=uHasShadow>1.5?1.:visibility;
  float face=mix(abs(dot(n,normalize(uLight-vP))),1.,.53);
  vec3 direct=sunlight()*(uDay*vis)*(max(dot(n,uSun),0.)+.0583);
  vec3 turn=blinkLight(l)*transmission;
  vec3 lit=lights(cone,transmission);
  vec3 color=surface*(ambient()+direct+(lit+turn)*face);
  if(uStreetCount>0)color+=surface*streetLight(n,wet*(.29+.71*pool)*sat(.29+grain*1.8));
  vec3 sky=mix(vec3(.076,.116,.18),vec3(.608,.702,.807),uDay);
  sky=mix(sky,vec3(.619,.66,.702),uOvercast);
  sky=mix(sky,vec3(.838,.49,.303),.63*uDusk+.48*uSunrise);
  color+=sky*fresnel*(.042+.65*water)*(.36+.64*vis);
  float scatter=(.6*grain+.4*tile+.32*patches);
  color+=(lit+turn*(1.+water))*scatter*(.073+.115*water+.046*fresnel);
  color+=vec3(1.,.96,.82)*pow(max(0.,dot(reflect(-eye,n),uSun)),65.)*vis*uDay*(1.-.99*uOvercast)*(.12+.7*water);
  color*=.87-.107*(1.-uDay)*smoothstep(.2,1.6,cone);
  color+=(lit+turn)*(white*.336+yellow*.084)*paint;
  float hotspot = exp(-sq((abs(l.x)-.62)/(1.06+.061*l.z)))*smoothstep(-.22,2.,l.z)*(1.-smoothstep(3.,13.,l.z));
  color+=lit*hotspot*.057;
  // Stretched highlights from the individual headlights, broken by the tar's
  // microtexture. The wet film spreads the return along each viewing ray.
  for(int i=0;i<2;i++){
    if(i>=uCars)break;
    vec3 delta=uCarLights[i].xyz-vP;
    float ahead=dot(-delta,uCarDir[i].xyz);
    if(ahead<0.||ahead>55.)continue;
    float path=dot(delta.xz,-eye.xz);
    if(path<0.)continue;
    float lateral=abs(dot(delta.xz,vec2(eye.z,-eye.x)))-uCarDir[i].w;
    float align=smoothstep(.22,.93,ahead/max(length(delta),.001));
    float shine=exp(-sq((lateral+tex.x*.12)/(.098+.012*ahead+.068*wet)));
    float streak=smoothstep(.24,1.45,ahead)*(1.-smoothstep(10.,49.,ahead));
    color+=uCarColor[i]*uCarLights[i].w*shine*streak*align*(.112+1.31*pool)*sat((tile+.6*grain-.19)*3.);
  }
  color*=mix(1.,.83+.135*smoothstep(.4,1.66,cone),1.-uDay);
  // A film of water turns the two rear emitters into separate, ragged
  // ribbons. Measure across each viewing ray, not across the road UVs:
  // on a bend the reflections still point back to the camera.
  for(int i=0;i<2;i++){
    if(i>=uTailCount)break;
    vec3 delta=uTails[i].xyz-vP;
    vec3 dir=uTailDir[i].xyz;
    float back=dot(delta,dir);
    float width=uTailDir[i].w;
    float side=abs(dot(delta.xz,vec2(dir.z,-dir.x)));
    if(back<0.){
      // Dipped lamps pick out the next patch of pavement ahead of the car.
      vec3 aim=uForwardDir[i].xyz;
      vec3 offset=vP-uForwardLights[i].xyz;
      float z=dot(offset,aim);
      if(z>0.&&z<46.&&uForwardLights[i].w>0.){
        float across=abs(dot(offset.xz,vec2(aim.z,-aim.x)))-uForwardDir[i].w;
        float beam=exp(-sq(across/(.73+z*.171))-sq((offset.y-z*aim.y+.52)/(.6+z*.08)));
        float throwLight=smoothstep(0.,2.,z)*(1.-smoothstep(21.,46.,z))/(1.+sq(z/15.));
        color+=vec3(1.,.94,.84)*uForwardLights[i].w*beam*throwLight*(surface+.085);
      }
      continue;
    }
    if(back>46.)continue;
    float spill=exp(-sq((side-width)/.59)-sq(back/1.84));
    float trail=0.;
    float path=-dot(delta.xz,eye.xz);
    if(wet>.001 && path>.08){
      vec3 up=normalize(vN);
      float aim=max(0.,-dot(dir.xz,eye.xz));
      float across=abs(dot(delta.xz,vec2(eye.z,-eye.x)))-width*aim;
      float blur=.091+.0082*path+.056*wet;
      if(abs(across)<3.6*blur){
        // Work in the pavement's coordinates. Bands of rough aggregate
        // stay put as the two reflected images travel over them.
        float ribs=noise(m*vec2(4.,25.))-.5;
        float pebble=noise(m*vec2(21.,73.))-.5;
        float tilt=.093*tex.x+.153*ribs+.122*(grime-.39);
        float stripe=exp(-sq((across+tilt)/blur));
        float slope=dot(delta,up)/max(.35,path)-dot(eye,up);
        float rough=.085+.044*wet;
        float glint=exp(-sq((slope+.062*tex.y+.148*ribs)/rough));
        float broken=sat(.55+1.29*ribs+.92*pebble+1.56*(tile+grain-.60));
        float lengthFade=smoothstep(.21,.88,path)*(1.-smoothstep(7.,37.,path));
        float sheen=(.072+.928*glint)*(.22*wet+1.18*pool);
        trail=stripe*lengthFade*sheen*(.16+broken)*smoothstep(.05,.77,aim);
      }
    }
    color+=vec3(1.,.015,.019)*uTails[i].w*(trail+.16*spill*(.23+wet))*(1.-gravel);
  }
  // Reflect each bank separately on the wet film. Tilt the reflection by
  // the local road normal and break it into streaks on the rough aggregate.
  if(wet>.001 && uResponders>0){
    for(int i=0;i<4;i++){
      if(i>=uResponders)break;
      vec3 delta=uBars[i].xyz-vP;
      float path=-dot(delta.xz,eye.xz);
      if(path<=.15||path>57.)continue;
      float crossRay=dot(delta.xz,vec2(eye.z,-eye.x));
      float width=.145+.012*path+.098*wet;
      if(abs(crossRay)>3.6*width)continue;
      float ribs=noise(m*vec2(9.,48.))-.5;
      float slope=dot(delta,normalize(vN))/max(.32,path)-dot(eye,normalize(vN));
      float glint=exp(-sq((slope+tex.y*.08+ribs*.18)/(.093+.076*wet)));
      float stripe=exp(-sq((crossRay+tex.x*.147+ribs*.24)/width));
      float broken=sat(.62+1.29*ribs+1.54*(tile+grain-.64));
      float trail=(.096+glint)*stripe*(.21+broken)*(.24*wet+1.51*pool);
      color+=uStrobes[i]*uBars[i].w*trail*(1.-smoothstep(15.,57.,path));
    }
  }
  // Parked hazards illuminate the two corners nearest the driver. Keep
  // diffuse spill short and break up the wet reflection on the aggregate.
  for(int i=0;i<2;i++){
    if(i>=uWarningCount)break;
    vec3 delta=uWarnings[i].xyz-vP;
    vec3 dir=uWarningDir[i].xyz;
    float path=-dot(delta.xz,eye.xz);
    if(path<-.45 || path>17.)continue;
    float span=uWarningDir[i].w;
    float side=abs(dot(delta.xz,vec2(dir.z,-dir.x)))-span;
    float spill=exp(-sq(side/.53)-sq(dot(delta,dir)/1.47));
    float across=abs(dot(delta.xz,vec2(eye.z,-eye.x)))-span*abs(dot(dir.xz,eye.xz));
    float trace=exp(-sq((across+tex.x*.085)/(.123+.013*path)))*smoothstep(.1,.84,path)*(1.-smoothstep(2.,17.,path));
    color+=vec3(1.,.324,.021)*uWarnings[i].w*(.26*spill+trace*(.12*wet+.81*pool)*scratch)*(1.-.63*uDay);
  }
  gl_FragColor=vec4(mist(color,l),1.-pool);
}
