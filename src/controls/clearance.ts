import type { Vector3 } from 'three'
import { clamp, mix, smooth, sq } from '../math.ts'
import { ground } from '../terrain.ts'
import type { World } from '../sim/world.ts'
import type { Animal } from '../sim/animal.ts'
import type { Rig } from '../render/pose.ts'

interface Section {
  owner:number
  x:number
  y:number
  z:number
  r:number
}

/** Camera clearance uses the actual posed skeleton, including a turned
 * head and a sweeping tail. Contact volumes for damage stay in simulation. */
export class Bodies {
  shells:Section[]=[]
  count=0
  private add(owner:number,x:number,y:number,z:number,r:number){
    const s=this.shells[this.count++]??={owner,x,y,z,r}
    s.x=x
    s.y=y
    s.z=z
    s.owner=owner
    s.r=r
  }
  update(rigs:Rig[],at:Vector3,to:Vector3,reach:number){
    this.count=0
    for(const rig of rigs){
      if(!rig.root.visible)continue
      const a=rig.animal
      const d=(a.kind==='brachio'?13:a.kind==='rex'||a.kind==='spino'?10:6)+.83
      if(rig.root.position.distanceToSquared(at)>sq(d+3)&&rig.root.position.distanceToSquared(to)>sq(d+reach))continue
      const r=a.radius,id=a.id
      const bone=(joint:string,width:number,low=0)=>{
        const m=rig.bones.get(joint)?.matrixWorld.elements
        if(m)this.add(id,m[12],m[13]-r*low,m[14],r*width)
      }
      bone('Hips',1,.253)
      bone('Spine1',1.112,.313)
      bone('Chest',1.043,.31)
      bone('Neck1',.781,.093)
      bone('Head',a.kind==='trike'?.948:.643)
      bone('Jaw_End',.371)
      bone('Head_End',.41)
      // Broad skull roofs and the space between the two hinge points move
      // rapidly as a predator drops its head. Cover the whole upper jaw.
      const along=(start:string,end:string,t:number,width:number,up=0)=>{
        const x=rig.bones.get(start)?.matrixWorld.elements
        const y=rig.bones.get(end)?.matrixWorld.elements
        if(!x||!y)return
        this.add(id,x[12]+(y[12]-x[12])*t,x[13]+(y[13]-x[13])*t+r*up,x[14]+(y[14]-x[14])*t,r*width)
      }
      if(a.kind==='rex'||a.kind==='spino'){
        bone('Neck2',.787)
        bone('Neck3',.719)
        along('Head','Head_End',.44,.631,.077)
        along('Head','Head_End',.785,.52,.109)
        along('Jaw','Jaw_End',.536,.42,-.08)
        along('Hips','Tail1',.47,1.08,-.212)
        along('Spine1','Chest',.512,1.15,-.294)
        // The large chest sphere hangs below the spine. During a bite
        // the raised mantle sweeps past a camera descending to the calf.
        along('Chest','Neck1',.29,.87,.143)
      }
      if(a.kind==='anky'){
        bone('Tail_End',.514)
        bone('Tail5',.41)
        along('Neck2','Head',.58,.71)
      }
      if(a.kind==='spino'||a.kind==='stego'){
        for(const name of ['Hips','Spine1','Spine2','Chest']){
          bone(name,.933,-.749)
          bone(name,.809,-(a.kind==='spino'?1.631:1.07))
        }
        if(a.kind==='stego')bone('Tail_End',.72)
      }
      if(a.kind==='para'){
        bone('Neck3',.486)
        along('Head','Neck2',.69,.374,1.52)
      }
      if(a.kind==='raptor'){
        bone('Neck2',.621)
        bone('Neck3',.592)
      }
      if(a.kind==='trike'){
        bone('Neck2',1.198,-.341)
        along('Neck2','Head',.41,.907,.786)
        along('Head','Head_End',.55,.63)
      }
      if(a.kind==='brachio'){
        bone('Neck2',.476)
        bone('Neck3',.438)
        bone('Neck4',.399)
        bone('Neck5',.33)
      }
      if(a.kind==='ptera'){
        for(const s of ['Left','Right']){
          bone(s+'WingUpper',.71)
          bone(s+'WingFore',.53)
        }
      }else{
        bone('Tail1',.831,.081)
        bone('Tail2',.619)
        bone('Tail3',.424)
        bone('Tail4',.301)
        bone('Tail5',.215)
        bone('Tail_End',.092)
        if(a.radius<.42)continue
        for(const s of ['Left','Right']){
          bone(s+'Shin',.546)
          bone(s+'Hock',.417)
          bone(s+'Foot',.414)
          if(a.kind!=='rex'){
            bone(s+'ArmLower',.452)
            bone(s+'Wrist',.336)
          }
        }
      }
    }
  }

