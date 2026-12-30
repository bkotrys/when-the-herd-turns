import type {Obstacle} from '../sim/habitat.ts'
import {ground} from '../terrain.ts'
import {clamp} from '../math.ts'

// x, z, then elevation. Units are metres. Cover the playable area with
// a border of open sky around the coastal shelf and the mountain pass.
export const region={nx:256,nz:208,ny:30,cell:2.66,rise:2.36,base:-7.08}
type Grid=typeof region

/** Conservative rock/terrain volume and fractional optical thickness of
 * crowns. A crown shades the understory but the space under it stays open
 * to light entering from the sides. No geometry or collision is changed. */
function materialVolume(obstacles:Obstacle[],height:typeof ground,grid:Grid){
  const {nx,nz,ny,cell,rise,base}=grid
  const area=nx*nz
  const opacity=new Float32Array(area*ny),green=new Float32Array(area*ny)
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
    const y=height((i+.5-nx*.5)*cell,(j+.5-nz*.5)*cell)
    const top=(y-base)/rise
    for(let k=0;k<top&&k<ny;k++)opacity[k*area+j*nx+i]=Math.min(1,top-k)
  }
  for(const ob of obstacles){
    const cypress=ob.type==='cypress',fern=ob.type==='fernTree'
    const tree=cypress||fern||ob.type==='conifer'
    const stone=ob.type==='boulder'
    const wide=cypress||fern||ob.seed%5>=3
    const radius=tree?ob.height*(fern?.364:wide?.226:.176):ob.r
    const half=cell*.58,reach=(Math.max(radius,ob.r)+half)/cell
    const x=nx*.5+ob.x/cell-.5,z=nz*.5+ob.z/cell-.5
    const low=Math.max(0,Math.floor((ob.y-base)/rise))
    const high=Math.min(ny-1,Math.floor((ob.y+ob.height+.47*rise-base)/rise))
    for(let j=Math.max(0,Math.ceil(z-reach));j<=z+reach&&j<nz;j++)
    for(let i=Math.max(0,Math.ceil(x-reach));i<=x+reach&&i<nx;i++){
      const d=Math.hypot(j-z,i-x)*cell
      const axis=clamp((ob.r+half-d)/(2*half))*Math.min(1,ob.r/half)
      for(let k=low;k<=high;k++){
        const f=k*area+j*nx+i
        if(opacity[f]>.999)continue
        const u=(base+(k+.5)*rise-ob.y)/Math.max(.1,ob.height)
        const h=clamp(u)
        const edge=clamp(.5+(1-u)*ob.height/rise)
        let bark=axis*edge,leaf=0
        if(stone)bark*=1.-.56*h*h
        if(tree){
          bark*=1.-.68*h*h
          const t=(h-(wide?.77:.675))/(fern?.256:wide?.333:.43)
          const shape=Math.sqrt(Math.max(0,1-t*t))*(wide?1.:1.461-1.11*h)
          const section=shape*radius
          const fill=clamp((section+half-d)/(2*half))*Math.min(1,section/half)
          leaf=fill*edge*(fern?.647:wide?.436:.341)
        }
        green[f]+=leaf*(1.-opacity[f])*(1.-bark)
        opacity[f]=1.-(1.-opacity[f])*(1.-leaf)*(1.-bark)
      }
    }
  }
  return {opacity,green}
}

// Projected solid-angle quadrature on the upper hemisphere. The cone
// widens with distance. Each layer gathers the previous layer exactly once
// for a given direction, independent of how deep the occluder is.
const cones=[[0,0,.18]]
for(let i=0;i<4;i++){
  const x=[1,0,-1,0][i],z=[0,1,0,-1][i]
  cones.push([x,z,.093],[x-z,z+x,.058],[x*2-z,z*2+x,.027],[x*2+z,z*2-x,.027])
}
export function clearSky(obstacles:Obstacle[],height:typeof ground=ground,grid:Grid=region){
  const {nx,nz,ny,cell,rise}=grid
  const {opacity,green}=materialVolume(obstacles,height,grid)
  const stride=nx+6,layer=stride*(nz+6),area=nx*nz
  const moments=new Float32Array(area*ny*4)
  const sky=[new Float32Array(layer),new Float32Array(layer)]
  const leaves=[new Float32Array(layer),new Float32Array(layer)]
  for(const [x,z,weight] of cones){
    const l=cell/Math.hypot(x*cell,z*cell,rise)
    const wx=x*l*weight,wz=z*l*weight
    sky[0].fill(1);sky[1].fill(1)
    leaves[0].fill(0);leaves[1].fill(0)
    for(let k=ny-1;k>=0;k--){
      const light=sky[(k+1)%2],next=sky[k%2]
      const tint=leaves[(k+1)%2],after=leaves[k%2]
      for(let j=0;j<nz;j++){
        let cellId=k*area+j*nx,here=(j+3)*stride+3
        let up=here+x+stride*z
        for(let i=0;i<nx;i++,cellId++,here++,up++){
          const a=light[up]*.6+.1*(light[up-1]+light[up+1]+light[up-stride]+light[up+stride])
          const b=tint[up]*.6+.1*(tint[up-1]+tint[up+1]+tint[up-stride]+tint[up+stride])
          const offset=cellId*4
          moments[offset]+=a*weight
          moments[offset+1]+=a*wx
          moments[offset+2]+=a*wz
          moments[offset+3]+=b*weight
          const pass=1-opacity[cellId]
          next[here]=a*pass
          after[here]=b*pass+green[cellId]
        }
      }
    }
  }
  const bytes=new Uint8ClampedArray(moments.length)
  for(let i=0;i<bytes.length;i+=4){
    bytes[i]=255*moments[i]
    bytes[i+1]=128+511*moments[i+1]
    bytes[i+2]=128+511*moments[i+2]
    bytes[i+3]=255*moments[i+3]
  }
  return new Uint8Array(bytes.buffer)
}
