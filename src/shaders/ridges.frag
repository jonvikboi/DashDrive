uniform sampler2D tRock, tGravel,tGranite,tSandstone,tSediment;
void main(){
  vec3 l=lampSpace(vP);
  vec3 face=normalize(cross(dFdx(vP),dFdy(vP)));
  vec3 normal=normalize(vN);
  if(dot(normal,cameraPosition-vP)<0.)normal=-normal;
  vec3 n=normalize(mix(normal,face,.47));
  vec2 uv=vec2(vP.x+vP.z,vP.y);
  vec3 weight=pow(abs(n),vec3(4.));
  weight/=max(.001,weight.x+weight.y+weight.z);
  vec3 rock=texture2D(tRock,vP.xz/32.).rgb*weight.y+
            texture2D(tRock,vP.zy/32.).rgb*weight.x+
            texture2D(tRock,vP.xy/32.).rgb*weight.z;
  float grit=texture2D(tGravel,uv/16.).r;
  float high=texture2D(tRock,uv/128.).r;
  float wear=sat(.57+(rock.r-.22)*2.75+.51*(grit-.41)+.64*(high-.23));
  vec3 surface;
  float occlusion=vC.y;
  if(vC.x>.5){
    // Eroded Navajo-style sandstone. The harder cap, exposed sedimentary
    // beds and the broken talus below have different hues and slope response.
    vec3 p=vP;
    // Normal and colour scales wrap after every 256 m origin update.
    p.y+=.021*p.x+.85*worldNoise(p.xz,4.)+.92*rock.r;
    float wall=1.-smoothstep(.22,.79,n.y);
    vec2 a=p.xy/vec2(64.,69.),b=p.zy/vec2(64.,69.);
    vec3 stratum=texture2D(tSandstone,a).rgb*weight.z+texture2D(tSandstone,b).rgb*weight.x
                +texture2D(tSandstone,p.xz/64.).rgb*weight.y;
    vec2 groove=texture2D(tSediment,a).xy*weight.z+texture2D(tSediment,b).xy*weight.x
               +weight.y*texture2D(tSediment,p.xz/64.).xy-.5;
    n=normalize(n+1.88*vec3(groove.x*(weight.z+weight.y),groove.y,groove.x*weight.x));
    vec3 talus=texture2D(tGranite,uv/vec2(16.,21.)).rgb;
    float chips=texture2D(tSandstone,(p.xy+vec2(p.z,0.))/vec2(16.,26.)).g;
    float rust=sat(.58+(high-.26)*2.65);
    float beds=noise(vec2(p.y*.286,vUv.y*109.))*.12+noise(vec2(p.y*.093,142.))*.88;
    float run=worldNoise(vec2(p.y*.272,uv.x),64.)*.54+worldNoise(vec2(p.y*.368,uv.x),16.)*.46;
    float grooveShade=.63+groove.y*.91+.39*wear+.37*(chips-.29);
    vec3 brick=stratum*mix(vec3(1.57,.87,.684),vec3(1.72,1.21,.79),beds);
    vec3 scree=mix(stratum,talus, .52)*vec3(1.47,.993,.614);
    surface=mix(scree,brick,sat(wall*.62+.41*smoothstep(.5,.76,vUv.x)));
    surface*=vec3(1.064,.85+.14*rust,.74+.19*vUv.y)*grooveShade;
    occlusion*=.61+.39*run;
  }else{
    vec3 vein=texture2D(tGranite,vP.zy/16.).rgb*weight.x+
              texture2D(tGranite,vP.xy/16.).rgb*weight.z+
              texture2D(tGranite,vP.xz/16.).rgb*weight.y;
    float canopy=smoothstep(.27,.73,n.y+.21*worldNoise(vP.xz,16.)+.24*(high-.3));
    canopy*=smoothstep(7.,22.,vP.y+7.*rock.g);
    vec3 scrub=mix(vec3(.084,.129,.118),vec3(.34,.373,.188),wear);
    vec3 crag=vein*vec3(.916,1.02,1.065)*(.63+.42*wear);
    surface=mix(crag,scrub,canopy);
    surface*=mix(.45,1.,smoothstep(.2,2.16,vP.y));
  }
  vec3 ambientLight=ambient()*occlusion;
  vec3 sun=sunlight()*uDay;
  vec3 color=surface*(ambientLight+sun*(.124+.96*max(0.,dot(uSun,n))));
  if(vC.x>.5)color+=surface*vec3(.092,.042,.021)*uDay*occlusion;
  if(length(l)<132.)color+=surface*lights(beam(l),1.)*.69;
  gl_FragColor=vec4(mist(color,l),1.);
}
