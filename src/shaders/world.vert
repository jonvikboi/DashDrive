varying vec2 vUv;
varying vec3 vP, vN, vC;
varying float vShade,vFade;
uniform vec3 uViewer;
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
  vFade=-1.;
  #ifdef USE_INSTANCING
    p=(instanceMatrix*vec4(position,1.)).xyz;
    n=mat3(instanceMatrix)*normal;
    #ifdef USE_INSTANCING_COLOR
      vShade=instanceColor.x;
      float range=instanceColor.y;
      if(range>.1){
        float d=distance(uViewer.xz,instanceMatrix[3].xz);
        #if defined(CANOPY) || defined(BACKDROP)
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
  gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
}
