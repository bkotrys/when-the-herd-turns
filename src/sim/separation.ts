import type {Animal} from './animal.ts'
import {body,type Volume} from './anatomy.ts'
import {fallen} from './fallen.ts'
import {clamp,smooth} from '../math.ts'

interface Contact {
  sections:Volume[]
  left:number
  forward:number
  side:number
  other:number
}

const shapes:Contact[]=[]
const candidates:number[]=[]

function offset(a:Animal,p:Contact,x:number,z:number){
  a.x+=x
  a.z+=z
  p.left-=Math.hypot(x,z)
  for(const s of p.sections){s.x+=x;s.z+=z}
  a.displaced=true
}

// The dorsal rim stays high when a Triceratops tucks the beak. Without the
// rim the entire head can slide between a predator's legs and sternum.
function outline(a:Animal,into:Volume[]){
  body(a,into,true)
  if(a.kind==='trike'&&(a.action==='brace'||a.action==='charge')){
    const rim=into[3]
    rim.y+=.49*a.size
    rim.core=.904*a.size
  }
  if(a.kind==='rex'){
    const chest=into[3]
    chest.y-=.53*a.size
    chest.core+=.158*a.size
    // The full head envelope still receives horn hits. During closure
    // the jaws straddle the skin. Put the solid support at the hinge,
    // otherwise the tip can shove a shoulder away a frame before impact.
    if(a.bitePlant){
      const t=a.progress
      const close=smooth(.278,.406,t)*(1-smooth(.644,.913,t))*a.size*a.bitePlant
      const hinge=into[5]
      hinge.x-=Math.sin(a.yaw)*.989*close
      hinge.z-=Math.cos(a.yaw)*.989*close
      hinge.y+=.466*close
    }
  }
}

function resist(a:Animal,p:Contact,b:Animal,x:number,z:number){
  const s=Math.sin(a.yaw),c=Math.cos(a.yaw)
  const into=-x*s-z*c
  const forward=into*Math.sign(a.speed)
  if(forward<=p.forward)return
  p.forward=forward
  const flank=x*c-z*s
  // Prefer the nearer exit. For perfectly head-on collisions both animals
  // turn the same way relative to their own heading and pass one another.
  const bias=(a.x-b.x)*c-(a.z-b.z)*s
  p.side=Math.sign(Math.abs(bias)>.13*a.radius?bias:Math.abs(flank)>.1?flank:1)
  p.other=b.id
}

// On a given horizontal ray, each pair of sections forbids one interval.
// Find the first distance outside their union. A single section normally
// resolves the contact. At a concave seam (e.g. shoulder against the space
// between two legs) moving directly away from one can push into the next.
const directions=Array.from({length:24},(_,i)=>[Math.cos(i*Math.PI/12),Math.sin(i*Math.PI/12)])
const dx:number[]=[],dz:number[]=[],depth:number[]=[]
function exitDistance(nx:number,nz:number,n:number,t:number,best:number){
  let clear=false
  while(!clear){
    clear=true
    for(let i=0;i<n;i++){
      const dot=dx[i]*nx+dz[i]*nz
      if(t*(t+2*dot)>=depth[i]-1e-10)continue
      t=Math.sqrt(dot*dot+depth[i])-dot
      if(t>=best)return best
      clear=false
    }
  }
  return t
}

