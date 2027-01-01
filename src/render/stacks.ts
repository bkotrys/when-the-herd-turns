import * as T from 'three'
import {skyParams,type Sky} from './sky.ts'
import {terrainMaps} from './soil.ts'
import {granite} from './granite.ts'

const inputs=`
  varying vec2 vExposure;
  varying vec3 vLedge;
  varying vec3 vSlope;
`

// A wave-cut sill. The position and illumination belong to the same
// catchment as the river. Only the arch needs more than one height per cell.
export function stackShape(data:ArrayBuffer){
  const [count,length]=new Uint32Array(data,0,2)
  if(!count||!length||8+count*8+2*length!==data.byteLength)throw Error('Incomplete coastal geometry')
  const rows=new Int16Array(data,8,4*count)
  const colour=new Uint8Array(data,8,8*count)
  const vertices=new Float32Array(count*3),sky=new Uint8Array(count*2)
  for(let i=0;i<count;i++){
    vertices[i*3]=381+rows[i*4]/256
    vertices[i*3+1]=rows[i*4+1]/256
    vertices[i*3+2]=-39+rows[i*4+2]/256
    sky[i*2]=colour[i*8+6]
    sky[i*2+1]=colour[i*8+7]
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(vertices,3))
  geo.setAttribute('weathering',new T.BufferAttribute(sky,2,true))
  geo.setIndex(new T.BufferAttribute(new Uint16Array(data,8+count*8,length),1))
  geo.computeVertexNormals()
  geo.computeBoundingSphere()
  return geo
}

export async function stacks(scene:T.Scene,sky:Sky){
  const [data,[rock,relief]]=await Promise.all([
    fetch('/valley/stacks.bin').then(async response=>{
      if(!response.ok)throw Error('Missing coastal geometry')
      return response.arrayBuffer()
    }),terrainMaps()
  ])
  const base=stackShape(data)
  const m=new T.MeshStandardMaterial({roughness:.72})
  m.customProgramCacheKey=()=>'stack'
  m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,sky.params,{stratum:{value:rock},fracture:{value:relief}})
    shader.vertexShader=inputs+'attribute vec2 weathering;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vSlope=objectNormal;
        vLedge=position;
        vExposure=weathering;
      `)
    shader.fragmentShader=inputs+skyParams+granite+shader.fragmentShader
      .replace('#include <color_fragment>',`
        vec3 carved=normalize(cross(dFdx(vLedge),dFdy(vLedge)));
        vec3 up=normalize(mix(normalize(vSlope),carved,.368));
        vec3 bump;
        float roughness;
        vec3 slab=granite(vLedge*.0647,up,bump,roughness);
        vec2 uv=vec2(dot(vLedge.xz,vec2(.036,.024)),dot(vLedge,vec3(-.006,.052,.009)));
        vec3 seams=texture2D(worldNoise,uv).gab;
        vec3 moss=texture2D(worldNoise,uv*5.61+seams.zy*.17).gab;
        float lee=vExposure.x;
        float bed=vExposure.y;
        float vein=smoothstep(.367,.722,.713*seams.x+.432*seams.y+.39*(bed-.5));
        float washed=vLedge.y+.69*(seams.y-.5)+.57*(moss.g-.5);
        float saline=1.-smoothstep(.19,1.63,washed);
        float water=clamp(saline+.27*moisture.x+.146*seams.b,.0,1.);
        float rift=smoothstep(.241,.638,(.61-bed)+.318*(.67-seams.b));
        vec3 blocks=slab*mix(vec3(.271,.362,.415),vec3(.746,.797,.857),vein);
        blocks*=mix(.72,1.22,bed+.263*seams.z)*(1.-rift*.38);
        // Pale fracture planes on the windward face, salt at the foot.
        float scale=smoothstep(.376,.87,moss.y+.33*seams.b+.26*(bed-.5));
        float lines=smoothstep(.43,.673,seams.b+.165*(moss.x-.5))*.66+.34*scale;
        blocks+=vec3(.086,.098,.132)*lines*(.467+.694*seams.g);
        blocks*=1.-.314*smoothstep(.64,.836,moss.y+.22*(.51-seams.x));
        float staining=1.-smoothstep(.038,.448,abs(washed-.47));
        blocks=mix(blocks,vec3(.306,.288,.253),staining*.451);
        float damp=smoothstep(.42,.816,moss.g+.211*moss.b+.274*(bed-.55));
        float green=smoothstep(.049,.842,up.y+.577*(seams.r-.43)+.68*(moss.b-.53)+.322*damp);
        vec3 vegetation=mix(vec3(.031,.056,.017),vec3(.139,.192,.044),moss.r)*(.63+.721*bed);
        float roots=smoothstep(2.,11.,washed)*smoothstep(.283,.592,lee);
        diffuseColor.rgb=mix(blocks,vegetation,green*roots)*(.672+.488*lee)*(1.-.49*water);
      `)
      .replace('#include <roughnessmap_fragment>',`
        float roughnessFactor=clamp(.318+.576*roughness-.47*water,.172,.962);
      `)
      .replace('#include <normal_fragment_maps>',`
        normal=normalize(mat3(viewMatrix)*(up+bump*.927));
      `)
      .replace('#include <aomap_fragment>',`
        #include <aomap_fragment>
        float shadow=beyondLight(vLedge)*(.26+.74*smoothstep(.046,.37,lee));
        reflectedLight.directSpecular*=shadow;
        reflectedLight.directDiffuse*=shadow;
        reflectedLight.indirectDiffuse*=.146+.854*lee;
        reflectedLight.indirectSpecular*=.217+.783*lee;
      `)
  }
  const reef=new T.Mesh(base,m)
  reef.name='Sea arch'
  scene.add(reef)
  sky.range.scene.add(new T.Mesh(base,new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false})))
  return reef
}
