uniform sampler2D tLitter, tRock, tGravel,tGranite,tSand,tCracks;
uniform float uDecor;
varying vec4 vYard;

float poolOfLight(vec2 p,float size) {
  return 1.-smoothstep(0.,size*size,dot(p,p));
}
void main(){
  if(uDepth>.5){gl_FragColor=vec4(1.);return;}
  vec2 m=vec2(vUv.x,vUv.y);
  vec3 l=lampSpace(vP);
  vec3 litter=texture2D(tLitter,m/4.26).rgb*vec3(.73,.89,.64);
  vec3 gravel=texture2D(tGravel,m/3.6).rgb*vec3(.75,.77,.79);
  vec3 n=normalize(vN);
  // Blend the rock texture onto steep verges in world space. The periodic
  // coordinates stay continuous as the route streams past the camera.
  vec3 plane=pow(abs(n),vec3(4.));
  plane/=max(.001,plane.x+plane.y+plane.z);
  vec3 stone=texture2D(tRock,vP.xz/8.).rgb*plane.y
            +texture2D(tRock,vP.zy/8.).rgb*plane.x
            +texture2D(tRock,vP.xy/8.).rgb*plane.z;
  float shade=noise(m/6.);
  vec3 grass=mix(litter*vec3(.66,1.08,.55),stone*1.34,smoothstep(.18,.55,1.-n.y+.21*shade+.31*(litter.g-.28)));
  vec3 surface=mix(gravel,grass,smoothstep(4.21,5.26,abs(m.x)+.26*shade));
  surface*=mix(1.,.47+shade*.38,smoothstep(4.8,10.,abs(m.x)));
  float verge=smoothstep(4.16,5.59,abs(m.x)+.32*shade);
  if(vC.x>.001){
    // Dry washes, ochre grit and darker seams of weathered sandstone.
    vec3 desert=texture2D(tSand,vP.xz/8.).rgb;
    float dirt=dot(stone,vec3(.33,.52,.15));
    float rock=smoothstep(.11,.52,1.-n.y+.26*shade);
    float patches=worldNoise(vP.xz,16.)*.52+worldNoise(vP.xz,64.)*.27+worldNoise(vP.xz,4.)*.21;
    vec3 soil=mix(vec3(.691,.372,.182),vec3(.886,.648,.366),patches);
    soil*=.14+dirt*.69+gravel.r*.29+1.87*desert*vec3(.65,.72,.88);
    soil=mix(soil,vec3(.84,.39,.187)*(.34+dirt*1.31),rock);
    float scrub=smoothstep(.54,.82,worldNoise(vP.xz,208.)*.68+worldNoise(vP.xz,95.)*.32);
    soil*=1.-.36*scrub;
    surface=mix(surface,mix(gravel*vec3(1.25,.89,.72),soil*vec3(.99,.875,.855),verge),vC.x);
  }
  if(vC.y>.001){
    float cliff=smoothstep(.21,.49,1.-n.y+.38*shade+.11*worldNoise(vP.yz,256.));
    float moss=smoothstep(.12,.74,worldNoise(vP.xz,26.)+.18*n.y);
    vec3 shale=texture2D(tGranite,vP.zy/8.).rgb*plane.x+
              texture2D(tGranite,vP.xz/8.).rgb*plane.y+
              texture2D(tGranite,vP.xy/8.).rgb*plane.z;
    vec2 crack=texture2D(tCracks,vP.zy/8.).xy*plane.x+
               texture2D(tCracks,vP.xz/8.).xy*plane.y+
               texture2D(tCracks,vP.xy/8.).xy*plane.z-.5;
    n=normalize(n+vec3(crack.x*(plane.y+plane.z),crack.y,crack.x*plane.x)*vC.y*1.95);
    vec3 basalt=shale*mix(vec3(1.18,1.166,1.13),vec3(.72,.77,.668),moss);
    basalt*=.69+.44*worldNoise(vec2(vP.y*2.76,vP.x*2.+vP.z),128.)+stone.r*.31;
    vec3 green=litter*vec3(.75,1.01,.59)*(.65+.74*shade);
    vec3 coast=mix(green,basalt,cliff);
    coast*=mix(.45,1.,smoothstep(.23,2.14,vP.y));
    surface=mix(surface,mix(gravel,coast,verge),vC.y);
  }
  if(m.x>300. && vC.y>.5){
    vec3 beach=texture2D(tSand,vP.xz/6.).rgb*vec3(1.22,1.08,.83);
    beach*=.55+.5*smoothstep(.3,1.7,vP.y);
    surface=mix(surface,beach,1.-smoothstep(1.1,3.3,vP.y+.56*shade));
  }
  vec3 spill=vec3(0.);
  if(vC.z<.999){
    float blade=texture2D(tLitter,m*.64).g;
    vec3 lawn=mix(vec3(.124,.212,.063),vec3(.296,.28,.102),.72*vC.x);
    lawn=mix(lawn,vec3(.181,.251,.102),vC.y);
    lawn*=(.56+.84*blade+.12*shade+.045*sin(m.y*3.9));
    if(vYard.z>8.){
      vec2 q=vYard.xy;
      bool beach=vC.y>.5;
      float width=vYard.z, drive=abs(q.x-vYard.w);
      float garden=smoothstep(4.9,7.8,q.y);
      float fence=abs(q.y-8.83);
      float gates=smoothstep(1.8,2.7,drive);
      float posts=(1.-smoothstep(.03,.58,fence))*gates;
      float border=1.-smoothstep(.0,.83,abs(abs(q.x)-width));
      float bed=smoothstep(9.3,13.,q.y);
      // Contact shade from pickets, hedges and the sheltered porch.
      lawn*=1.-.3*posts-.21*border-.31*bed;
      float night=max(uAutoLights,.51*(uDusk+uSunrise));
      if(night>.001){
        spill+=vec3(.042,.026,.009)*garden*bed;
        if(uDecor>.5) {
          bool winter=uDecor<1.5;
          vec2 a=q-vec2(beach?2.47:2.68-width,10.2);
          vec2 b=q-vec2(width-1.96,9.86);
          vec3 cold=winter?vec3(.06,.39,.99):vec3(.47,.047,.91);
          vec3 warm=winter?vec3(1.,.44,.15):vec3(1.,.19,.021);
          float light=poolOfLight(a,4.35);
          float lamp=poolOfLight(b,3.72);
          float edge=(1.-smoothstep(0.,1.74,fence))*gates;
          spill+=.097*cold*light+.118*warm*lamp;
          spill+=.064*edge*mix(cold,warm,.59+.37*sin(2.06*q.x));
          lawn*=.61+.39*smoothstep(.17,1.17,min(length(a),length(b)));
        }
        spill*=night*(.68+.66*blade)*(1.-vC.z)*(1.-smoothstep(63.,113.,length(l)));
      }
    }
    surface=mix(surface,lawn,1.-vC.z);
  }
  gl_FragColor=vec4(mist(illuminate(surface,n,l,.92,.33)+spill,l),1.);
}
