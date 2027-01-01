import * as T from 'three'
import { airTable, anisotropy, atmosphereBytes, lightRow } from './scattering.ts'
import { mix } from '../math.ts'

const {views,lights,azimuths}=airTable
const stride=views*4
const bank=stride*lights*azimuths

/** The two halves are radiances integrated to space with phase functions
 * factored out. Read the co-located RGB ground exposures from spare alpha
 * components so direct light on the valley follows the same optical path. */
export class Atmosphere {
  params={
    skyVolume:{value:null as T.Data3DTexture|null},
    solarPath:{value:new T.Vector4()}
  }
  transmission=new T.Color()
  diffuse=new T.Color()
  private values=new Uint16Array(0)

  async load(r:T.WebGLRenderer){
    const res=await fetch('/valley/air.bin')
    if(!res.ok)throw Error('Missing atmospheric data')
    const data=await res.arrayBuffer()
    if(data.byteLength!==atmosphereBytes)throw Error('Incomplete atmospheric data')
    this.values=new Uint16Array(data)
    const v=new T.Data3DTexture(this.values,views,lights,azimuths*2)
    v.type=T.HalfFloatType
    v.format=T.RGBAFormat
    v.minFilter=v.magFilter=T.LinearFilter
    v.unpackAlignment=1
    v.needsUpdate=true
    this.params.skyVolume.value=v
    r.initTexture(v)
  }

  private interpolate(offset:number,t:number,c:T.Color){
    const values=this.values
    const read=T.DataUtils.fromHalfFloat
    c.setRGB(
      mix(read(values[offset]),read(values[offset+stride]),t),
      mix(read(values[offset+4]),read(values[offset+stride+4]),t),
      mix(read(values[offset+8]),read(values[offset+stride+8]),t))
  }

  update(angle:number,height:number){
    const row=lightRow(height),lower=Math.min(lights-2,Math.floor(row))
    const horiz=Math.sqrt(Math.max(0,1-height*height))
    this.params.solarPath.value.set(Math.sin(angle)*horiz,height,-Math.cos(angle)*horiz,(row+.5)/lights)
    const offset=stride*lower+3
    this.interpolate(offset,row-lower,this.transmission)
    this.interpolate(offset+bank,row-lower,this.diffuse)
  }
}

export const clearAir=`
  uniform highp sampler3D skyVolume;
  uniform vec4 solarPath;
  vec3 airRadiance(vec3 dir,float particles){
    float up=clamp(dir.y,0.,1.);
    float denom=dot(dir.xz,dir.xz)*dot(solarPath.xz,solarPath.xz);
    float azimuth=clamp(dot(dir.xz,solarPath.xz)*inversesqrt(max(1.e-10,denom)),-1.,1.);
    float mu=up*solarPath.y+azimuth*sqrt(max(.0,(1.-up*up)*(1.-solarPath.y*solarPath.y)));
    vec3 uv=vec3((sqrt(up)*${views-1}.+.5)/${views}.,solarPath.w,
      ((.5+.5*azimuth)*${azimuths-1}.+.5)/${azimuths*2}.);
    vec3 molecular=textureLod(skyVolume,uv,.0).rgb;
    vec3 aerosol=textureLod(skyVolume,uv+vec3(.0,.0,.5),.0).rgb;
    const float g=${anisotropy};
    float path=1.+g*g-2.*g*mu;
    float rayleigh=.059683104*(1.+mu*mu);
    float mie=.079577472*(1.-g*g)*inversesqrt(path)/path;
    return molecular*rayleigh+aerosol*(mie*particles);
  }
  vec3 airRadiance(vec3 dir){return airRadiance(dir,1.);}
`