  /** Height needed for a clear, inclined line from the shoulder to the
   * tracking camera. A crossing body can cover the whole frame even when
   * the camera itself is well outside it. Use the upper tangent of each
   * projected section, with a soft approach on both sides of the ray. */
  crossingRise(from:Vector3,to:Vector3,subject:number){
    const dx=to.x-from.x,dz=to.z-from.z,length=Math.hypot(dx,dz)
    if(length<.45)return 0
    const headingX=dx/length,headingZ=dz/length
    const height=to.y-from.y
    const limit=Math.min(5.36,length*.714)
    let lift=0
    for(let i=0;i<this.count;i++){
      const b=this.shells[i]
      if(b.owner===subject||b.r<.137)continue
      const x=b.x-from.x,z=b.z-from.z
      const along=x*headingX+z*headingZ
      const r=b.r+.247+Math.min(.26,.044*length)
      const soft=.563+.38*r
      if(along<.097*length||along>length+r+soft)continue
      const across=Math.abs(x*headingZ-z*headingX)
      if(across>=r+soft)continue
      const t=clamp(along/length)
      const y=b.y-from.y
      const gap=y-t*height
      if(gap< -r*1.65||gap>r+soft)continue
      const edge=1-smooth(r*.747,r+soft,across)
      const scope=smooth(.103,.322,t)*(1-smooth(length+r*.16,length+r+soft,along))
      // The tip of a sweeping tail should not pull the whole camera up
      // after the heaviest part of the animal has already passed.
      const girth=smooth(.11,.346,b.r)
      const fraction=scope*edge*girth*(1-smooth(.62*r,r+soft,gap))
      const reach=Math.min(length,along)
      const aperture=Math.sqrt(Math.max(.0,r*r-sq(Math.min(.816*r,across))))
      const angle=Math.atan2(y,reach)+Math.asin(Math.min(.986,aperture/Math.hypot(reach,y)))
      const tangent=length*Math.tan(clamp(angle,-1.34,1.34))
      lift=Math.max(lift,fraction*clamp(tangent-height,0,limit))
    }
    return lift
  }

  arm(from:Vector3,to:Vector3,subject:number){
    const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z
    const l2=dx*dx+dy*dy+dz*dz
    if(l2<.001)return 1
    let clear=1
    for(let i=0;i<this.count;i++){
      const b=this.shells[i]
      if(b.owner===subject)continue
      const x=b.x-from.x,y=b.y-from.y,z=b.z-from.z
      const t=(dx*x+dy*y+dz*z)/l2
      if(t<.03)continue
      const r=b.r+.222
      const distance2=sq(x-t*dx)+sq(y-t*dy)+sq(z-t*dz)
      if(distance2>sq(r+.618))continue
      // Anticipate a tangential intersection, then retreat only enough to
      // clear the front surface. A thin tail need not push past the subject.
      // A horn or a swinging tail passing through the far end of the
      // sightline is a natural occluder. Move when it approaches the lens.
      const distanceFromLens=Math.sqrt(distance2+sq(1-t)*l2)
      const close=1-smooth(r+.23,r+1.89,distanceFromLens)
      const influence=close*(1-smooth(r,r+.618,Math.sqrt(distance2)))
      const entry=t-Math.sqrt(Math.max(0,r*r-distance2)/l2)
      const inner=clamp(entry-.03,.132,1)
      clear=Math.min(clear,1-influence*(1-inner))
    }
    return clear
  }

  headroom(p:Vector3){
    let ceiling=p.y
    for(let i=0;i<this.count;i++){
      const b=this.shells[i],r=b.r+.193
      const d2=sq(p.x-b.x)+sq(p.z-b.z)
      if(d2>=sq(r)||p.y<b.y-r*1.117||p.y>b.y+r)continue
      ceiling=Math.max(ceiling,b.y+Math.sqrt(r*r-d2))
    }
    return ceiling-p.y
  }

  displace(p:Vector3,exclude:number,leaving:number){
    for(let pass=0;pass<3;pass++){
      let total=0
      for(let i=0;i<this.count;i++){
        const s=this.shells[i]
        if(s.owner===exclude||s.owner===leaving)continue
        const dx=p.x-s.x,dy=p.y-s.y,dz=p.z-s.z
        const r=s.r+.173
        const d2=dx*dx+dy*dy+dz*dz
        if(d2>=r*r)continue
        const d=Math.sqrt(d2)
        const q=(r-d)/Math.max(.00001,d)
        p.x+=dx*q
        p.y+=d<.00001?r:dy*q
        p.z+=dz*q
        total+=r-d
      }
      if(total<.008)break
    }
  }
}

