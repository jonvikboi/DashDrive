varying vec2 vUv;
varying vec3 vP, vN, vC;
varying float vShade,vFade,vCanyon;
uniform vec3 uViewer;
#ifdef BACKDROP
  attribute vec3 crown;
  uniform float uAltitude;
#endif
#ifdef LOT_LIGHTS
  varying vec3 vSection;
#endif
#ifdef YARDS
  attribute vec4 yard;
  varying vec4 vYard;
#endif
uniform float uTime;

void main(){
  vUv=uv;
  vC=color;
  #ifdef LOT_LIGHTS
    vSection=position;
  #endif
  #ifdef YARDS
    vYard=yard;
  #endif
  vec3 p=position, n=normal;
  #ifdef LOT_LIGHTS
    // Lightweight hanging cloth follows the wind at the hem. Its pin
    // stays attached to the beam in both colour and shadow passes.
    if(floor(color.r)==27.){
      float hem=1.-uv.y;
      p.x+=.094*hem*hem*sin(position.z*.73+uTime*2.1);
      p.z+=.055*hem*cos(position.x+uTime*1.72);
    }
  #endif
  vShade=1.;
  vCanyon=0.;
  vFade=-1.;
  #ifdef USE_INSTANCING
    #ifdef BACKDROP
      p=mix(position,crown,smoothstep(4.,31.,uAltitude));
    #endif
    p=(instanceMatrix*vec4(p,1.)).xyz;
    n=mat3(instanceMatrix)*normal;
    #ifdef USE_INSTANCING_COLOR
      vShade=instanceColor.x;
      vCanyon=instanceColor.z;
      float range=instanceColor.y;
      // Positive values are distance limits. The overhead camera can
      // supply a direct coverage fade as small props shrink below a pixel.
      if(range<0.)vFade=-range;
      else if(range>.1){
        float d=distance(uViewer.xz,instanceMatrix[3].xz);
        #if defined(CANOPY) || defined(BACKDROP)
          d=length(vec2(d,uViewer.y));
          vFade=smoothstep(range-4.,range+4.,d);
        #else
          // Give large formations more travel in which to emerge from haze.
          vFade=smoothstep(max(1.,range*.69),range+2.,d);
        #endif
      }
    #endif
    #ifdef CANOPY
      p.x+=sin(.76*uTime+p.z*.0981747704+p.x*.3)*color.b*color.b*.046;
    #endif
  #endif
  vP=(modelMatrix*vec4(p,1.)).xyz;
  vN=normalize(mat3(modelMatrix)*n);
  // Subtract the camera before projection. Forming an absolute view-
  // projection matrix loses low depth bits near the edges of the island.
  vec3 eye=mat3(viewMatrix)*(vP-cameraPosition);
  gl_Position=projectionMatrix*vec4(eye,1.);
}
