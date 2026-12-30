import * as T from 'three'
import {region} from './clear-sky.ts'
import type {Obstacle} from '../sim/habitat.ts'

const {nx,nz,ny,base,rise,cell}=region
const span=(d:number)=>d.toFixed(5)

// The field encodes visibility, two horizontal moments and the fraction
// of light paths intercepted by foliage instead of rock. Only indirect
// illumination sees this field. The directional sun has a separate map.
export const skyField=`
  #ifndef VALLEY_SKYLIGHT
  #define VALLEY_SKYLIGHT
  uniform highp sampler3D skyGrid;
  uniform float skyInfluence;
  vec4 valleyLight(vec3 world){
    vec3 uv=vec3(world.x/${span(nx*cell)}+.5,world.z/${span(nz*cell)}+.5,
      (world.y-(${span(base)}))/${span(ny*rise)});
    vec4 cell=textureLod(skyGrid,uv,.0);
    vec2 h=abs(uv.xy-.5);
    float fade=skyInfluence*(1.-smoothstep(.475,.5,max(h.x,h.y)))*(1.-smoothstep(.916,1.,uv.z));
    return vec4(mix(1.,cell.x,fade),(cell.yz-128./255.)*(255./511.)*fade,cell.w*fade);
  }
  vec3 bentSky(vec3 n,vec4 light){
    return normalize(n+vec3(light.g,.087*(1.-light.r),light.b)*1.58);
  }
  float skyBlock(vec3 n,vec4 light){
    return clamp(1.-light.r-dot(n.xz,light.gb)*1.52,0.,1.);
  }
  vec3 skyTint(vec3 n,vec4 light){
    float vegetation=clamp(light.a/max(.0196,1.-light.r),.0,1.);
    vec3 bounce=mix(vec3(.44,.411,.394),vec3(.397,.541,.287),vegetation);
    return mix(vec3(1.),bounce,skyBlock(n,light)*(.79+.21*n.y));
  }
  float skySpecular(vec3 direction,vec4 light,float roughness){
    return 1.-skyBlock(direction,light)*(.384+.217*roughness)*(.797+.203*direction.y);
  }
  #endif
`

const maps=T.ShaderChunk.lights_fragment_maps.replace(
  'getIBLIrradiance( geometryNormal )',
  'getIBLIrradiance( mat3(viewMatrix)*bentSky(gridNormal,gridLight) )'
)

export class SkyLight {
  params={
    skyGrid:{value:null as T.Data3DTexture|null},
    skyInfluence:{value:1}
  }
  async load(obstacles:Obstacle[]){
    const data=await new Promise<Uint8Array<ArrayBuffer>>((resolve,reject)=>{
      const task=new Worker(new URL('./skylight-worker.ts',import.meta.url),{type:'module'})
      task.onerror=e=>{task.terminate();reject(e)}
      task.onmessage=({data})=>{task.terminate();resolve(data)}
      task.postMessage(obstacles)
    })
    const map=new T.Data3DTexture(data,nx,nz,ny)
    map.name='Canopy and cliff visibility'
    map.minFilter=map.magFilter=T.LinearFilter
    map.unpackAlignment=1
    map.needsUpdate=true
    this.params.skyGrid.value=map
  }
  standard(shader:T.WebGLProgramParametersWithUniforms){
    Object.assign(shader.uniforms,this.params)
    shader.fragmentShader=skyField+shader.fragmentShader
      .replace('#include <lights_fragment_maps>',`
        vec3 gridNormal=geometryNormal*mat3(viewMatrix);
        vec3 gridView=geometryViewDir*mat3(viewMatrix);
        vec3 gridPosition=cameraPosition-vViewPosition*mat3(viewMatrix);
        vec4 gridLight=valleyLight(gridPosition+gridNormal*.46+vec3(0.,.31,0.));
        ${maps}
      `)
      .replace('#include <lights_fragment_end>',`
        #include <lights_fragment_end>
        reflectedLight.indirectDiffuse*=skyTint(gridNormal,gridLight);
        reflectedLight.indirectSpecular*=skySpecular(reflect(-gridView,gridNormal),gridLight,material.roughness);
      `)
  }
}