/** A padded cylindrical sweep from the shoulder to the lens. A binary
 * line test against a trunk shortens the boom by several metres in a
 * single frame as the animal turns. Here the outer shell has a smooth
 * falloff. The final camera position still tests the hard inner trunk. */
export function boom(w:World,from:Vector3,to:Vector3,watching:boolean){
  const dx=to.x-from.x,dz=to.z-from.z,n=dx*dx+dz*dz
  if(n<.002)return 1
  const length=Math.sqrt(n)
  const buffer=clamp(length*(watching?.161:.079),.29,1.78)
  let clear=1
  w.habitat.solid.near(from.x+.5*dx,from.z+.5*dz,length*.5+4.4+buffer,ob=>{
    const t=clamp(((ob.x-from.x)*dx+(ob.z-from.z)*dz)/n)
    const y=mix(from.y,to.y,t)
    const dy=y-ob.y
    if(dy< -1||dy>ob.height+buffer)return
    const crown=ob.type==='cypress'||ob.type==='conifer'?Math.max(ob.r,Math.min(3,ob.height*.113)):ob.r
    const r=mix(ob.r,crown,smooth(.65,.8,dy/ob.height))+.22
    const d=Math.hypot(ob.x-from.x-dx*t,ob.z-from.z-dz*t)
    if(d>r+buffer)return
    const top=from.y>ob.y+ob.height+.035?
      smooth(ob.height-Math.min(.45,buffer*.54),ob.height+.058,dy):
      smooth(ob.height,ob.height+buffer,dy)
    const fade=(1-smooth(r,r+buffer,d))*(1-top)
    // Let a nearby branch pass across a tracking shot. Only shorten
    // aggressively when the lens itself is approaching the obstacle.
    const influence=watching?mix(.24,1,smooth(.31,.77,t)):1
    clear=Math.min(clear,mix(1,clamp(t-(r+.081)/length,.08,1),fade*influence))
  })
  const steps=Math.ceil(length/.98)
  for(let i=1;i<steps;i++){
    const t=i/steps
    const h=mix(from.y,to.y,t)-ground(from.x+dx*t,from.z+dz*t)
    if(h<.2+buffer*.54)clear=Math.min(clear,mix(Math.max(.08,t-.08),1,smooth(.2,.2+buffer*.54,h)))
  }
  return clear
}

/** Choose a clear flank once when the observer requests tracking.
 * Prefer an unbroken view of the head, also a short way into the stride.
 * Do not change sides mid-shot or override a subsequent manual orbit. */
export function vantage(w:World,a:Animal){
  const [rise,dist]=a.species.camera
  const size=Math.max(.31,a.size)
  const length=Math.max(dist*(a.air?1.38:1)*.936,(a.species.tail+a.species.muzzle)*.733)*size*1.158
  const initial=a.kind==='ptera'?.74:1.215
  const eye=a.at(a.species.skull,a.species.eye),chest=a.at(0,a.species.chest)
  let best=Infinity,chosen=initial
  for(const bias of [initial,-initial,initial-.44,-initial+.44,initial+.45,-initial-.45]){
    const yaw=a.yaw+bias
    const spot={x:a.x-Math.sin(yaw)*length,z:a.z-Math.cos(yaw)*length}
    const floor=ground(spot.x,spot.z)
    const high=Math.max(floor+.47,a.y+rise*size-length*.155)
    const pad=Math.min(1.02,.16+.71*a.radius)
    let score=Math.abs(Math.abs(bias)-initial)+Number(bias<0)*.043
    for(const t of [0,.54]){
      const x=Math.sin(a.yaw)*t*a.speed,z=Math.cos(a.yaw)*t*a.speed
      const origin={x:spot.x+x,z:spot.z+z}
      const blocked=(target:typeof eye,padding:number)=>w.habitat.blocked(origin,high,{x:target.x+x,z:target.z+z},target.y,padding)
      const weight=t===0?1:.64
      if(blocked(eye,pad))score+=weight*2.7
      if(blocked(chest,pad))score+=weight*1.6
      if(blocked(eye,.085))score+=weight*3
      if(blocked(chest,.085))score+=weight*1.8
    }
    if(score<best){best=score;chosen=bias}
    if(best===0)break
  }
  return chosen
}
