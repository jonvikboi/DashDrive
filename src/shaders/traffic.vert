// Surface, wheel/lens U, trailer flag and lens V. One draw per vehicle.
attribute vec4 _rig;
uniform vec3 uHubs[5];
uniform float uDrive, uHitch;
uniform mat3 uTow;
varying vec2 vUv;
varying vec3 vP,vN,vC;
varying float vShade;

void main(){
  vec3 p=position,n=normal;
  vC=vec3(_rig.x,_rig.yw/255.);
  vUv=uv;
  vShade=1.;
  if(_rig.x<1.5 && _rig.y>.5){
    vec2 center=uHubs[int(_rig.y)-1].xy;
    float angle=uDrive/center.x;
    float a=sin(angle), b=cos(angle);
    mat2 turn=mat2(b,a,-a,b);
    p.yz=center+turn*(p.yz-center);
    n.yz=turn*n.yz;
  }
  if(_rig.z>.5){
    vec3 pivot=vec3(0.,0.,uHitch);
    p=pivot+uTow*(p-pivot);
    n=uTow*n;
  }
  vP=(modelMatrix*vec4(p,1.)).xyz;
  vN=normalize(mat3(modelMatrix)*n);
  gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
}
