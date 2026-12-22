varying vec3 radiance;
void main(){
  vec2 local=gl_PointCoord*2.-1.;
  float r2=dot(local,local);
  float bulb=1.-smoothstep(.014,.064,r2);
  float halo=.147*exp(-5.9*r2);
  gl_FragColor=vec4(radiance*(bulb+halo),1.);
}
