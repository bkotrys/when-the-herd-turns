import * as T from 'three'
import {levels,lip,size} from './landform.ts'

const bands=levels.map(({near,far,steps})=>
  'if(cell=='+(size/steps).toFixed(1)+')return smoothstep('+near+'.,'+far+'.,d);').join('\n')
const heights=`
  attribute vec4 parentSlope;
  attribute vec4 parentBed;
  uniform vec4 groundEye;
  float coarsen(vec2 eye){
    float cell=parentBed.w;
    if(cell==0.)return 0.;
    float d=min(distance(position.xz,eye),${lip.distance}.+distance(position.xz,vec2(${lip.x}.,${lip.z}.)));
    ${bands}
    return 0.;
  }
  vec3 nextVertex(){
    // Both step sizes and all grid coordinates are exact powers of two
    // or multiples thereof. The same snap works across zero and tile edges.
    vec2 shift=mod(position.xz,max(1.,parentBed.w*2.));
    return vec3(position.x-shift.x,parentSlope.w,position.z+shift.y);
  }
`
const lift=`
  #include <begin_vertex>
  float coarser=coarsen(groundEye.xy);
  transformed=mix(transformed,nextVertex(),coarser);
`

/** One distance field for the eye, its reflection and the sun. Using each
 * pass's own camera here would move shorelines across their shadows. */
export class TerrainMorph {
  depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
  private groundEye={value:new T.Vector4()}
  private started=false
  constructor(){
    this.depth.customProgramCacheKey=()=>'terrainDepth'
    this.depth.onBeforeCompile=shader=>{
      shader.uniforms.groundEye=this.groundEye
      shader.vertexShader=heights+shader.vertexShader.replace('#include <begin_vertex>',lift)
    }
  }
  begin(p:T.Vector3){
    const eye=this.groundEye.value
    eye.x=p.x
    eye.y=p.z
    if(!this.started)this.remember()
    this.started=true
  }
  remember(){
    const eye=this.groundEye.value
    eye.z=eye.x
    eye.w=eye.y
  }
  surface(shader:T.WebGLProgramParametersWithUniforms){
    shader.uniforms.groundEye=this.groundEye
    shader.vertexShader=heights+shader.vertexShader
      .replace('#include <beginnormal_vertex>',`
        #include <beginnormal_vertex>
        float coarser=coarsen(groundEye.xy);
        objectNormal=mix(objectNormal,parentSlope.xyz,coarser);
      `)
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec3 coarse=nextVertex();
        transformed=mix(transformed,coarse,coarser);
        #ifdef SURFACE_MOTION
          // The material is world projected. Tangential motion of the
          // tessellation must not pull the soil texture across a flat bank.
          vec3 slope=normalize(objectNormal);
          vPreviousShift=slope*((coarsen(groundEye.zw)-coarser)*dot(slope,coarse-position));
        #endif
        vGround=transformed;
        vRidge=hillLight(vGround);
        vUpright=objectNormal;
        vField=vec4(mix(bed.xyz,parentBed.xyz,coarser),bed.w);
      `)
  }
}

export function linkParent(g:T.BufferGeometry,source:Float32Array|null){
  if(source){
    const buffer=new T.InterleavedBuffer(source,8)
    g.setAttribute('parentSlope',new T.InterleavedBufferAttribute(buffer,4,0))
    g.setAttribute('parentBed',new T.InterleavedBufferAttribute(buffer,4,4))
    return
  }
  // The perimeter, coarsest level and basalt columns do not move.
  const fixed=new T.BufferAttribute(new Uint8Array(g.getAttribute('position').count*4),4)
  g.setAttribute('parentSlope',fixed)
  g.setAttribute('parentBed',fixed)
}
