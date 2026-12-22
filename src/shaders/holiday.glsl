// Local UV masks keep the silhouettes in the mesh and the carved details
// legible at a distance. All of these surfaces go through the cabin camera.
varying vec3 vSection;
float webThread(vec2 uv) {
  vec2 p=uv*2.-1.;
  float a=atan(p.y,p.x)*1.90986;
  float r=length(p);
  float spoke=abs(fract(a+.5)-.5);
  float arc=r*(1.+.117*sin(3.14159*spoke))+.013*sin(13.*a+r*4.);
  float thread=min(spoke*r*.524,abs(fract(arc*6.5+.5)-.5)*.154);
  return .009-thread-(r>.985?.012:0.);
}

float carving(vec2 uv){
  vec2 p=vec2(abs(uv.x-.5)*5.86,uv.y);
  float eye=min(p.y-.551,.736-p.y-abs(p.x-.421)*.77);
  float nose=min(p.y-.435,.54-p.y-p.x*.95);
  float notch=abs(fract(p.x*3.41)-.5);
  float grin=.321+.207*p.x*p.x-.111*notch;
  float mouth=min(.711-p.x,.072-abs(p.y-grin));
  float cut=max(max(eye,nose),mouth);
  float aa=clamp(.49*fwidth(cut),.002,.038);
  return smoothstep(-aa,aa,cut);
}
float engraving(vec2 uv){
  vec2 p=vec2(dFdx(uv.x)<0.?1.-uv.x:uv.x,uv.y);
  p.y=(p.y-.63)*2.21;
  vec2 q=vec2(p.x>.6?p.x-.48:p.x,p.y);
  float stroke=min(abs(q.x-.18),abs(p.x-.5));
  if(abs(q.x-.26)<.08)stroke=min(stroke,min(abs(q.y-.21),abs(q.y)));
  if(q.y>0.)stroke=min(stroke,abs(q.x-.34));
  if(p.x<.42 && p.y<0.)stroke=min(stroke,abs(q.x-.218+q.y*.615));
  return (1.-smoothstep(.015,.039,stroke))*step(abs(p.y),.236);
}

vec3 trimFinish(int k,vec3 c,vec3 albedo,vec2 uv,vec3 n,vec3 eye,float night){
  if(k==20){
    float twig=noise(uv*vec2(162.,30.));
    c*=.57+.66*twig+.29*fract(uv.x*67.);
  }else if(k==21){
    float blink=smoothstep(-.56,.92,sin(4.55*uTime+uv.y));
    c+=albedo*(.54+2.61*blink)*(.32+.68*night);
  }else if(k==22){
    c+=albedo*night*.16;
    c+=pow(max(0.,dot(reflect(-eye,n),uSun)),42.)*sunlight()*.81;
  }else if(k==23){
    float line=min(1.,14.*uv.y)*5.+max(0.,uv.y*14.-1.)*.259;
    float red=smoothstep(.38,.55,fract(line+uv.x));
    vec3 stripe=mix(vec3(.92,.015,.01),vec3(1.),red);
    c=(c+.21*night)*stripe;
  }else if(k==24){
    c+=night*albedo*(.42+.1*cos(uv.y*83.)*cos(uv.x*83.));
  }else if(k==25){
    float fire=.94+.073*sin(9.17*uTime+vSection.z)+.043*sin(uTime*16.);
    float ribs=smoothstep(-.98,.7,-cos(uv.x*62.832));
    // Keep the shell orange and preserve the cutout silhouette in a direct beam.
    c/=1.+night*max(0.,1.82*c.r);
    c=(.58+.42*ribs)*c+vec3(.156,.021,.001)*night*(.27+.73*ribs);
    c=mix(c,vec3(1.,.517,.046)*(.85+night*2.31)*fire,carving(uv));
  }else if(k==26){
    c=c*.63+vec3(.156,.129,.238)*night;
  }else if(k==27){
    vec2 p=vec2(abs(uv.x-.5),uv.y);
    float mask=min(length((p-vec2(.073,.8))*vec2(21.,15.)),length((p-vec2(0.,.637))*vec2(19.,9.)));
    c=(c+vec3(.167,.146,.184)*night)*smoothstep(.85,1.,mask);
  }else if(k==28){
    c*=.82+.29*noise(uv*69.);
    c*=1.-.91*engraving(uv);
  }else if(k==29){
    c+=albedo*(night*.96+.26);
  }else if(k==30){
    c+=night*vec3(.094,.126,.153)*(.47+abs(n.y)*.4);
  }
  return c;
}
