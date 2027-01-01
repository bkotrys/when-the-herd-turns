import { BufferAttribute, type BufferGeometry } from 'three'
import { clamp, mix } from '../math.ts'

/** Neighbourhood light within one crown. The valley irradiance volume has
 * metre-scale cells, so it cannot resolve openings within a single limb.
 * Integrate projected area in a much finer, tree-local grid. Accumulate
 * from the detailed mesh once in the grove worker. All three versions of
 * the tree sample that same field, independent of the camera and wind. */
export function crownLight(tiers:BufferGeometry[]){
  const high=tiers[0],p=high.attributes.position.array
  const indices=high.index!.array
  const step=.54,scale=1/step
  high.computeBoundingBox()
  const {min,max}=high.boundingBox!
  const nx=Math.ceil((max.x-min.x)*scale)+5
  const ny=Math.ceil((max.y-min.y)*scale)+5
  const nz=Math.ceil((max.z-min.z)*scale)+5
  const area=nx*nz,size=area*ny
  const density=new Float32Array(size)
  const light=new Float32Array(size).fill(1)
  const x0=2-min.x*scale,y0=2-min.y*scale,z0=2-min.z*scale
  // The finest mesh is folded into narrow strips. Area, rather than a
  // count of vertices, preserves the weight of an unsplit shaded frond.
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3
    const dx=p[b]-p[a],dy=p[b+1]-p[a+1],dz=p[b+2]-p[a+2]
    const ex=p[c]-p[a],ey=p[c+1]-p[a+1],ez=p[c+2]-p[a+2]
    const u=dy*ez-dz*ey,v=dz*ex-dx*ez,w=dx*ey-dy*ex
    const x=Math.round(x0+scale*(p[a]+(dx+ex)/3))
    const y=Math.round(y0+scale*(p[a+1]+(dy+ey)/3))
    const z=Math.round(z0+scale*(p[a+2]+(dz+ez)/3))
    // Effective needle coverage times the mean cosine of a randomly
    // oriented blade. Horizontal sprays obscure more of the upper sky.
    density[x+nx*z+area*y]+=(.068*Math.sqrt(u*u+v*v+w*w)+.044*Math.abs(v))*scale*scale
  }
  // Diffuse the upper lobe as it descends. Light travelling almost
  // horizontally penetrates between the layers of an umbrella crown.
  const thru=new Float32Array(size).fill(1)
  for(let y=ny-2;y>=1;y--)for(let z=1;z<nz-1;z++)for(let x=1;x<nx-1;x++){
    const i=x+nx*z+area*y
    const spread=(thru[i-1+area]+thru[i+1+area]+thru[i-nx+area]+thru[i+nx+area])*.19
    const sky=thru[i+area]*.24+spread
    const sides=(density[i-1]+density[i+1]+density[i-nx]+density[i+nx])*.25
    const pass=1/(1+.58*density[i]+.42*sides)
    thru[i]=(.887*sky+.113)*pass
    light[i]=(.743*sky+.257/(1+sides))*(.84+.16*pass)
  }
  for(const g of tiers){
    const {position,color}=g.attributes
    const c=color.array,q=position.array
    const out=new Float32Array(position.count*4)
    for(let i=0;i<position.count;i++){
      const j=i*3
      const x=clamp(x0+scale*q[j],0,nx-1.001)
      const y=clamp(y0+scale*q[j+1],0,ny-1.001)
      const z=clamp(z0+scale*q[j+2],0,nz-1.001)
      const k=Math.floor(x)+nx*Math.floor(z)+area*Math.floor(y)
      const u=x%1,v=y%1,w=z%1
      const a=mix(light[k],light[k+1],u)
      const b=mix(light[k+nx],light[k+nx+1],u)
      const d=mix(light[k+area],light[k+area+1],u)
      const e=mix(light[k+area+nx],light[k+area+nx+1],u)
      const access=mix(mix(a,b,w),mix(d,e,w),v)
      out[i*4]=c[j]
      out[i*4+1]=c[j+1]
      out[i*4+2]=c[j+2]
      out[i*4+3]=access
    }
    g.setAttribute('color',new BufferAttribute(out,4))
  }
}
