uniform sampler2D tColor, tWood;
uniform vec3 uTint;
varying float vFade,vCanyon;
uniform float uIsland;
void main(){
  float canyon=mix(uCanyon,vCanyon,uIsland);
  vec4 tex;
  bool leaf=true;
  #ifdef CANOPY
    leaf=vC.g>.5;
    if(leaf) tex=texture2D(tColor,vUv);
    else tex=texture2D(tWood,vUv);
  #elif defined(BACKDROP)
    float top=smoothstep(4.,31.,uAltitude);
    vec4 side=texture2D(tColor,vec2(vUv.x,vUv.y*2./3.));
    vec4 crown=texture2D(tColor,vec2(vUv.x,(vUv.y+2.)/3.));
    tex=mix(side,crown,top);
  #else
    tex=texture2D(tColor,vUv);
  #endif
  #ifdef STONE
    leaf=false;
  #endif
  if(tex.a<.315)discard;
  if(vFade>=0.){
    float threshold=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
    #ifdef BACKDROP
      if(threshold>=vFade)discard;
    #else
      if(threshold<vFade)discard;
    #endif
  }
  #ifdef BACKDROP
    float treeline=distance(vP,cameraPosition);
    distanceFade(treeline,164.,205.);
  #endif
  if(uDepth>.5){gl_FragColor=vec4(1.);return;}
  vec3 l=lampSpace(vP);
  vec3 n=normalize(vN);
  vec3 surface=tex.rgb;
  if(leaf){
    surface*=uTint;
    #ifdef CANOPY
      surface*=1./max(tex.a,.5);
    #endif
  }
  #ifdef CANOPY
    else {
      surface*=uTint.b>1.1?vec3(.89,.89,.9):vec3(.94,.97,1.);
    }
  #endif
  #ifdef STONE
    #ifdef BLUFF
      surface*=mix(vec3(.871,.962,.922),vec3(1.26,.766,.466),canyon);
      surface*=.96+.19*worldNoise(vP.xz,16.);
    #else
      surface*=mix(vec3(1.),vec3(1.43,.734,.422),canyon);
    #endif
    surface*=1.-uCoast*(.04+.52*(1.-smoothstep(.27,1.58,vP.y)));
  #else
    #ifndef CANOPY
      float brightness=dot(surface,vec3(.19,.66,.15));
      #ifdef BRUSH
        surface*=mix(vec3(.68,.96,.51),vec3(.92,.99,.72),vShade);
      #endif
      #ifdef BLADE
        vec3 dry=vec3(1.98,1.47,.575);
        brightness=clamp(brightness*2.4+.37,.37,.6);
      #else
        vec3 dry=mix(vec3(.79,.842,.494),vec3(1.47,1.09,.61),smoothstep(.71,1.28,vShade));
        brightness=brightness*1.45+.078;
      #endif
      surface=mix(surface,brightness*dry,canyon);
    #endif
  #endif
  float ao=vC.r*vShade;
  #ifdef BACKDROP
    float lamp=beam(l);
    // Preserve the coverage-weighted colour of small mipmapped leaves.
    surface*=mix(1.,1./max(.54,tex.a),top);
    vec3 color=surface*ao*(ambient()*.85+uDay*sunlight()*(.29+.48*top)+lamp*.65);
  #else
    vec3 color=illuminate(surface*ao,n,l,.76+.24*vC.b,leaf?.68:.29);
  #endif
  #ifdef CANOPY
    if(!leaf)color+=surface*lights(beam(l),lampVisibility(shadow(vP)))*(1.-uDay)*.87;
    else color=mix(color,vec3(dot(color,vec3(.245,.67,.085))),.31*(1.-uDay));
  #endif
  color=mist(color,l);
  #ifdef BACKDROP
    // Let the far canopy disappear into haze before thinning its coverage.
    color=mix(color,airColor(),.91*smoothstep(109.,198.,treeline*airPath()));
  #endif
  gl_FragColor=vec4(color,1.);
}
