import {clamp,mix,noise,smooth} from '../math.ts'
import {fallsX,ground,riverZ,volcano} from '../terrain.ts'
import {beaten} from '../sim/pass.ts'
import {cover} from '../sim/habitat.ts'

export const size=48

// The nearest point in each 48 m square decides when a mesh is needed.
// Adjacent transition bands leave room for the entire diagonal plus a
// buffer for camera travel. No vertex can be two levels out of date.
export const levels=[
  {steps:96,near:39,far:58},
  {steps:48,near:140,far:159},
  {steps:24,near:241,far:265}
]
// Hold the skyline directly behind the waterfall at full resolution,
// even from the far side of the valley.
export const lip={x:fallsX,z:7,distance:23}
export function tileDistance(x:number,z:number,eyeX:number,eyeZ:number){
  const u=x+size*.5,v=z+size*.5
  const dx=Math.max(0,Math.abs(eyeX-u)-size*.5),dz=Math.max(0,Math.abs(eyeZ-v)-size*.5)
  const a=Math.max(0,Math.abs(lip.x-u)-size*.5),b=Math.max(0,Math.abs(lip.z-v)-size*.5)
  return Math.min(Math.sqrt(dx*dx+dz*dz),lip.distance+Math.sqrt(a*a+b*b))
}
export function subdivisions(distance:number,last=0){
  for(const band of levels)if(distance<band.far+(last>=band.steps?11:6))return band.steps
  return 12
}

// Broad paths persist between weather events. The local track layer is separate.
export function trail(x:number,z:number){
  const sweep=1-smooth(.94,3.98,Math.abs(x-.54-Math.sin(z*.167)*2.34+noise(x*.22,z*.29)*.64))
  const bank=1-smooth(1.42,3.806,Math.abs(Math.abs(z-riverZ(x))-15.25-noise(x*.072,17)*3.1))
  const side=1-smooth(.22,2.38,Math.abs(z+x*.478-17.23-5.3*noise(x*.041,-3.22)))
  return Math.max(.812*beaten(x,z),sweep*(1-smooth(25,82,Math.abs(z))),.742*bank*(1-smooth(104,201,Math.abs(x))),side)
}

function beyond(x:number,z:number){
  if(Math.abs(x)<344&&Math.abs(z)<274)return ground(x,z)
  const d=Math.hypot(x-volcano.x,z-volcano.z)
  const ridge=noise(x*.009,z*.009,711)*17+noise(x*.029,z*.03,19)*11+noise(x*.079,z*.077,579)*4.1
  const rim=29+32*noise(x*.002,z*.003)+ridge+9*noise(z*.015,x*.021)
  const ocean=smooth(194,272,x+noise(x*.019,z*.018)*40)
  const high=mix(rim,-16+ridge*.19,ocean)
  const boundary=smooth(.15,1,Math.max((Math.abs(x)-328)/106,(Math.abs(z)-264)/99))
  const base=boundary===1?high:mix(ground(x,z),high,boundary)
  if(d>=282)return base
  const angle=Math.atan2(x-volcano.x,z-volcano.z)
  const teeth=noise(x*.067,z*.066,533)*1.1+noise(x*.151,z*.195,19)*.73
  const fluting=(Math.sin(angle*23.+noise(x/80,z/80))+.76*Math.sin(angle*41.42))*.037
  const range=Math.max(0,d*(1+fluting)+4*noise(x/18,z/19))
  const taper=Math.max(0,1-(Math.max(0,range-19)/233)**.846)
  const summit=19+108*taper**1.25+ridge*.194+teeth*1.6-18*(1-smooth(0,19,range))
  return mix(base,Math.max(base,summit),1-smooth(218,282,d))
}

/** Same two triangles per cell as the collision field. Skirts close the gaps
 * between levels. The outer edge of the player area blends into distant rock. */
