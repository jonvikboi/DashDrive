uniform float uDay,uDusk,uSunrise,uOvercast,uTime,uRain,uFog,uFlash,uCanyon,uCoast;
uniform float uHorizon,uAltitude;
// The dashcam's short horizontal visibility range applies inside the
// ground mist. A steep view from above crosses much less of that layer.
float airPath(){return 1.-smoothstep(2.,64.,uAltitude);}
float openness(){return smoothstep(.015,.94,uCanyon+uCoast);}
vec3 airColor(){
  vec3 air=mix(vec3(.038,.052,.087),vec3(.691,.775,.85),uDay);
  air+=uDay*(1.-uOvercast)*(vec3(.134,.049,-.037)*uCanyon+vec3(-.048,.016,.064)*uCoast);
  air=mix(air,vec3(.664,.716,.765),uOvercast);
  air=mix(air,vec3(.93,.568,.386),uDusk*.76+uSunrise*.68);
  air=mix(air,mix(vec3(.083,.103,.145),vec3(.656,.715,.753),uDay),min(1.,.5*uRain+uFog));
  return air+uFlash*.59;
}
// The last geometry on a straight is always deeper into the haze than
// these distances. Rain and moving fog banks only ever shorten the view.
float density(float d){
  d*=airPath();
  float t=d/uHorizon;
  float water=d*(.004*uRain+.048*uFog);
  float base=1.-exp(-t*(.68+.62*uOvercast+.22*uCoast)-t*t*1.31-water);
  return mix(base,1.,smoothstep(.58,.97,t));
}
#ifndef RAIN_VERTEX
float coverage(){
  return fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
}
void distanceFade(float d,float from,float to){
  d*=airPath();
  if(d>=to||(d>from&&coverage()<smoothstep(from,to,d)))discard;
}
#endif
