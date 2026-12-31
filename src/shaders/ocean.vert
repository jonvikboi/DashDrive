uniform vec4 uWaves[7];
uniform vec2 uAnchor;
uniform vec3 uBay;
uniform float uRain;
uniform float uIsland;
uniform sampler2D tShore;
varying vec3 vSea,vNormal;
varying float vBreaking,vCrest;
void main(){
  vec2 xz=position.xz+uAnchor;
  float dist=length(xz-cameraPosition.xz);
  vec2 uv=uIsland>.5 ? xz/vec2(2307.,1731.)+.5 : (vec2(xz.x,-xz.y)+vec2(320.,256.))/vec2(512.,1024.);
  float water=texture2D(tShore,uv).r;
  float shoal=1.-smoothstep(.032,.48,water);
  vec2 push=vec2(0.);
  float height=0.;
  vec2 slope=vec2(0.);
  // Upper triangular entries of the horizontal Jacobian.
  vec3 J=vec3(1.,1.,0.);
  for(int i=0;i<7;i++){
    vec4 w=uWaves[i];
    float k=length(w.xy);
    vec2 dir=w.xy/k;
    float phase=dot(w.xy,xz)+w.w;
    float sa=sin(phase), ca=cos(phase);
    float weight=1.-smoothstep(98.,344.,k*dist);
    float a=w.z*weight*(1.+.36*uRain)*(.88+shoal*.46);
    float q=.73+shoal*.39;
    height+=a*sa;
    push+=q*a*dir*ca;
    slope+=w.xy*a*ca;
    J-=q*k*a*sa*vec3(dir.x*dir.x,dir.y*dir.y,dir.x*dir.y);
  }
  vNormal=normalize(cross(vec3(J.z,slope.y,J.y),vec3(J.x,slope.x,J.z)));
  float compression=1.-J.x*J.y+J.z*J.z;
  vBreaking=smoothstep(.156,.337,compression+.056*shoal);
  vCrest=height;
  vec2 p=xz+push;
  float level=-38.*smoothstep(uBay.y,uBay.y+uBay.z,abs(uBay.x-xz.y));
  vSea=vec3(p.x,level+height,p.y);
  gl_Position=projectionMatrix*viewMatrix*vec4(vSea,1.);
}
