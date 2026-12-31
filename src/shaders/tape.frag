varying vec2 vUv;
uniform sampler2D tImage, tDepth;
uniform sampler2D tMascot;
uniform vec3 uMount,uCabin;
uniform float uDashLift, uMapLift;
uniform vec2 uPixel;
uniform vec2 uHalfFov, uInverseClips;
uniform vec3 uRoadUp,uTravel;
uniform vec4 uShutter; // exposure, yaw, pitch and roll velocities (rad/s)
uniform float uTime,uAspect,uSpeed,uDay,uRain,uWet,uWipe,uMotor,uQuality;
uniform float uCameraLook,uOverscan,uScanSkew;
uniform vec2 uBlink;
uniform vec2 uPolice;
uniform vec2 uSweep,uRunoff;
uniform int uCars;
uniform vec4 uLenses[4];
uniform int uResponders;
uniform vec4 uBarLenses[4];
uniform vec3 uStrobes[4];
uniform vec3 uCarColor[2];
float sat(float x){return clamp(x,0.,1.);}
float hash(vec2 a){
  vec3 p=fract(vec3(a.xyx)*vec3(.1031,.103,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
float sq(float x){return x*x;}
vec3 frame(vec2 uv){return texture2D(tImage,uv).rgb;}
vec3 barReflection(float x){
  vec3 r=vec3(1.,.021,.04)*uPolice.x;
  vec3 b=vec3(.046,.24,1.)*uPolice.y;
  return mix(r,b,smoothstep(-.44,.44,x))*(1.-.72*uDay);
}
float invZ(vec2 uv){
  return mix(uInverseClips.x,uInverseClips.y,textureLod(tDepth,uv,0.).r);
}
// Reject samples from a different depth layer across silhouettes. The
// windshield, dash and figures are composited after this exposure.
vec3 shutterTap(vec2 p, float depth, vec3 original){
  float delta=abs(invZ(p)-depth);
  return mix(frame(p),original,smoothstep(.18,.58,delta/max(depth,.004)));
}
vec3 exposeMotion(vec2 uv,vec3 color){
  // Project translation and angular velocity into the lens. Let nearby
  // shoulders streak sooner than the distant road the driver is aiming at.
  float fast=smoothstep(20.,49.,uSpeed);
  float depth=invZ(uv);
  vec2 ray=(uv-.5)*2.*uHalfFov;
  vec2 velocity=((uv-.5)*(-uTravel.z)-.5*uTravel.xy/uHalfFov)*depth;
  vec2 rotation=uShutter.yz+ray*dot(ray,uShutter.yz);
  rotation+=uShutter.w*vec2(-ray.y,ray.x);
  velocity-=.5*rotation/uHalfFov;
  vec2 screen=vec2(uAspect,1.);
  float peripheral=smoothstep(.075,.55,length((uv-.5)*screen));
  float exposure=sqrt(uShutter.x)*sqrt(fast);
  // Half-length in seconds, independent of refresh rate. The normal 45%
  // setting is a ~1/60 s shutter at speed. Cap it for very close surfaces.
  vec2 span=velocity*(.0125*exposure);
  float distance=length(span*screen);
  if(distance<.35*uPixel.y)return color;
  float strength=smoothstep(.35,1.65,distance/uPixel.y)*mix(.16,1.,peripheral)
                 *min(1.,1.38*exposure);
  float limit=(uQuality<.5?.017:uQuality<1.5?.027:.034)*(.28+.72*exposure);
  span*=min(1.,limit/distance);
  // Symmetric stratified taps have a soft shutter profile without leaving
  // double images on the guardrail. Keep the sample budget small on mobile.
  float j=(hash(floor(gl_FragCoord.xy))-.5)*.19;
  vec2 p=uv+span*j;
  vec3 trail;
  if(uQuality<.5){
    trail=.29*(shutterTap(p-.22*span,depth,color)+shutterTap(p+.22*span,depth,color))
         +.21*(shutterTap(p-.69*span,depth,color)+shutterTap(p+.69*span,depth,color));
  }else{
    trail=.20*(shutterTap(p-.16*span,depth,color)+shutterTap(p+.16*span,depth,color))
         +.17*(shutterTap(p-.46*span,depth,color)+shutterTap(p+.46*span,depth,color))
         +.13*(shutterTap(p-.81*span,depth,color)+shutterTap(p+.81*span,depth,color));
    if(uQuality>1.5){
      trail=.68*trail+.09*(shutterTap(p-.31*span,depth,color)+shutterTap(p+.31*span,depth,color))
                      +.07*(shutterTap(p-.64*span,depth,color)+shutterTap(p+.64*span,depth,color));
    }
  }
  return mix(color,trail,strength);
}
// Scatter on laminated glass follows the projected lamp, including on banked
// bends. The scene's depth cuts the flare off behind slopes, posts and trees.
vec3 passingGlare(vec2 q,float bead,float filmLevel,bool bar){
  vec3 g=vec3(0.);
  for(int i=0;i<4;i++){
    if(i>=(bar?uResponders:uCars*2))break;
    vec4 lamp=bar?uBarLenses[i]:uLenses[i];
    if(lamp.w<=.001)continue;
    float edge=max(abs(lamp.x-.5),abs(lamp.y-.5));
    if(edge>=.501)continue;
    vec2 d=(q-lamp.xy)*vec2(uAspect,1.);
    float radius=length(d);
    if(radius>.53)continue;
    float ceiling=lamp.z*1.035+.00024;
    float visible=.5*step(invZ(lamp.xy),ceiling)
       +.25*step(invZ(lamp.xy+uPixel),ceiling)
       +.25*step(invZ(lamp.xy-uPixel),ceiling);
    float power=visible*lamp.w*(1.-smoothstep(.454,.501,edge));
    float wet=uRain*(.52+.48*filmLevel);
    float width=.0055+.091*lamp.z;
    float core=.65*exp(-sq(radius/width));
    float veil=(.155+.166*wet)*exp(-radius/(.054+.05*wet));
    float glint=.116*exp(-abs(d.y+d.x*.038)/.0027-abs(d.x)/(.065+.061*wet));
    float trace=exp(-abs(d.x-.21*d.y)/(.0027+.005*wet)-abs(d.y)/.083);
    float drops=bead*1.37*exp(-radius*6.7);
    float spread=core+veil+glint+trace*(.032+.14*wet)+drops;
    vec3 hue=bar?uStrobes[i]*1.38:uCarColor[i/2];
    g+=hue*power*spread*(1.-smoothstep(.31,.53,radius));
  }
  return g;
}
// Follow the reflected camera ray in screen space. Reciprocal depth varies
// linearly along the projected ray, even on the banked sections of road.
vec3 puddle(vec2 uv,vec3 asphalt,float water){
  vec3 ray=vec3((uv*2.-1.)*uHalfFov,-1.);
  vec3 bounce=reflect(ray,uRoadUp);
  vec2 end=.5-.5*bounce.xy/(bounce.z*uHalfFov);
  vec2 span=end-uv;
  float z=invZ(uv);
  float hit=1.;
  float last=0.;
  for(int i=1;i<=7;i++){
    float t=float(i)*.135;
    if(invZ(uv+span*t)>z*(1.-t)){
      hit=t;
      break;
    }
    last=t;
  }
  if(hit<1.){
    for(int i=0;i<3;i++){
      float mid=(hit+last)*.5;
      if(invZ(uv+span*mid)>z*(1.-mid))hit=mid;
      else last=mid;
    }
  }
  vec2 lookup=uv+span*hit;
  // Broken reflections on the uneven tar, with smoother patches in deeper water.
  float rough=.005+.013*(1.-water);
  float fleck=hash(floor(uv/uPixel))-.5;
  lookup.y+=(water-.46)*.016+fleck*rough;
  vec2 smear=vec2(rough*.16,rough*.74);
  vec3 image=frame(lookup)*.48+.26*(frame(lookup+smear)+frame(lookup-smear));
  float grazing=1.-sat(-dot(normalize(ray),uRoadUp));
  float fade=smoothstep(.015,.068,z)*(1.-smoothstep(.48,.54,abs(lookup.x-.5)));
  float coverage=water*(.22+.49*grazing*grazing)*fade;
  return mix(asphalt,image,coverage);
}
// A wave reflects a nearby sea stack only where the bounced ray finds
// land in the existing depth buffer. Keep open water and foam intact.
vec3 shoreReflection(vec2 uv,vec3 water,float end){
  float span=end-uv.y;
  if(span<.012)return water;
  float z=invZ(uv);
  if(z<.0026)return water;
  vec2 delta=vec2((uv.x-.5)*.12,1.)*span;
  for(int i=1;i<=7;i++){
    float t=float(i)*.126;
    vec2 q=uv+t*delta;
    float depth=invZ(q);
    if(depth>z*(1.-t) && depth<.993*z){
      vec4 land=texture2D(tImage,q);
      if(land.a>.89){
        float strength=smoothstep(.0025,.007,z)*(1.-smoothstep(.075,.42,span));
        return mix(water,land.rgb*vec3(.64,.84,.93),.395*strength);
      }
    }
  }
  return water;
}
// Camera-facing surface of the bonnet. The distorted scene acts as the
// reflection probe, so the highlight and tree line move with the road.
vec3 bonnet(vec2 uv,vec3 c,inout float focus){
  vec2 p=uv-vec2(.5,0.);
  float x=p.x*uAspect;
  float shake=sin(uTime*41.)*uMotor*.00019;
  float y=p.y-shake-uDashLift;
  float ridge=abs(x);
  float lift=.014*exp(-sq((ridge-.472)*10.))+.012*exp(-sq((ridge-.275)*14.));
  float edge=.197-.045*x*x+lift+.012*uCameraLook;
  float depth=(edge-y)/.11;
  float fade=smoothstep(-.019,.012,depth);
  if(y<edge+.004){
    float r=.026*exp(-sq((ridge-.255-depth*.134)*38.))-.042*exp(-sq((ridge-.37-depth*.12)*26.));
    vec2 reflected=vec2(.5+x*(.66+.26*depth)+sign(x)*r,.48+depth*.363+lift*3.2+r-.304*ridge);
    reflected+=vec2(.0008,.0006)*sin(x*110.+depth*9.);
    vec3 image=frame(reflected);
    focus=mix(focus,.55,fade);
    float glint=1.-smoothstep(0.,.01,abs(ridge-.29-.144*depth));
    vec3 paint=mix(vec3(.149,.018,.021),vec3(.54,.059,.043),uDay);
    paint*=.66+.28*sat(1.-depth)+lift*22.+glint*.37;
    // A trace of the lamp in the clear coat, brighter around the outboard ridge.
    float bulb=mix(uBlink.x,uBlink.y,step(0.,x));
    float returnLight=bulb*(1.-.85*uDay)*smoothstep(.32,.65,ridge);
    paint+=vec3(.196,.063,.006)*returnLight*(.42+1.2*exp(-sq(depth*9.)));
    // A burgundy tint remains under the dark windscreen. The sky and
    // roadside silhouettes reflected in the clear coat carry most of it.
    paint*=mix(vec3(1.),vec3(.235,.62,.71),uCameraLook*uDay);
    vec3 coat=paint+(image*(.45+.19*uCameraLook))*(.9-.42*sat(depth)+glint*.33);
    vec3 siren=barReflection(x);
    float sheen=exp(-sq((ridge-.39-.08*depth)*6.));
    coat+=siren*(.12+.24*sheen+.29*glint+.22*exp(-sq(depth*8.)));
    coat+=pow(max(0.,1.-abs(depth)*24.),2.)*vec3(.13,.127,.151);
    float cut=abs(ridge-.375-.185*depth);
    coat*=.54+.46*smoothstep(.001,.005,cut);
    // Recessed jets near the rear of the bonnet and their small painted lip.
    vec2 jet=vec2((ridge-.258)/.019,(y-.162-ridge*.006)/.0075);
    float nozzle=1.-smoothstep(.82,1.17,length(jet));
    coat=mix(coat,vec3(.024,.025,.029)+vec3(.12,.14,.17)*exp(-sq((jet.y-.52)*4.)),nozzle);
    float line=abs(y-.099+.038*x*x);
    coat*=.71+.29*smoothstep(0.,.0028,line);
    c=mix(c,coat,fade);
  }
  return c;
}

// The windscreen ends at a rubber reveal. A brushed trim strip, recessed
// demister and stitched vinyl shelf lie on the cabin side of that seal.
vec3 dashboard(vec2 scr,vec3 c,inout float focus){
  float x=scr.x, side=abs(x);
  float y=scr.y-sin(uTime*41.)*uMotor*.00019-uDashLift;
  float rim=.15-.024*x*x-y;
  vec2 mount=vec2(x,y)-uMount.xy;
  if(rim>-.004){
    float grain=hash(floor(vec2(x,y*2.5)*570.))-.5;
    float lip=exp(-sq((rim-.012)/.0027));
    float pad=smoothstep(.017,.029,rim)*(1.-.46*smoothstep(.061,.109,rim));
    vec3 light=mix(vec3(.18,.212,.282),vec3(.887,.961,1.),uDay);
    light+=barReflection(x)*.98+.66*uCabin;
    vec3 dash=vec3(.039,.04,.046)+vec3(.112,.12,.131)*pad;
    dash+=vec3(.424,.435,.394)*lip+vec3(.056,.066,.077)*exp(-sq((rim-.032)*133.));
    dash+=grain*.032*pad;
    float bevel=side-min(.246+.43*rim,uAspect*(.14+.26*rim));
    float recess=max(bevel,abs(rim-.047)-.018);
    float inside=1.-smoothstep(-.004,.0,recess);
    float slot=.77+.18*cos(rim*884.);
    float fins=1.-smoothstep(.0002,.002,abs(fract(x*16.)-.5)/16.);
    dash*=1.-inside*(slot-.36*fins);
    dash+=.041*exp(-sq((recess-.002)*410.));
    // A shallow radius around the instrument binnacle catches the side light.
    float arc=rim-.085-.034*exp(-sq((side-.346)*12.));
    dash*=1.-.37*smoothstep(-.004,.014,arc)-.38*exp(-sq((arc+.002)*411.));
    float stitch=smoothstep(.05,.19,fract(x*84.))*(1.-smoothstep(.67,.84,fract(x*84.)));
    dash+=vec3(.078,.066,.051)*stitch*exp(-sq((arc+.007)*643.));
    if(uMount.z>0.){
      vec2 foot=mount/uMount.z;
      float shadow=length((foot+vec2(.013,.008))*vec2(4.3,14.));
      dash*=1.-.81*exp(-shadow*shadow);
    }
    float covered=smoothstep(-.002,.002,rim);
    c=mix(c,dash*light,covered);
    focus=mix(focus,.88,covered);
  }
  if(uMount.z>0.){
    vec2 p=mount/uMount.z+vec2(.5,.129);
    if(all(lessThan(abs(p-.5),vec2(.5)))){
      // The focal plane is on the road. Average the tiny parts over the
      // sensor footprint so the chrome coil never flickers as it turns.
      float footprint=uPixel.y*float(textureSize(tMascot,0).y)/uMount.z;
      float level=max(0.,log2(footprint)+.27+.36*uCameraLook);
      vec4 toy=textureLod(tMascot,p,level);
      c=toy.rgb+c*(1.-toy.a);
      focus=mix(focus,1.,toy.a);
    }
  }
  return c;
}

float blade(vec2 p, float origin){
  vec2 t=p-vec2(origin,-.085);
  float angle=uWipe*1.58+.11;
  float d=dot(t,vec2(cos(angle),sin(angle)));
  float h=dot(t,vec2(-sin(angle),cos(angle)));
  float a=mix(.012,.004,smoothstep(.0,.42,d));
  float arm=abs(h-.018*smoothstep(.24,.5,d));
  float bar=(1.-smoothstep(a,a+.003,arm))*step(.03,d)*step(d,.57);
  float strip=abs(h-.020+.173*sq(d-.54));
  float stripMask=(1.-smoothstep(.005,.009,strip))*step(.242,d)*step(d,.851);
  float joint=1.-smoothstep(.012,.017,length(vec2(h-.016,d-.507)));
  return max(joint,max(bar,stripMask));
}
float film(vec2 p,float origin){
  vec2 t=p-vec2(origin,-.085);
  float radius=length(t);
  float bend=.020-.173*sq(radius-.54);
  float angle=atan(t.y,t.x)-bend/max(radius,.2);
  float span=(angle-.11)/1.58;
  if(radius>.855||radius<.233||span<0.||span>1.||uSweep.y>2.)return 1.;
  // Invert the crank motion to find when either pass last crossed this
  // droplet. A parked blade leaves a drying arc which slowly collects rain.
  float outbound=acos(clamp(1.-2.*span,-1.,1.))*.159154943;
  if(uSweep.x<outbound)return 1.;
  float age=min(fract(uSweep.x-outbound),fract(uSweep.x+outbound));
  age=age/(.85+.45*uRain)+uSweep.y;
  float replenish=smoothstep(.026,1.13-.69*uRain,age);
  float edge=smoothstep(.835,.85,radius)+1.-smoothstep(.235,.249,radius);
  return sat(.027+replenish+edge);
}
// Intersection of the camera ray with the raked glass. The top of the
// windscreen is nearer the lens. Its sides curve back towards the A pillars.
// Wiper arms, the cleaned area and refraction share these coordinates.
vec2 windshield(vec2 screen){
  vec2 ray=screen-vec2(0.,.32);
  float depth=1./(1.+.326*ray.y+.14*ray.x*ray.x);
  return vec2(ray.x,ray.y*1.065)*depth+vec2(0.,.32);
}
vec3 drops(vec2 glass,float scale,float mobile,float coverage){
  // Inverse flow map. Water sheets diagonally across the centre, fanning
  // outward up the glass at speed. Each rivulet has its own rate and path.
  float y=glass.y-.5;
  vec2 p=vec2((glass.x+(.24+.06*mobile)*y)/(1.+.31*y),glass.y);
  vec2 cells=p*scale;
  float column=hash(vec2(floor(cells.x),135.42));
  float rate=.32+column*column*1.32;
  cells.y+=uRunoff.x*scale*rate*mobile;
  vec2 id=floor(cells);
  float r=hash(id);
  float jitter=hash(id+87.2);
  vec2 h=fract(cells)-vec2(.19+.60*r,.29+.42*jitter);
  h.x+=mobile*(.038*sin(p.y*35.+column*48.)+.016*sin(p.y*113.));
  float phase=fract((.066+.132*jitter)*uTime+hash(id-15.));
  float life=smoothstep(.0,.069,phase)*(1.-smoothstep(.78,1.,phase));
  float visible=smoothstep(0.,.16,coverage-hash(id-34.85)*.8)*step(.49,r);
  float size=(.059+.081*hash(id+2.3))*(.63+.37*life);
  float velocity=smoothstep(.004,.065,abs(uRunoff.y))*mobile;
  float along=h.y*sign(uRunoff.y);
  float tail=velocity*smoothstep(.0,.22,along)*(1.-smoothstep(.19,.28,along));
  float trail=tail*(1.-smoothstep(.008,.029,abs(h.x)));
  h.y*=.88-.24*velocity;
  float m=length(h);
  float keep=1.-smoothstep(.67*size,size,m);
  float shine=exp(-sq(length(h-vec2(-.35,.41)*size)/(.51*size)));
  float edge=exp(-sq((m-.73*size)/(.23*size)));
  vec2 normal=h*keep+vec2(h.x*trail,0.);
  float spec=keep*(.056+shine*.69+edge*.17)+.126*trail;
  return vec3(normal,spec)*visible*life;
}
void main(){
  vec2 uv=vUv;
  vec2 d=uv-.5;
  float look=uCameraLook;
  vec2 axis=vec2(uAspect,1.);
  float radius2=4.*dot(d*axis,d*axis)/dot(axis,axis);
  // Radial barrel lens with overscan. The wipers, refraction and dashboard
  // follow the same rays. Only scenery moves during the sensor readout.
  vec2 camera=d*mix(uOverscan,1.,radius2*(.84+.16*radius2));
  vec2 lens=.5+camera/uOverscan;
  vec2 scr=vec2((lens.x-.5)*uAspect,lens.y);
  vec2 q=.5+camera;
  q.x+=look*uScanSkew*d.y/uAspect;
  if(uMapLift>=.14){
    // Same scene exposure, without the cabin once the camera has cleared it.
    gl_FragColor=vec4(texture2D(tImage,q).rgb,0.);
    return;
  }
  float inside=1.-smoothstep(.01,.13,uMapLift);
  vec2 glass=windshield(scr+vec2(0.,.72*(1.-inside)));
  float bead=0.;
  float filmLevel=0.;
  if(uRain>.001){
    float wet=min(film(glass,-.78),film(glass,-.023));
    filmLevel=wet;
    vec3 dr=(drops(glass,22.,1.,wet)+drops(glass,57.,.13,wet)*.75)*uRain*inside;
    q+=dr.xy*.157;
    bead=dr.z;
  }
  vec4 color=texture2D(tImage,q);
  vec3 c=color.rgb;
  if(uQuality>.5&&color.a<-.97){
    c+=inside*(shoreReflection(q,c,-color.a-1.)-c);
  }else if(uQuality>.5 && uWet>.162 && color.a>.001 && color.a<.994 && q.y>.124){
    c+=inside*(puddle(q,c,1.-color.a)-c);
  }
  if(uSpeed>20.&&uShutter.x>0.)c=exposeMotion(q,c);
  float focus=0.;
  c=bonnet(lens,c,focus);
  vec3 exterior=c;
  // Faint reflections in the laminated windscreen.
  float reflection=smoothstep(.62,.90,abs(scr.x))*(1.-smoothstep(.14,.43,scr.y));
  c+=vec3(.035,.045,.052)*reflection*(.26+uDay*.68);
  float shaft=pow(max(0.,1.-abs(scr.y-.32+.08*scr.x)),12.);
  c+=vec3(.026,.032,.037)*shaft*(1.-uDay)*smoothstep(.045,.45,c.g);
  if(uCars>0)c+=passingGlare(q,bead,filmLevel,false);
  if(uResponders>0)c+=passingGlare(q,bead,filmLevel,true);
  if(uPolice.x+uPolice.y>.001){
    float corners=smoothstep(.15,.54,abs(d.x));
    float reflectionStrength=.074*exp(-sq((uv.y-.21)*5.))+.097*exp(-sq((uv.y-1.)*3.4));
    c+=barReflection(scr.x)*corners*(reflectionStrength*(1.+uRain*.7)+.82*bead);
  }
  if(uWipe>.0001){
    float w=max(blade(glass,-.78),blade(glass,-.023))*inside;
    c=mix(c,vec3(.017,.019,.022),w*.96);
    focus=mix(focus,.82,w);
  }
  c+=bead*(.34+.08*uDay+.53*c);
  // Sparse flecks of road dust catch light on the inside of the glass.
  vec2 dust=scr*205.;
  float grit=hash(floor(dust));
  float particle=(1.-smoothstep(.07,.39,length(fract(dust)-.5)))*step(.991,grit);
  c+=particle*(.019+.14*max(c-.5,vec3(0.))+smoothstep(.03,.17,uDay)*.06);
  c=dashboard(scr,exterior+(c-exterior)*inside,focus);
  gl_FragColor=vec4(c,focus);
}
