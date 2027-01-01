import {random,TAU} from '../math.ts'

/** One volume carries the large, rising lobes and three smaller scales
 * of turbulence. Reconstruct in the weather worker, then move the bytes
 * straight into a GPU texture. X and Z repeat. The main body occupies a
 * single altitude range, with clear slices above and below. */
export const cloudSpan=2048,cloudHeight=392
export function cumulus(turbulence:{data:Uint8Array;width:number}){
  const n=128,m=64,dx=cloudSpan/n,dy=cloudHeight/m
  const pixels=new Uint8Array(4*n*m*n)
  const draw=random(143239)
  const old=turbulence.data,q=turbulence.width
  for(let k=0;k<n;k++)for(let j=0;j<m;j++)for(let i=0;i<n;i++){
    const p=(i+(j+k*m)*n)*4
    const t=((i%q)+(j%q+(k%q)*q)*q)*4
    pixels[p+1]=old[t]
    pixels[p+2]=old[t+2]
    pixels[p+3]=old[t+3]
  }
  // Rasterise a signed field around each pocket, including some empty
  // space for smooth erosion and for the bank to swell as rain sets in.
  function lobe(x:number,y:number,z:number,rx:number,ry:number,rz:number){
    const r=Math.min(rx,ry,rz)
    const blend=Math.max(24,.81*r)
    const pad=Math.sqrt(1+118/blend)
    const i0=Math.floor((x-pad*rx)/dx),i1=Math.ceil((x+pad*rx)/dx)
    const j0=Math.max(1,Math.floor((y-pad*ry)/dy)),j1=Math.min(m-1,Math.ceil((y+pad*ry)/dy))
    const k0=Math.floor((z-pad*rz)/dx),k1=Math.ceil((z+pad*rz)/dx)
    for(let k=k0;k<k1;k++){
      const row=1-(((k+.5)*dx-z)/rz)**2
      for(let j=j0;j<j1;j++){
        const d=row-(((j+.5)*dy-y)/ry)**2
        const base=(j+(k&(n-1))*m)*n
        for(let i=i0;i<i1;i++){
          const w=128+blend*(d-(((i+.5)*dx-x)/rx)**2)
          const a=(base+(i&(n-1)))*4
          if(w>pixels[a])pixels[a]=Math.min(255,w)
        }
      }
    }
  }
  for(let i=0;i<24;i++){
    const x=draw()*cloudSpan,z=draw()*cloudSpan
    const convection=draw()**1.61
    const span=55+93*draw()+95*convection
    const spread=span*(.57+.47*draw())
    const depth=39+62*convection
    const floor=depth*.736+17+11*draw()
    // A broad condensation base, then unevenly nested turrets. Avoid
    // drawing the same stack of little spheres around every summit.
    lobe(x,floor,z,span*1.496,depth,spread)
    const cells=Math.floor(3.4+5.9*draw())
    for(let j=0;j<cells;j++){
      const theta=TAU*(j*.618+draw()*.32)
      const off=.16+.96*draw()
      const a=x+Math.sin(theta)*span*off*1.341,b=z+Math.cos(theta)*spread*off
      const radius=span*(.247+.433*draw())
      const lift=(.42+draw()*.75)*(.569+.43*convection)
      const h=lift*(.41*depth+.61*radius)
      const middle=floor+.214*depth+.42*h
      lobe(a,middle,b,radius,h,radius*(.73+.431*draw()))
      for(let s=0;s<5;s++){
        const yaw=draw()*TAU
        const t=.33+.771*draw(),size=radius*(.227+.417*draw())
        const crown=middle+h*(.44+.517*draw())
        lobe(a+Math.sin(yaw)*t*radius+13,crown,b+Math.cos(yaw)*t*radius,size*1.196,size*.847,size)
      }
    }
  }
  return {data:pixels,width:n,height:m,depth:n}
}
