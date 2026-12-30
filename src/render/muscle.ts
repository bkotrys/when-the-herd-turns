import * as T from 'three'
import {clamp,mix,smooth,sq} from '../math.ts'
import {gaitTracks,support} from '../sim/gait.ts'
import type {Animal} from '../sim/animal.ts'

/** In bind space the hip and knee are the two ends of the extensor mass.
 * Add the same displacement on both sides of any UV seam. The first target
 * is one inhalation, followed by a target for each weight-bearing limb. */
function prepare(body:T.SkinnedMesh,a:Animal){
  const g=body.geometry
  const p=g.attributes.position
  const s=body.skeleton
  const rest=(name:string)=>{
    const i=s.bones.findIndex(b=>b.name===name)
    return new T.Vector3().setFromMatrixPosition(s.boneInverses[i].clone().invert())
  }
  const r=a.species.radius
  const forms:T.BufferAttribute[]=[]
  const normals:T.BufferAttribute[]=[]
  const n=g.attributes.normal
  const shape=(name:string)=>{
    const d=new T.BufferAttribute(new Float32Array(p.count*3),3)
    const dn=new T.BufferAttribute(new Int16Array(p.count*3),3,true)
    d.name=dn.name=name
    forms.push(d)
    normals.push(dn)
    return {d,dn}
  }
  // Transport the authored smooth normal with the local deformation
  // gradient. Using the triangle index here would split the UV islands.
  // All probes happen once in bind space. During play the renderer
  // interpolates normal and position with the same respiratory weights.
  const h=.001*r,point=new T.Vector3(),delta=new T.Vector3()
  const normal=new T.Vector3(),tangent=new T.Vector3(),bitangent=new T.Vector3()
  const probe=new T.Vector3(),along=new T.Vector3(),across=new T.Vector3()
  type Move=(p:T.Vector3,d:T.Vector3)=>void
  const gradient=(basis:T.Vector3,result:T.Vector3,warp:Move)=>{
    probe.copy(point).addScaledVector(basis,h)
    result.setScalar(0)
    warp(probe,result)
    result.sub(delta).addScaledVector(basis,h)
  }
  const sample=(warp:Move,left:ReturnType<typeof shape>,right=left)=>{
    for(let i=0;i<p.count;i++){
      point.fromBufferAttribute(p,i)
      delta.setScalar(0)
      warp(point,delta)
      if(delta.lengthSq()===0)continue
      const {d,dn}=point.x>0?left:right
      d.setXYZ(i,delta.x,delta.y,delta.z)
      normal.fromBufferAttribute(n,i)
      if(Math.abs(normal.y)>.9)tangent.set(0,0,1)
      else tangent.set(0,1,0)
      tangent.cross(normal).normalize()
      bitangent.crossVectors(normal,tangent)
      gradient(tangent,along,warp)
      gradient(bitangent,across,warp)
      probe.crossVectors(along,across).normalize().sub(normal)
      dn.setXYZ(i,probe.x,probe.y,probe.z)
    }
  }
  const ribs=shape('Ribs')
  const hip=rest('Hips'),chest=rest('Chest')
  const center=hip.clone().lerp(chest,.61)
  const length=chest.z-hip.z
  const chestY=center.y-.17*r
  const low=Math.max(.31*r,.326*hip.y)
  const rigid=a.kind==='anky'?.41:a.kind==='stego'?.72:1
  sample(({x,y,z},d)=>{
    if(y<low||z<hip.z||z>chest.z+.16*r)return
    const stretch=(z-hip.z)/(length+.16*r)
    const belly=(y-chestY)/r
    const ring=sq(Math.sin(Math.PI*stretch))*Math.exp(-sq(belly*.85))*
      smooth(low,low+.612*r,y)*(1-smooth(.39,1.08,belly))
    // The skin between the last two ribs slides against the hip.
    const tuck=.19*Math.cos(21.3*stretch+belly*1.63)*smooth(-1.1,.14,belly)
    const pressure=ring*rigid
    d.set(x*(.043+tuck*.049)*pressure,r*(.016*belly-.018)*pressure,
      r*(.013+.012*tuck)*pressure)
  },ribs)

  for(const [leg]of gaitTracks(a.kind).entries()){
    const upper=rest(leg?'LeftArmUpper':'LeftThigh')
    const hinge=rest(leg?'LeftArmLower':'LeftShin')
    const axis=upper.clone().sub(hinge)
    const length=axis.length()
    axis.divideScalar(length)
    const radius=leg?.428*r:.571*r
    const tension=leg?.043:.068
    const bottom=hinge.y-.2*length,top=upper.y+.38*length,fade=.148*r
    const left=shape(leg?'Left shoulder':'Left thigh')
    const right=shape(leg?'Right shoulder':'Right thigh')
    sample(({x,y,z},d)=>{
      const side=x>0?1:-1
      if(y<=bottom||y>=top||Math.abs(x)<.239*r)return
      const dx=Math.abs(x)-hinge.x,dy=y-hinge.y,dz=z-hinge.z
      const along=axis.x*dx+axis.y*dy+axis.z*dz
      const t=along/length
      if(t<-.18||t>1.34)return
      const u=dx-axis.x*along,v=dy-axis.y*along,w=dz-axis.z*along
      const distance2=sq(u)+sq(v)+sq(w)
      if(distance2>sq(radius*2))return
      const envelope=smooth(-.157,.531,t)*(1-smooth(.627,1.284,t))*
        (1-smooth(.77,3.126,distance2/sq(radius)))*smooth(.24*r,.68*r,Math.abs(x))
      // At contact a bulge rolls forward while the returning fold flattens.
      const lean=leg?-1:1
      const fold=lean*w/radius+.621*t
      const bulge=1-.621*Math.exp(-sq((fold+.38)*5.31))
      // A hard height cut pinches the surface on short limbs. Finish
      // the falloff above the foot and below the plate or sail.
      const taper=smooth(0,fade,Math.min(y-bottom,top-y))
      const weight=envelope*tension*bulge*taper
      const offset=(.534-t)*weight*.798
      d.set(side*(weight*(u+.19*radius)+offset*axis.x*length),
        weight*v+offset*axis.y*length,weight*(w+lean*.162*radius)+offset*axis.z*length)
    },left,right)
  }
  g.morphTargetsRelative=true
  g.morphAttributes.position=forms
  g.morphAttributes.normal=normals
}

