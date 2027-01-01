import {clamp,mix,noise,smooth} from '../math.ts'
import {fallsX,ground,riverZ,volcano} from '../terrain.ts'
import {archipelago,backbone} from './divide.ts'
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

export function beyond(x:number,z:number){
  // The foot of the range starts outside the bank, the observer's flight
  // envelope and the cross-valley paths used for navigation.
  const extent=Math.max(Math.abs(z)-269,-x-325,x-343)
  if(extent<=0)return ground(x,z)
  const blend=smooth(0,55,extent)
  const edge=blend<1?ground(x,z):0
  const shoulder=noise(x*.0069,z*.0076,311)
  const fold=noise(x*.023,z*.019,156)
  const u=x+18*shoulder+4*fold
  const v=z+19*noise(z*.0071,x*.0088,109)+5*noise(x*.023,z*.03,74)
  const sea=smooth(224,286,u)
  const dx=x-volcano.x,dz=z-volcano.z
  const d2=dx*dx+dz*dz
  if(sea===1&&d2>340*340&&x>417)return mix(edge,archipelago(x,z,-15+7*shoulder+fold),blend)
  // Two sets of cuts run through the rim. The outer wall is eroded
  // across the bedding, exposing notches between neighbouring spurs.
  const crest=1-Math.abs(noise(u*.0131+v*.0041,v*.0091,967))
  const fin=1-Math.abs(noise(u*.037+v*.017,v*.017-u*.022,372))
  const grit=noise(u*.118,v*.124,81)
  const ledges=5.1*fin**3+3.3*grit+13*crest**3
  const block=noise(u*.0058,v*.0062,652)
  const wall=Math.max(Math.abs(v)-238,-u-281)
  const relief=46+26*block+24*shoulder+32*crest*crest+14*fold
  const cleft=1-.731*smooth(126,305,-z)*(1-smooth(57,223,Math.abs(u+.19*v)))
  const apron=smooth(8,81,wall)*(1-smooth(89,303,wall))
  const inner=12+(relief*apron+15*block)*cleft+ledges
  const distant=smooth(138,346,wall)*(1-smooth(620,976,wall))
  const pass=smooth(142,416,-v)*smooth(-277,-34,u)
  const outer=11+distant*(74+52*block+32*shoulder+32*crest**2+14*fin**2)*(1-.84*pass)+ledges
  const rim=mix(Math.max(inner,outer),-15+7*shoulder+fold,sea)
  return mix(edge,backbone(x,z,rim),blend)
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
    const dx=h[m-1]-h[m+1],dz=(h[m-length]-h[m+length])*step/stride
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

// The outer terrain never changes level. At a shared edge every even
// vertex is common to both tessellations. Set intervening heights AND
// normals on the same line, including on the back of a steep skyline.
function stitch(a:Section,b:Section,across:boolean){
  if(a.steps===b.steps)return
  const fine=a.steps>b.steps?a:b,coarse=fine===a?b:a
  const n=fine.steps,m=coarse.steps
  const ratio=n/m
  const top=fine.bed,low=coarse.bed
  const offset=(last:boolean,size:number)=>last?size*(across?1:size+1):0
  const start=offset(fine===a,n),from=offset(coarse===a,m)
  const stride=across?n+1:1,step=across?m+1:1
  const side=across?(fine===a?1:3):(fine===a?2:0)
  for(let i=0;i<=n;i++){
    const t=i/ratio,s=Math.min(m-1,Math.floor(t))
    const left=from+s*step,right=left+step
    const index=start+i*stride
    const skirt=(n+1)**2+side*(n+1)+(side<2?i:n-i)
    const height=mix(low.pos[3*left+1],low.pos[3*right+1],t-s)
    top.pos[3*skirt+1]+=height-top.pos[3*index+1]
    top.pos[3*index+1]=height
    for(let k=0;k<3;k++){
      const v=mix(low.normal[left*3+k],low.normal[right*3+k],t-s)
      top.normal[index*3+k]=v
      top.normal[skirt*3+k]=v
    }
  }
}

export function initialTerrain(){
  const tiles:Section[]=[]
  for(let j=-7;j<7;j++)for(let i=-8;i<8;i++){
    const x=i*size,z=j*size
    const d=tileDistance(x,z,0,18)
    const steps=subdivisions(d)
    tiles.push({x,z,steps,distance:d,bed:patchData(x,z,size,steps)})
  }
  // The perimeter stays at a fixed resolution, beyond the playable area.
  const outer=new Map<number,Section>()
  for(let j=-4;j<4;j++)for(let i=-4;i<4;i++){
    if(j>=-1&&j<1&&i>=-1&&i<1)continue
    const x=i*384,z=j*336
    const band=Math.max(Math.abs(i+.5),Math.abs(j+.5))
    const interior=i<1
    const range=interior&&band<3
    const cone=j===-2&&(i===-1||i===0)
    const steps=cone&&i===0?192:range||band<2?96:band<3?48:24
    const tile={x,z,steps,distance:Infinity,bed:patchData(x,z,384,steps,336)}
    const key=j*10+i
    const left=outer.get(key-1),above=outer.get(key-10)
    if(left)stitch(left,tile,true)
    if(above)stitch(above,tile,false)
    outer.set(key,tile)
    tiles.push(tile)
  }
  return tiles
}
