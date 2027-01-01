import sharp from 'sharp'
import {readFile,writeFile} from 'node:fs/promises'
import {random,clamp,smooth} from '../../src/math.ts'
import {ground} from '../../src/terrain.ts'
import {tideWidth as width,tideHeight as height,tideDepth,mainland,stacks} from '../../src/render/tidelands.ts'
import {stackShape} from '../../src/render/stacks.ts'

const raw={width,height,channels:3},pixels=new Uint8Array(width*height*3).fill(255)
const file=await readFile('public/valley/stacks.bin')
const rock=stackShape(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength))

// Intersect the actual triangle mesh with still water. Store distance
// to the segments on both sides of the break so it works from any view,
// including through the opening in the stack.
function field({x,z,dx,dz},channel){
  let segments=0
  function mark(a,b){
    segments++
    const u=b.x-a.x,v=b.z-a.z
    const scale=1/Math.max(1e-12,u*u+v*v)
    const row=Math.max(0,Math.floor((Math.min(a.x,b.x)-x-tideDepth)/dx))
    const col=Math.max(0,Math.floor((Math.min(a.z,b.z)-z-tideDepth)/dz))
    const last=Math.min(height,Math.ceil((Math.max(a.x,b.x)-x+tideDepth)/dx))
    const end=Math.min(width,Math.ceil((Math.max(a.z,b.z)-z+tideDepth)/dz))
    for(let i=row;i<last;i++)for(let j=col;j<end;j++){
      const p=x+(i+.5)*dx-a.x,q=z+(j+.5)*dz-a.z
      const t=clamp((p*u+q*v)*scale)
      const dist=Math.sqrt((p-u*t)**2+(q-v*t)**2)
      const id=(i*width+j)*3+channel
      pixels[id]=Math.min(pixels[id],Math.round(255*dist/tideDepth))
    }
  }
  function triangle(a,b,c){
    if((a.y>0)===(b.y>0)&&(b.y>0)===(c.y>0))return
    const seam=[]
    for(const [a0,b0] of [[a,b],[b,c],[c,a]])if((a0.y>0)!==(b0.y>0)){
      const s=a0.y/(a0.y-b0.y)
      seam.push({x:a0.x+s*(b0.x-a0.x),z:a0.z+s*(b0.z-a0.z)})
    }
    mark(...seam)
  }
  if(channel===0){
    const row=z0=>Array.from({length:385},(_,i)=>{
      const x0=x-16+i/2
      return {x:x0,y:ground(x0,z0),z:z0}
    })
    let last=row(z-16)
    for(let k=1;k<=928;k++){
      const next=row(z-16+k/2)
      for(let j=0;j<last.length-1;j++){
        triangle(last[j],next[j],last[j+1])
        triangle(next[j+1],last[j+1],next[j])
      }
      last=next
    }
  }else{
    const p=rock.getAttribute('position'),index=rock.index.array
    const points=Array.from({length:p.count},(_,i)=>({x:p.getX(i),y:p.getY(i),z:p.getZ(i)}))
    for(let k=0;k<index.length;k+=3)triangle(points[index[k]],points[index[k+1]],points[index[k+2]])
  }
  if(segments<300)throw Error('Missing coast')
  console.log(channel?'stack':'main',segments,'segments')
}
field(mainland,0)
field(stacks,1)

// Two membranes with different scales. Nearest cells govern open pockets,
// while a band at the Voronoi boundary collects smaller bubbles.
function foam(n,seed){
  const draw=random(seed),m=3*n,w=width-2,h=height-2
  const cells=Array.from({length:n*m},()=>[.054+.892*draw(),.054+.892*draw(),draw()])
  return (u,v)=>{
    const x=(u-1)*m/w,y=(v-1)*n/h,i=Math.floor(x),j=Math.floor(y)
    let first=9,second=9,amount=0
    for(let b=j-1;b<=j+1;b++)for(let a=i-1;a<=i+1;a++){
      const [px,py,weight]=cells[(a+m)%m+((b+n)%n)*m]
      const d=(px+a-x)**2+(py+b-y)**2
      if(d<first){second=first;first=d;amount=weight}
      else if(d<second)second=d
    }
    const edge=Math.sqrt(second)-Math.sqrt(first)
    const rim=1-smooth(.021,.219,edge)
    const air=smooth(.427,.612,Math.sqrt(first))
    return clamp((.53+.47*amount)*(rim+.5*air)+.19*amount)
  }
}
const large=foam(14,32904),small=foam(37,31561),draw=random(84)
for(let i=0;i<height-2;i++)for(let j=0;j<width-2;j++){
  const x=j+1,y=i+1
  const panel=large(x,y),pearls=small(x,y)
  const film=.58*panel+.34*pearls+.127*draw()-.033
  pixels[(x+y*width)*3+2]=Math.round(255*clamp(film))
}
for(let i=0;i<height;i++)for(let j=0;j<width;j++){
  const x=1+(j+width-3)%(width-2),y=1+(i+height-3)%(height-2)
  if(i!==y||j!==x)pixels[(j+i*width)*3+2]=pixels[(x+y*width)*3+2]
}
const path='public/valley/foam.webp'
const bytes=await sharp(pixels,{raw}).webp({lossless:true,effort:6}).toBuffer()
if(process.argv.includes('--check')){
  if(!(await readFile(path)).equals(bytes))throw Error('Surf does not match coastline')
}else await writeFile(path,bytes)
console.log(width+' by '+height+' coast and membranes, '+bytes.length+' bytes')
