varying vec3 vNormal,vPosition,vLocal;
varying vec4 vInk;
uniform float uDay,uDusk,uSunrise,uOvercast,uRain,uFlash;
uniform vec3 uKey,uCabin;
uniform vec2 uPolice,uBlink;
uniform sampler2D tMask,tDeadpool;

vec3 fur(){
  vec2 p=vec2(abs(vLocal.x),vLocal.y-.643);
  // Sweeping mask, cream brow, cheeks and a warm grey crown.
  float centre=.073-.73*(p.x-.29)*(p.x-.29)-.37*max(0.,p.x-.34);
  float h=abs(p.y-centre);
  float band=smoothstep(.02,.155,p.x+.12*max(.0,-p.y));
  float mask=1.-smoothstep(.166,.193,h-.028*band);
  vec3 ivory=vec3(.97,.903,.757);
  vec3 grey=vec3(.49,.462,.418);
  vec3 face=mix(ivory,grey,smoothstep(.21,.34,p.y-centre+.12*(1.-band)));
  face=mix(face,grey,smoothstep(.57,.76,p.x)*.68);
  face=mix(face,vec3(.121,.122,.123),mask*band);
  return face*(1.-.36*smoothstep(.205,.318,p.y));
}
void main(){
  vec3 n=normalize(vNormal);
  vec3 v=normalize(cameraPosition-vPosition);
  vec3 r=reflect(-v,n);
  float finish=vInk.a;
  vec3 base=vInk.rgb;
  if(finish>2.5){
    base=texture2D(tDeadpool,vInk.xy).rgb;
    finish=.246;
  }else if(finish>1.5){
    base=texture2D(tMask,vInk.xy).rgb;
    finish=.166;
  }else if(finish< -2.5){
    gl_FragColor=vec4(base*(.39+.61*uDay),1.);
    return;
  }
  if(finish< -1.5){
    float x=abs(vLocal.x);
    float stripe=1.-smoothstep(.094,.106,x)+smoothstep(.135,.15,x)*(1.-smoothstep(.167,.183,x));
    base=mix(base,vec3(1.,.231,.016),stripe);
    finish=.73;
  }else if(finish<-.5){
    base=fur();
    finish=.097;
  }
  // Filtered light through the windscreen, sky above and warm dial spill
  // from below. Highlights on the lacquer follow the car's orientation.
  float rim=pow(1.-max(0.,dot(n,v)),3.);
  float daylight=uDay*(1.-.22*uRain);
  float direct=daylight*(1.-.89*uOvercast)*(1.-.79*uRain);
  vec3 sun=mix(vec3(1.,.942,.83),vec3(1.,.554,.249),uDusk+.8*uSunrise);
  float lit=max(0.,dot(n,uKey));
  float sky=.515+.45*n.y;
  vec3 ambient=mix(vec3(.284,.302,.354),vec3(.575,.607,.641),daylight)*(.66+.48*sky);
  vec3 dash=(1.-uDay)*vec3(.174,.097,.055)*(.52-.45*n.y);
  vec3 key=sun*lit*direct*.59;
  vec3 light=ambient+dash+key+uCabin*(.27+.68*max(.0,-n.z)+.49*rim);
  light+=vec3(.95,.038,.036)*uPolice.x*(.42-.29*n.x)+vec3(.07,.214,.97)*uPolice.y*(.32+.28*n.x);
  light+=vec3(.174,.055,.007)*(uBlink.x+.2*uBlink.y)*(1.-.81*uDay);
  light+=vec3(.54,.65,.76)*uFlash*(.45+sky);
  float ao=mix(.55,1.,smoothstep(.015,.29,vPosition.y));
  ao*=1.-.37*smoothstep(.45,.98,vPosition.y)*(1.-smoothstep(1.15,1.52,vPosition.y));
  vec3 color=base*light*ao;
  float sheen=pow(max(.0,dot(r,uKey)),58.)*direct;
  float window=smoothstep(.28,.49,r.y)*(1.-smoothstep(.54,.77,r.y))*smoothstep(-.2,.8,-r.z);
  vec3 edge=mix(vec3(.146,.204,.269),vec3(.47,.605,.77),daylight);
  color+=edge*(.27*rim+.78*window)*(.11+finish);
  color+=finish*(sun*sheen+.23*edge*smoothstep(.11,.9,r.y));
  if(finish>.98){
    float curve=abs(vLocal.x);
    float mirror=smoothstep(.269,.68,curve);
    float glint=1.-smoothstep(.0,.144,abs(curve-.57-.2*r.y));
    color+=vec3(.402,.346,.299)*(.38+.62*daylight)*mirror*(.54+.46*glint);
  }
  gl_FragColor=vec4(color,1.);
}
