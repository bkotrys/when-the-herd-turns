import {airTable,elevation,lightRow,molecularPhase,aerosolPhase} from '../../src/render/scattering.ts'

// Curved, horizontally stratified atmosphere. All lengths are in km,
// extinction coefficients are per km. These are art parameters for the
// humid basin. This is not a reconstruction of a prehistoric atmosphere.
export const earth=6371,top=100
const ray=[.0058,.01353,.0331],mist=[.0108,.0114,.0124],ozone=[.00065,.00188,.000085]
const groundAlbedo=[.104,.137,.076],albedo=.904
const {lights}=airTable
const altitudes=85,columns=292
const altitude=i=>top*(i/(altitudes-1))**2
const horizon=h=>-Math.sqrt(h*(2*earth+h))/(earth+h)
const hRatio=h=>Math.sqrt(h/top)*(altitudes-1)
const exitDistance=(h,y)=>{
  const r=earth+h,b=r*y
  return Math.sqrt(b*b+(top-h)*(2*earth+h+top))-b
}

function depth(h,y,n,out){
  const path=exitDistance(h,y)
  const r=earth+h,b=r*y
  const dx=path/(n*n)
  let m=0,d=0,o=0
  for(let i=0;i<n;i++){
    const s=dx*(i*i+i+.5)
    const z=Math.max(0,Math.sqrt(r*r+s*(s+2*b))-earth)
    const ds=dx*(2*i+1)
    m+=ds*Math.exp(-z/8)
    d+=ds*Math.exp(-z/1.26)
    o+=ds*Math.max(0,1-Math.abs(z-25)/15)
  }
  for(let k=0;k<3;k++)out[k]=m*ray[k]+d*mist[k]+o*ozone[k]
  return out
}

function columnsToSpace(){
  const data=new Float64Array(altitudes*columns*3)
  for(let j=0;j<altitudes;j++){
    const h=altitude(j),low=horizon(h)
    for(let i=0;i<columns;i++){
      const y=low+(1-low)*(i/(columns-1))**2
      const k=(i+j*columns)*3
      depth(h,y,144,data.subarray(k,k+3))
    }
  }
  return data
}

function interpolate(data,cols,rows,u,v,out){
  const x=Math.min(cols-2,Math.floor(u)),y=Math.min(rows-2,Math.floor(v))
  const a=u-x,b=v-y
  const low=(x+cols*y)*3,high=low+cols*3
  for(let k=0;k<3;k++)
    out[k]=((1-a)*data[low+k]+a*data[low+k+3])*(1-b)+((1-a)*data[high+k]+a*data[high+k+3])*b
}

const columnsData=columnsToSpace()

export function sunlight(h,y,out=[0,0,0]){
  const low=horizon(h),f=Math.min(1,Math.max(0,(y-low)/.0093+.5))
  if(f===0){out.fill(0);return out}
  const angle=Math.sqrt(Math.max(0,(y-low)/(1-low)))
  interpolate(columnsData,columns,altitudes,(columns-1)*angle,hRatio(h),out)
  const reveal=f*f*(3-2*f)
  for(let k=0;k<3;k++)out[k]=Math.exp(-out[k])*reveal
  return out
}

export function reference(h,y){
  const a=depth(h,y,2048,[0,0,0])
  return a.map(x=>Math.exp(-x))
}

// Line integral to the top of the atmosphere or the first intersection
// with earth. The two phase functions are constant along this ray. Return
// their unweighted contributions separately to allow runtime evaluation.
export function integrate(h,viewY,sunY,mu,n,indirect){
  const r=earth+h,b=r*viewY
  const down=viewY<horizon(h)
  const path=down?-b-Math.sqrt(Math.max(0,b*b-h*(2*earth+h))):exitDistance(h,viewY)
  const molecular=[0,0,0],aerosol=[0,0,0],multiple=[0,0,0]
  const beam=[0,0,0],fill=[0,0,0],trans=[1,1,1],gain=[0,0,0]
  for(let i=0;i<n;i++){
    // Quadratic steps near the ground, reversing the sequence when a
    // high viewpoint looks down at the most optically dense layers.
    const j=down?n-1-i:i
    const ds=path*(2*j+1)/(n*n)
    const s=(j*j+j+.5)*path/(n*n)
    const d=down?path-s:s
    const radius=Math.sqrt(r*r+d*(d+2*b))
    const z=Math.max(0,radius-earth)
    const up=(r*sunY+d*mu)/radius
    sunlight(z,up,beam)
    if(indirect)interpolate(indirect,lights,altitudes,lightRow(up),hRatio(z),fill)
    const gas=Math.exp(-z/8),dust=Math.exp(-z/1.26)
    const layer=Math.max(0,1-Math.abs(z-25)/15)
    for(let k=0;k<3;k++){
      const m=gas*ray[k],a=dust*mist[k],s=m+a*albedo
      const sigma=m+a+layer*ozone[k]
      const attenuate=Math.exp(-sigma*ds)
      const length=trans[k]*(1-attenuate)/sigma
      molecular[k]+=length*m*beam[k]
      aerosol[k]+=length*a*albedo*beam[k]
      multiple[k]+=length*s*fill[k]
      gain[k]+=length*s
      trans[k]*=attenuate
    }
  }
  if(down){
    // Lambertian valley floor. Only encountered while building the
    // direction-averaged field for subsequent orders of scattering.
    const up=(r*sunY+path*mu)/earth
    sunlight(0,up,beam)
    for(let k=0;k<3;k++){
      multiple[k]+=trans[k]*groundAlbedo[k]*beam[k]*Math.max(0,up)/Math.PI
      gain[k]+=trans[k]*groundAlbedo[k]
    }
  }
  return {molecular,aerosol,multiple,gain,trans}
}

export function multipleScattering(){
  const data=new Float64Array(altitudes*lights*3)
  // Solid-angle quadrature around a point at height h. The narrow
  // forward lobe is sampled on both sides of the geometric horizon.
  const directions=16,sides=8
  for(let j=0;j<altitudes;j++){
    const h=altitude(j),low=horizon(h)
    for(let i=0;i<lights;i++){
      const s=elevation(i)
      const total=[0,0,0],feedback=[0,0,0]
      for(let a=0;a<directions;a++){
        const f=(2*a+1)/directions-1
        const span=f<0?1+low:1-low
        const y=low+span*f
        const weight=span/(directions*sides)
        for(let l=0;l<sides;l++){
          const mu=s*y+Math.sqrt((1-s*s)*(1-y*y))*Math.cos((l+.5)*Math.PI/sides)
          const light=integrate(h,y,s,mu,26)
          const m=molecularPhase(mu),d=aerosolPhase(mu)
          for(let k=0;k<3;k++){
            total[k]+=weight*(m*light.molecular[k]+d*light.aerosol[k]+light.multiple[k])
            feedback[k]+=weight*light.gain[k]
          }
        }
      }
      // Approximate higher orders by an isotropic source at this height.
      for(let k=0;k<3;k++)data[3*(i+j*lights)+k]=total[k]/(1-Math.min(.97,feedback[k]))
    }
  }
  return data
}
