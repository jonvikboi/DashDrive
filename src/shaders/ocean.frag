uniform float uIsland;
uniform sampler2D tShore,tFoam,tRipples,tSky;
uniform vec3 uSun;
uniform mat4 projectionMatrix;
uniform int uWakeCount;
uniform vec4 uWake[6],uKeel[6];

varying vec3 vSea,vNormal;
varying float vBreaking,vCrest;
float sq(float x){return x*x;}
void main(){
  vec3 eye=cameraPosition-vSea;
  float distanceToEye=length(eye);
  // Reflect the same ray the camera sees as perspective flattens.
  float parallel=clamp(1.+projectionMatrix[2][3],0.,1.);
  eye=normalize(mix(eye/distanceToEye,vec3(0.,1.,0.),parallel));
  vec2 xz=vSea.xz;
  vec2 uv=uIsland>.5 ? xz/vec2(2307.,1731.)+.5 : (vec2(xz.x,-xz.y)+vec2(320.,256.))/vec2(512.,1024.);
  float depth=texture2D(tShore,uv).r;
  depth=mix(depth,1.,smoothstep(365.,505.,distanceToEye*airPath()));
  float t=uTime;
  // All texture periods divide the 256 m floating-origin interval.
  vec2 a=xz/vec2(8.,16.)+t*vec2(-.086,.029);
  vec2 b=xz.yx/vec2(8.,4.)+t*vec2(.054,-.128);
  vec2 wind=texture2D(tRipples,a).xy+texture2D(tRipples,b).yx-1.;
  vec2 ripple=sin((xz.x*vec2(3.7,4.93)+xz.y*vec2(48.,-17.)*.024543693)-vec2(6.11,7.02)*t);
  vec2 chop=texture2D(tRipples,xz.yx/vec2(32.,12.)+vec2(.033,-.11)*t).xy-.5;
  vec2 detail=(wind*.62+.034*ripple+chop*.62)*(1.-smoothstep(78.,338.,distanceToEye))*(1.+.72*uRain);
  vec2 swell=texture2D(tRipples,xz/vec2(117.,43.)+t*vec2(.009,.022)).xy-.5;
  detail+=parallel*(swell*.31+chop*.14);
  vec3 n=normalize(vNormal+vec3(detail.x,0.,detail.y));
  vec3 R=reflect(-eye,n);
  float cosine=clamp(dot(eye,n),0.,1.);
  float fresnel=.025+.73*pow(1.-cosine,4.8);
  float edge=1.-smoothstep(.04,.68,depth);
  float twilight=uSunrise+uDusk;
  float cloud=clamp(uOvercast+.82*uRain,0.,1.);
  vec3 blue=mix(vec3(.012,.23,.395),vec3(.011,.643,.642),edge);
  blue+=vec3(.012,.137,.119)*(.51+.49*n.x+vCrest*.39);
  blue*=1.+parallel*(.24*swell.x+.15*swell.y-.16*(1.-edge));
  float shine=smoothstep(.0,.62,max(0.,R.y));
  vec2 env=vec2(.5+atan(R.x,-R.z)*.159155,.5+asin(clamp(R.y,.032,1.))*.31831);
  vec3 clouds=texture2D(tSky,env+vec2(-.34+t*.00021,0.)).rgb;
  vec3 sky=mix(vec3(.51,.745,.861),vec3(.096,.364,.59),shine);
  sky=mix(sky,clouds,.39);
  sky=mix(sky,vec3(.939,.55,.35),twilight*(.78-.47*shine));
  sky=mix(sky,vec3(.52,.596,.652),cloud);
  blue=mix(blue,vec3(.146,.26,.274),.62*cloud);
  vec3 color=mix(blue,sky,.09+.7*fresnel);
  // Flowing lace follows the breaker crests and the distance field around
  // each submerged reef. The surface between waves clears as the wash drains.
  vec2 flow=vec2(.96,.27)*t;
  vec2 q=xz/32.-flow/15.+vNormal.xz*.063;
  float eddy=texture2D(tFoam,q).r;
  float fine=texture2D(tFoam,xz.yx/vec2(16.,8.)+flow.yx/14.+.27*eddy).g;
  float froth=clamp((.59*eddy+.41*fine-.513)*7.1+.42,0.,1.);
  float wash=.5+.5*cos(depth*48.+1.64*t+8.8*eddy+.87*vCrest+.94*ripple.x);
  float surf=(1.-smoothstep(.002,.3,depth))*(.37+.43*wash+.63*froth);
  float crest=vBreaking*(.43+.54*edge+.32*froth+.14*uRain);
  float foam=smoothstep(.28,.89,surf+crest-.38*(1.-froth));
  float lace=smoothstep(.44,.87,eddy*.41+fine*.59+.112*wash+.082*wind.x);
  foam=max(foam,lace*(.11+.58*edge+.37*vBreaking));
  foam*=1.-smoothstep(168.,310.,distanceToEye*airPath());
  // Construct wakes in the moving hull's frame on the displaced water.
  // The bow parts a pair of diverging waves, then prop wash fills the
  // trough at the stern. Bend the tail to follow the recent course.
  float keelShadow=0.;
  for(int i=0;i<6;i++){
    if(i>=uWakeCount)break;
    vec4 hull=uWake[i], keel=uKeel[i];
    vec2 q=xz-hull.xy;
    float aft=-dot(q,hull.zw), halfLength=keel.x*.5;
    float span=keel.y*.5, trail=keel.x>20.?127.:53.;
    if(aft < -halfLength-2. || aft > trail+halfLength)continue;
    float s=max(aft,0.);
    float across=abs(dot(q,vec2(hull.w,-hull.z))-.5*keel.w*sign(hull.w)*s*s);
    float bow=aft+halfLength;
    float prop=max(0.,aft-halfLength);
    float center=span*smoothstep(-1.,halfLength*.57,bow);
    float outline=smoothstep(-1.,1.,bow)*(1.-smoothstep(halfLength*.72,halfLength+span,aft));
    keelShadow=max(keelShadow,outline*(1.-smoothstep(center*.74,center+1.8,across))*keel.z);
    float width=center+max(0.,bow-halfLength*.61)*(keel.x>20.?.112:.218);
    float broken=(eddy-.46)*1.18+(fine-.48)*.71+vCrest*.36;
    float rim=abs(across-width+broken);
    float crest=1.-smoothstep(.16,span*.42+.58+.043*prop,rim);
    float spray=1.-smoothstep(0.,span*1.6+.142*prop,across+broken);
    float trailFade=1.-smoothstep(0.,trail,prop);
    float wake=crest*(.78+.33*froth)+spray*smoothstep(halfLength-1.,halfLength+1.,aft)*(.59+.74*froth);
    foam=max(foam,clamp(wake,0.,1.)*trailFade*keel.z*smoothstep(-1.,1.,bow));
  }
  color*=1.-.58*keelShadow;
  vec3 sunColor=mix(vec3(1.,.988,.88),vec3(1.,.63,.35),twilight);
  float ndl=max(0.,dot(n,uSun));
  vec3 white=mix(vec3(.71,.854,.887),vec3(1.09,1.11,1.09),.58*froth+.4*ndl);
  color=mix(color,white,foam);
  color*=mix(vec3(.046,.083,.138),vec3(1.,.99,.965),uDay);
  color*=1.-.22*cloud;
  float reflection=clamp(dot(R,uSun),0.,1.);
  float glint=pow(reflection,126.)*.51+pow(reflection,924.)*4.5;
  color+=sunColor*glint*uDay*(1.-cloud)*(.12+.88*fresnel);
  vec3 moon=normalize(vec3(-.123,.397,-1.));
  color+=vec3(.64,.79,1.)*pow(clamp(dot(R,moon),0.,1.),227.)*(1.-uDay)*.58;
  color+=uFlash*(.36+.6*fresnel+.34*foam);
  float haze=density(distanceToEye);
  vec3 air=airColor();
  // Store the view-space end of the reflected ray for the screen-space
  // shoreline reflection pass. Painted asphalt retains its positive mask.
  vec3 outgoing=mat3(viewMatrix)*R;
  float rise=outgoing.y*projectionMatrix[1][1]/max(.28,-outgoing.z);
  float end=.5+.5*rise;
  gl_FragColor=vec4(mix(color,air,haze),foam>.63||haze>.79?1.:-1.-clamp(end,0.,1.));
}