export function patchData(x:number,z:number,width:number,n:number,depth=width){
  const step=width/n,stride=depth/n,l=n+1,rows=l*l,vertices=rows+4*l
  const band=width===size?levels.find(level=>n===level.steps):undefined
  const parent=band?new Float32Array(vertices*8):null
  const pos=new Float32Array(vertices*3)
  const normal=new Float32Array(vertices*3)
  const data=new Float32Array(vertices*4)
  const border=band?2:1,length=l+border*2
  const h=new Float32Array(length*length)
  for(let j=-border;j<l+border;j++)for(let i=-border;i<l+border;i++)h[(j+border)*length+i+border]=beyond(x+i*step,z+j*stride)
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
    const u=x+i*step,v=z+j*stride
    const k=j*l+i,m=(j+border)*length+i+border
    const y=h[m]
    const dx=h[m-1]-h[m+1],dz=h[m-length]-h[m+length]
    const ny=2*step,inv=1/Math.sqrt(dx*dx+dz*dz+ny*ny)
    const occlusion=clamp(.884-(h[m-1]+h[m+1]+h[m-length]+h[m+length]-4*y)*.26/step)
    const p=k*3
    pos[p]=u
    pos[p+1]=y
    pos[p+2]=v
    normal[p]=dx*inv
    normal[p+1]=ny*inv
    normal[p+2]=dz*inv
    const far=y>38||Math.abs(u)>367||Math.abs(v)>301
    data[k*4]=far?.56:cover(u,v)
    data[k*4+1]=far?0:trail(u,v)
    data[k*4+2]=occlusion
    if(parent&&band&&((j|i)&1)===0){
      // The coarser normals and curvature use a twice as wide stencil.
      // Simply keeping the fine normals produces a flash on every ridge.
      const ax=h[m-2],bx=h[m+2],az=h[m-2*length],bz=h[m+2*length]
      const nx=ax-bx,nz=az-bz,ny=4*step,inv=1/Math.sqrt(nx*nx+ny*ny+nz*nz)
      const a=k*8
      parent[a]=nx*inv
      parent[a+1]=ny*inv
      parent[a+2]=nz*inv
      parent[a+3]=y
      parent[a+4]=data[k*4]
      parent[a+5]=data[k*4+1]
      parent[a+6]=clamp(.884-(ax+bx+az+bz-4*y)*.13/step)
      parent[a+7]=step
    }
  }
  // Contract edges to the left along x and forward along z. Odd/odd
  // samples thus stay on their parent diagonal. At full contraction only
  // the two identical coarse triangles survive in each four-cell square.
  if(parent)for(let j=0;j<=n;j++)for(let i=1-(j&1);i<=n;i+=(j&1)?1:2){
    const a=8*(j*l+i),b=a+8*((j&1)*l-(i&1))
    parent.copyWithin(a,b,b+8)
  }
  const sink=Math.min(9,.065+step*.67)
  for(let i=0;i<=n;i++){
    const rim=[i,i*l+n,rows-1-i,(n-i)*l]
    for(let edge=0;edge<4;edge++){
      const from=rim[edge],to=rows+edge*l+i
      pos.copyWithin(to*3,from*3,from*3+3)
      normal.copyWithin(to*3,from*3,from*3+3)
      data.copyWithin(to*4,from*4,from*4+4)
      pos[to*3+1]-=sink
      if(parent){
        parent.copyWithin(to*8,from*8,from*8+8)
        parent[to*8+3]-=Math.min(9,.065+step*1.34)
      }
    }
  }
  return {pos,normal,data,parent}
}

export type Patch=ReturnType<typeof patchData>
export type Section={x:number;z:number;steps:number;distance:number;bed:Patch}

export function initialTerrain(){
  const tiles:Section[]=[]
  for(let j=-7;j<7;j++)for(let i=-8;i<8;i++){
    const x=i*size,z=j*size
    const d=tileDistance(x,z,0,18)
    const steps=subdivisions(d)
    tiles.push({x,z,steps,distance:d,bed:patchData(x,z,size,steps)})
  }
  // The perimeter stays at a fixed resolution, beyond the playable area.
  for(let j=-4;j<4;j++)for(let i=-4;i<4;i++){
    if(j>=-1&&j<1&&i>=-1&&i<1)continue
    const x=i*384,z=j*336,steps=j===-2&&Math.abs(i)<=1?88:44
    tiles.push({x,z,steps,distance:Infinity,bed:patchData(x,z,384,steps,336)})
  }
  return tiles
}