function project(a:Animal,b:Animal,p:Contact,q:Contact){
  let gap=0,nx=0,nz=0,n=0
  // Include the planted foot width against low resting bodies. Let an
  // elevated skull or a flyer clear them without hitting an upright wall.
  const extra=a.landed?b.radius*.27:b.landed?a.radius*.27:0
  for(const ca of p.sections)for(const cb of q.sections){
    const r=ca.core+cb.core+extra
    const dy=ca.y-cb.y
    if(Math.abs(dy)>=r)continue
    const x=ca.x-cb.x,z=ca.z-cb.z
    const d2=x*x+z*z
    const max=r*r-dy*dy
    dx[n]=x;dz[n]=z;depth[n++]=max-d2
    if(d2>=max)continue
    const d=Math.sqrt(d2)
    const penetration=Math.sqrt(max)-d
    if(penetration<=gap)continue
    gap=penetration
    if(d>.001){nx=x/d;nz=z/d}
    else {nx=Math.cos(a.yaw);nz=-Math.sin(a.yaw)}
  }
  if(gap<=0)return false
  let best=exitDistance(nx,nz,n,gap,Infinity)
  if(best>gap+.0003){
    for(const [x,z] of directions){
      const u=exitDistance(x,z,n,0,best)
      if(u<best){best=u;nx=x;nz=z}
    }
    gap=best
  }
  if(a.alive)resist(a,p,b,nx,nz)
  if(b.alive)resist(b,q,a,-nx,-nz)
  const ma=a.mass*(a.action==='brace'?4:1),mb=b.mass*(b.action==='brace'?4:1)
  const total=Math.min(gap+.0003,p.left+q.left)
  if(total<.00001)return false
  const da=clamp(total*mb/(ma+mb),Math.max(0,total-q.left),p.left)
  const db=total-da
  if(da>0)offset(a,p,nx*da,nz*da)
  if(db>0)offset(b,q,-nx*db,-nz*db)
  return true
}

/** Iterate contacts in both directions. Each animal gets a single distance
 * budget per tick regardless of how many neighbours press against it.
 * Scratch storage is indexed by the live array, independently of animal IDs. */
export function separate(animals:Animal[],dt:number){
  candidates.length=0
  for(let i=0;i<animals.length;i++){
    const a=animals[i]
    a.displaced=false
    if(!a.alive&&(a.action!=='die'||a.retired))continue
    const p=shapes[i]??(shapes[i]={sections:[],left:0,forward:0,side:0,other:-1})
    if(a.alive||!a.landed)outline(a,p.sections)
    else fallen(a,p.sections)
    p.left=a.alive?dt*clamp(a.species.run+2,5,12):0
    p.forward=0
    p.other=-1
    for(let j=0;j<i;j++){
      const b=animals[j]
      if(!b.alive&&(b.action!=='die'||b.retired||!a.alive))continue
      const range=a.species.muzzle*a.size+b.species.muzzle*b.size+1.6
      if(Math.abs(a.x-b.x)>range||Math.abs(a.z-b.z)>range||a.y>b.eye+1||b.y>a.eye+1)continue
      candidates.push(i,j)
    }
  }
  for(let pass=0;pass<4;pass++){
    let corrected=false
    for(let k=0;k<candidates.length;k+=2){
      const offset=pass%2?candidates.length-2-k:k
      const i=candidates[offset],j=candidates[offset+1]
      if(project(animals[i],animals[j],shapes[i],shapes[j]))corrected=true
    }
    if(!corrected)break
  }
  for(let i=0;i<animals.length;i++){
    const a=animals[i]
    if(!a.alive)continue
    const p=shapes[i]
    // Preserve speed tangential to a body. Matching a neighbour's speed
    // should not stop the gait of an entire column of moving animals.
    if(p.forward>.19){
      a.collision=.095
      const progress=((a.x-a.prevX)*Math.sin(a.yaw)+(a.z-a.prevZ)*Math.cos(a.yaw))/dt
      const free=clamp(progress/Math.sign(a.speed),0,Math.abs(a.speed))
      a.speed-=Math.sign(a.speed)*(Math.abs(a.speed)-free)*smooth(.19,.89,p.forward)
    }
    if(p.forward>.35&&a.speed>=0&&!a.air){
      if(a.pressure<=0||a.blockedBy!==p.other){
        a.passSide=p.side
        a.blockedBy=p.other
      }
      a.pressure=Math.min(.49,a.pressure+dt)
    }else{
      a.pressure=a.speed<0?0:Math.max(0,a.pressure-dt*1.41)
    }
  }
}
