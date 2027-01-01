import * as T from 'three'
import {hash,mix,smooth,TAU} from '../math.ts'
import type {Surface} from './anatomical-surface.ts'

export function browseLip(s:Surface){
  const bone=s.joint('Head')
  const line=new T.CatmullRomCurve3([
    [.228,11.122,5.742],[.264,11.107,5.861],[.27,11.077,5.98],
    [.258,11.052,6.11],[.256,11.037,6.213],[.249,11.014,6.334],
    [.236,10.981,6.466],[.236,10.944,6.59],[.232,10.911,6.705],
    [.221,10.887,6.798],[.202,10.872,6.863],[.164,10.877,6.925],
    [.101,10.898,6.974],[0,10.916,6.996]
  ].map(p=>new T.Vector3().fromArray(p)))
  const dark=new T.Color('#291d16'),outer=new T.Color('#51483a')
  const jaw=s.joint('Jaw')
  for(const side of [1,-1]){
    s.patch(67,14,(i,j,u,v)=>{
      const p=line.getPoint(u),tan=line.getTangent(u)
      const normal=new T.Vector3(tan.z,0,-tan.x).normalize()
      const corner=1-smooth(.044,.211,u),tip=smooth(.77,1,u)
      const lift=smooth(.239,.561,u)
      const crease=.00184*Math.sin(91*u+u*v)+.00242*Math.sin(68*u+v)
      const round=Math.sin(v*3.23)
      const width=mix(-.051,.017,round)-smooth(.72,1,v)*.042-.043*corner+.009*tip
      p.addScaledVector(normal,width+crease)
      const height=.187-.048*lift-.093*corner
      p.y+=height*(1-smooth(.039,.719,v))+.028*smooth(.718,1,v)+crease-.021*lift+.044*corner
      p.x*=side
      const lifted=p.clone()
      lifted.y+=.072*lift*smooth(.143,.636,v)
      lifted.x+=side*normal.x*.0027*lift
      lifted.z+=normal.z*.0027*lift
      lifted.x-=.004*side
      const col=outer.clone().lerp(dark,smooth(.153,.752,v))
      col.multiplyScalar(.827+.256*hash(i,411)+.076*hash(i,j,571))
      s.point(p,col,-1-u,v,bone,jaw,.423*corner*smooth(.181,.81,v),undefined,lifted)
    },side>0)
    // The corner follows both jaws. Carry the upper edge into the
    // cheek rather than moving the whole lip when the gape widens.
    s.patch(22,12,(i,j,u,v)=>{
      const r=Math.sin(v*Math.PI)
      const z=5.793+u*.466-.096*r-.024*smooth(.37,.96,v)
      const y=11.301-u*.148-v*(.228+u*.082)
      const x=side*(.143+.079*Math.sin(u*2.311)+.022*r-.028*v*v-.061*smooth(.765,1,u))
      const col=outer.clone().lerp(dark,.516*r*u).multiplyScalar(.737+.421*hash(i,j))
      s.point(new T.Vector3(x,y,z),col,-3-u,v,bone,jaw,smooth(.13,.96,v))
    },side<0)
  }
  const muscle=new T.Color('#70403a')
  s.patch(31,18,(_i,_j,u,v)=>{
    const z=5.908+.738*u,a=(v-.5)*4.67
    const width=.114-.061*smooth(.638,.991,u)
    const x=width*Math.sin(a)
    const furrow=.009*Math.exp(-134*(v-.5)**2)
    const top=Math.max(0,Math.cos(a))
    const y=11.072-.394*(z-5.973)-(.078-.045*smooth(.415,1,u))*(1-Math.cos(a))-furrow-
      .038*smooth(.773,1,u)-.059*(1-smooth(.027,.25,u))
    const p=new T.Vector3(x,y,z),reach=p.clone()
    const active=smooth(.04,.31,u)*(1-smooth(.848,1,u))*top
    reach.y+=active*(.053-.009*Math.cos(7.21*u))
    reach.z+=active*.026
    s.point(p,muscle,-5-u,v,jaw,0,0,undefined,reach)
  },true)
  cutters(s,false)
  cutters(s,true)
}

// Horizontal centre, distance forward, gum and cutting height in the
// bind pose. The blunted upper and lower teeth pass just inside the lips.
function cutters(s:Surface,lower:boolean){
  const bone=s.joint(lower?'Jaw':'Head')
  const enamel=new T.Color('#c1ac89'),root=new T.Color('#816347')
  const ridge=lower?[
    [.169,6.295,10.864,10.943],[.168,6.369,10.838,10.917],
    [.163,6.449,10.809,10.88],[.162,6.53,10.775,10.851],
    [.149,6.602,10.746,10.824],[.13,6.655,10.729,10.794],
    [.106,6.703,10.699,10.775],[.071,6.728,10.68,10.764],
    [.024,6.744,10.677,10.754]
  ]:[
    [.197,6.344,11.084,10.997],[.203,6.434,11.058,10.981],
    [.211,6.518,11.044,10.96],[.207,6.606,11.021,10.932],
    [.205,6.693,10.997,10.913],[.19,6.774,10.971,10.887],
    [.169,6.839,10.962,10.87],[.131,6.883,10.972,10.874],
    [.079,6.915,10.974,10.887],[.027,6.928,10.981,10.892]
  ]
  for(const side of [-1,1])for(const [k,[x,z,y,edge]] of ridge.entries()){
    const last=ridge[Math.max(k-1,0)],next=ridge[Math.min(k+1,ridge.length-1)]
    const angle=Math.atan2(next[0]-last[0],next[1]-last[1]),dx=Math.sin(angle),dz=Math.cos(angle)
    const radius=(lower?(k<4?.026:k<6?.021:.017):(k<5?.0323:k<8?.026:.0237))*(.91+.14*hash(k,206))
    s.patch(14,9,(_i,_j,u,t)=>{
      const a=u*TAU
      const end=Math.sqrt(Math.max(.00002,1-smooth(.724,1,t)))
      const across=radius*Math.cos(a)*(.807+.157*Math.sin(t*3.79))*end
      const out=.0191*Math.sin(a)*(1-.36*t)*end+.005*t
      const wear=.0034*Math.cos(a*3+k)*end+.011*hash(k,26,side)
      const p=new T.Vector3(side*(x+dx*across+dz*out),mix(y,edge,1-(1-t)**1.229)+(lower?-1:1)*t*wear,z+dz*across-dx*out)
      const col=root.clone().lerp(enamel,smooth(.186,.674,t)).multiplyScalar(.764+.281*hash(k,311,side))
      s.point(p,col,2+u,t,bone)
    },(side>0)!==lower)
  }
}
