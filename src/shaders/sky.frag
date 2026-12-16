varying vec3 vRay;
uniform sampler2D tNight, tSky, tDusk;
uniform vec3 uSun;
uniform float uStrike;
uniform float uAngle;
float rough(float x){
  float k=floor(x),u=fract(x);
  return mix(fract(sin(k+uStrike*113.)*9371.3),fract(sin(k+1.+uStrike*113.)*9371.3),u)-.5;
}
void main(){
  vec3 ray=normalize(vRay);
  vec2 uv=vec2(.5+atan(ray.x,-ray.z)*.159155,.5+asin(clamp(ray.y,-1.,1.))*.31831);
  uv.y=max(.504,uv.y);
  vec3 noon=texture2D(tSky,uv+vec2(-.34+uTime*.00021,0.)).rgb;
  vec3 stars=texture2D(tNight,uv+vec2(.2+.039*(cos(uAngle)-1.57),0.)).rgb;
  vec3 dusk=texture2D(tDusk,uv+vec2(cos(uAngle)*.133,0.)).rgb;
  float cloudy=clamp((noon.r-.21)*1.34,0.,1.);
  vec3 night=mix(vec3(.047,.07,.138),vec3(.012,.019,.046),smoothstep(-.07,.65,ray.y));
  night+=stars*stars*vec3(.12,.141,.213)+cloudy*vec3(.02,.023,.03);
  vec3 moon=normalize(vec3(-.123+.19*cos(uAngle),.397,-1.));
  float nearMoon=length(ray-moon);
  night+=(exp(-nearMoon*6.)*.195+exp(-nearMoon*32.)*.45+1.3*(1.-smoothstep(.015,.017,nearMoon)))*vec3(.73,.84,1.)*(1.-.48*cloudy);
  // A second, slower cloud deck closes the gaps between the sunlit clouds.
  // Keep the darkest areas overhead and soften the layer towards the horizon.
  vec3 sky=mix(night,noon,uDay);
  if(uOvercast>.001){
    vec3 low=texture2D(tSky,vec2(1.76*uv.x+.42-uTime*.00037,.507+(uv.y-.504)*.93)).rgb;
    vec3 high=texture2D(tDusk,vec2(-uv.x-.001*uTime,.52+.74*(uv.y-.504))).rgb;
    float layer=dot(noon+low*.78+high*.39,vec3(.29,.59,.12))*.461;
    float shade=smoothstep(.02,.64,ray.y);
    vec3 deck=mix(vec3(.798,.834,.859),vec3(.332,.378,.443)+layer*.303,shade);
    deck+=(layer-.52)*(.16+.28*shade);
    sky=mix(sky,deck,uOvercast);
  }
  sky=mix(sky,dusk*vec3(1.13,.87,.82),uDusk);
  float sun=clamp(dot(ray,uSun),0.,1.);
  if(uSunrise>.001){
    vec3 cirrus=texture2D(tDusk,vec2(-uv.x+.26-uTime*.00023,uv.y)).rgb;
    float horizon=exp(-max(ray.y,0.)*4.6);
    vec3 dawn=mix(vec3(.24,.36,.59),vec3(1.02,.574,.353),horizon);
    dawn+=cirrus*vec3(.25,.16,.19)+vec3(.15,.105,.1)*cloudy;
    float rise=smoothstep(-.096,.065,sin(uAngle));
    dawn+=vec3(1.,.56,.23)*(pow(sun,15.)*.4+rise*(pow(sun,600.)*.92+
      3.7*(1.-smoothstep(.013,.016,length(ray-uSun)))));
    sky=mix(sky,dawn,uSunrise*(.62+.31*rise));
  }
  sky+=vec3(1.,.82,.58)*(pow(max(sun,0.),13.)*.26+pow(max(sun,0.),950.)*1.95)*uDay*(1.-uOvercast);
  vec3 overcast=mix(vec3(.09,.116,.17),vec3(.68,.74,.79),uDay);
  sky=mix(sky,overcast,clamp(.94*uFog+.85*uRain,0.,1.))+uFlash*.72;
  if(uFlash>.002&&ray.y>.0){
    float root=rough(uStrike*44.)*.78;
    float off=rough(ray.y*18.)*.049+rough(ray.y*82.)*.024+rough(ray.y*210.)*.006;
    float dx=abs(ray.x-root+.18*ray.y-off);
    float tail=abs(ray.x-root+.18*ray.y-off*.8+.43*(ray.y-.27));
    float mainBranch=exp(-dx*710.)+exp(-dx*65.)*.25;
    float branch=exp(-tail*792.)*smoothstep(.12,.25,ray.y)*(1.-step(.27,ray.y));
    sky+=vec3(.62,.71,1.)*(mainBranch+.5*branch)*uFlash*2.32;
  }
  float fogTop=.158+.13*uOvercast+.17*uRain+.56*uFog;
  sky=mix(airColor(),sky,smoothstep(.017,fogTop,ray.y));
  gl_FragColor=vec4(sky,1.);
}