export function prepareMuscles(body:T.SkinnedMesh,a:Animal){
  // The smaller animals have a separate coat or continuous flight skin.
  if(a.kind==='ptera'||a.kind==='raptor')return
  if(!body.geometry.morphAttributes.position)prepare(body,a)
  body.updateMorphTargets()
  return body.morphTargetInfluences!
}

export function loadMuscles(a:Animal,weights:number[],effort:number){
  const breath=Math.sin(a.respiration)
  const tension=a.action==='brace'?smooth(.074,.329,a.elapsed):0
  const pulse=.51*breath+.247+.114*Math.sin(2*a.respiration+.44)
  const life=a.alive?1:1-smooth(.0,.32,a.elapsed)
  weights[0]=(pulse*(1+.58*a.pant)*(.67+.33*effort)+.32*tension)*life
  const tracks=gaitTracks(a.kind)
  const steps=a.walk*(1-a.swim)
  const readiness=a.exertion*.246+.763
  for(let i=0;i<tracks.length;i++){
    for(let j=0;j<2;j++){
      const side=j===0?1:-1
      const {start,end}=support(tracks[i],a.gait,side)
      const phase=a.stride-start+.039
      const part=(phase-Math.floor(phase))/(end-start)
      const hold=smooth(0,.333,part)*(1-smooth(.645,1.138,part))
      const favor=side===a.woundSide?1-.56*a.wound:1
      const load=clamp(hold*readiness*steps*effort+.68*tension)
      weights[1+2*i+j]=mix(-.053*steps,1,load)*favor*life
    }
  }
}
