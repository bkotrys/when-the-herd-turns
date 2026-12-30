import * as T from 'three'
import { clamp, hash, TAU } from '../math.ts'

type Pattern='vane'|'fur'|'scales'|'shell'|'litter'|'tear'
const textures=new Map<Pattern,T.DataTexture>()
const tile=128

/** Small periodic fields for surfaces generated at runtime. XY encode a
 * unit surface normal, Z the local change in roughness, W the relief.
 * One copy per material family, shared by young and adult animals. */
export function surfaceTile(pattern:Pattern){
  const found=textures.get(pattern)
  if(found)return found
  const side=tile,values=new Float32Array(side*side)
  const data=new Uint8Array(side*side*4)
  for(let i=0;i<values.length;i++){
    const x=i%side,y=Math.floor(i/side)
    const s=x/side,t=y/side,u=TAU*s,v=TAU*t
    const noise=hash(x,y,917)-.5
    let h=0,rough=0
    switch(pattern){
      case 'shell':{
        const pinhole=Math.max(0,noise-.449)*11
        h=noise*.23+.043*Math.sin(13*u+4*Math.sin(9*v))-pinhole
        rough=.21*noise+.08*Math.sin(4*u+Math.sin(v*7))+pinhole*.46
        break
      }
      case 'scales':{
        const a=t*8,b=s*8+(Math.floor(a)%2)*.5
        const local=a%1-.5,point=b%1-.5
        const d=Math.hypot(point*1.03,local*.887)
        const edge=clamp(7.7*(d-.393))
        h=.27-d*d-.41*edge+.27*point+.065*noise
        rough=.54*edge-.24+point*.14
        break
      }
      case 'vane':{
        const shaft=Math.sin(23*u-1.6*Math.cos(v)+.62*Math.sin(5*u))
        const branches=Math.cos(37*u+4*v+.85*Math.sin(6*v+u))
        h=.227*shaft+.084*branches+.091*noise
        rough=-.32*shaft+.157*branches
        break
      }
      case 'fur':{
        const clump=Math.sin(11*u+1.97*Math.sin(v+2*u)+.43*Math.sin(2*v+3*u))
        const hair=Math.sin(37*u+v+.3*clump+1.14*Math.sin(7*u+v))
        h=.16*clump+.092*hair+.086*noise
        rough=-.25*clump+.23*hair
        break
      }
      case 'litter':{
        const rib=Math.sin(13*u-3*v+.7*Math.sin(3*u+v))
        h=.177*noise+.21*rib+.09*Math.sin(18*u+Math.sin(5*v))
        rough=noise*.431+.26*rib
        break
      }
      case 'tear':{
        const meniscus=Math.sin(4*u+1.71*Math.sin(2*v))+.41*Math.sin(5*v+3*u)
        h=.118*meniscus+.018*noise
        rough=.042*meniscus+.081*noise
        break
      }
    }
    values[i]=h
    data[i*4+2]=Math.round(255*clamp(.5+rough))
    data[i*4+3]=Math.round(255*clamp(.5+h))
  }
  for(let y=0;y<side;y++)for(let x=0;x<side;x++){
    const i=x+y*side
    const dx=values[(x+side-1)%side+y*side]-values[(x+1)%side+y*side]
    const dy=values[x+((y+side-1)%side)*side]-values[x+((y+1)%side)*side]
    const scale=127.5/Math.hypot(1,dx,dy)
    data[4*i]=Math.round(127.5+dx*scale)
    data[4*i+1]=Math.round(127.5+dy*scale)
  }
  const map=new T.DataTexture(data,side,side,T.RGBAFormat)
  map.name=pattern+' • normal, roughness, relief'
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.generateMipmaps=true
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.needsUpdate=true
  textures.set(pattern,map)
  return map
}

// Build a cotangent frame from deformed view-space positions, so maps
// follow a moving wing, an upper eyelid or a flexing fish. UV seams
// which collapse to a line simply fall back to the geometric normal.
const fragment=`
  uniform sampler2D microstructure;
  vec3 microNormal(vec3 p,vec3 n,vec2 uv,vec2 gradient){
    vec3 dp=dFdx(p),dq=dFdy(p);
    vec2 a=dFdx(uv),b=dFdy(uv);
    vec3 x=cross(dq,n),y=cross(n,dp);
    vec3 t=x*a.x+y*b.x,s=x*a.y+y*b.y;
    float den=max(dot(t,t),dot(s,s));
    if(den<1.e-19)return n;
    return normalize(n+(t*gradient.x+s*gradient.y)*inversesqrt(den));
  }
`
export function microstructure(shader:T.WebGLProgramParametersWithUniforms,pattern:Pattern,
  uv:string,weight:string,strength:number,variation:number){
  shader.uniforms.microstructure={value:surfaceTile(pattern)}
  shader.fragmentShader=fragment+shader.fragmentShader
    .replace('#include <normal_fragment_begin>',`
      vec2 reliefCoords=`+uv+`;
      vec4 microTex=texture2D(microstructure,reliefCoords);
      float microWeight=`+weight+`;
      roughnessFactor=clamp(roughnessFactor+(microTex.b-.5)*microWeight*`+variation.toFixed(5)+`,.062,.985);
      #include <normal_fragment_begin>
    `)
    .replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec2 microSlopes=(microTex.xy*2.-1.)*microWeight*`+strength.toFixed(5)+`;
      normal=microNormal(-vViewPosition,normal,reliefCoords,microSlopes*faceDirection);
    `)
}
