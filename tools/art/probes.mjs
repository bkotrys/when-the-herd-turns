// Run once on the bind geometry. Probe the hemisphere inside each surface
// for the next exit, and the outward hemisphere for nearby concavities.
// Entries into a neighbouring body part do not count as exits.
import {Vector3} from 'three'

function hierarchy(geometries){
  const triangles=[],nodes=[]
  const a=new Vector3(),b=new Vector3(),c=new Vector3()
  for(const g of geometries){
    const p=g.attributes.position,id=g.index
    for(let i=0;i<id.count;i+=3){
      a.fromBufferAttribute(p,id.getX(i))
      b.fromBufferAttribute(p,id.getX(i+1))
      c.fromBufferAttribute(p,id.getX(i+2))
      const q=[Math.min(a.x,b.x,c.x),Math.min(a.y,b.y,c.y),Math.min(a.z,b.z,c.z),
        Math.max(a.x,b.x,c.x),Math.max(a.y,b.y,c.y),Math.max(a.z,b.z,c.z)]
      triangles.push({q,a:a.clone(),u:b.clone().sub(a),v:c.clone().sub(a)})
    }
  }
  function split(block){
    const box=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity]
    for(const {q} of block)for(let k=0;k<3;k++){
      box[k]=Math.min(box[k],q[k])
      box[k+3]=Math.max(box[k+3],q[k+3])
    }
    const node={box,after:0,faces:null}
    nodes.push(node)
    if(block.length<=6)node.faces=block
    else{
      let axis=0
      for(let j=1;j<3;j++)if(box[j+3]-box[j]>box[axis+3]-box[axis])axis=j
      const i=block.length>>1
      block.sort((a,b)=>a.q[axis]+a.q[axis+3]-b.q[axis]-b.q[axis+3])
      split(block.slice(0,i))
      split(block.slice(i))
    }
    node.after=nodes.length
  }
  split(triangles)
  const h=new Vector3(),s=new Vector3(),q=new Vector3()
  // Nodes are in traversal order. Skip the entire subtree on a box miss.
  return (origin,direction,limit,inward)=>{
    const x=1/(direction.x||1e-18),y=1/(direction.y||1e-18),z=1/(direction.z||1e-18)
    for(let i=0;i<nodes.length;){
      const node=nodes[i++],box=node.box
      const l=(box[0]-origin.x)*x,r=(box[3]-origin.x)*x
      const b=(box[1]-origin.y)*y,t=(box[4]-origin.y)*y
      const a=(box[2]-origin.z)*z,f=(box[5]-origin.z)*z
      if(Math.max(0,Math.min(l,r),Math.min(b,t),Math.min(a,f))>
         Math.min(limit,Math.max(l,r),Math.max(b,t),Math.max(a,f))){
        i=node.after
        continue
      }
      if(!node.faces)continue
      for(const tri of node.faces){
        h.crossVectors(direction,tri.v)
        const det=tri.u.dot(h)
        if(inward?det>=-1e-13:det<=1e-13)continue
        s.subVectors(origin,tri.a)
        const u=s.dot(h)/det
        if(u<0||u>1)continue
        q.crossVectors(s,tri.u)
        const v=direction.dot(q)/det
        if(v<0||u+v>1)continue
        const d=tri.v.dot(q)/det
        if(d>0&&d<limit)limit=d
      }
    }
    return limit
  }
}

function spiral(count,cone){
  return Array.from({length:count},(_,i)=>{
    const angle=i*2.39996323
    const radius=cone*Math.sqrt((i+.5)/count)
    return [Math.sin(angle)*radius,Math.cos(angle)*radius,Math.sqrt(1-radius*radius)]
  })
}
const inside=spiral(13,.55),outside=spiral(36,1)
export function probes(geometries,radius=1){
  const trace=hierarchy(geometries)
  const x=new Vector3(),y=new Vector3(),n=new Vector3()
  const origin=new Vector3(),dir=new Vector3()
  const chord=new Float64Array(inside.length)
  const bias=.00026*radius,reach=.47*radius
  return (point,normal)=>{
    n.copy(normal).normalize()
    x.set(0,1,0)
    if(Math.abs(normal.y)>.9)x.set(1,0,0)
    x.cross(n).normalize()
    y.crossVectors(n,x)
    origin.copy(point).addScaledVector(n,-bias)
    for(let i=0;i<inside.length;i++){
      const [u,v,w]=inside[i]
      dir.copy(n).multiplyScalar(-w).addScaledVector(x,u).addScaledVector(y,v)
      chord[i]=Math.min(.5,trace(origin,dir,.5/w,true)*w+bias)
    }
    chord.sort()
    // Trim grazing rays and isolated misses on UV borders or open nostrils.
    let thickness=0
    for(let i=3;i<10;i++)thickness+=chord[i]/7
    let blocked=0
    origin.copy(point).addScaledVector(n,bias)
    for(const [u,v,w] of outside){
      dir.copy(n).multiplyScalar(w).addScaledVector(x,u).addScaledVector(y,v)
      const distance=trace(origin,dir,reach,false)
      blocked+=(1-distance/reach)**2
    }
    return {thickness,visibility:1-blocked/outside.length}
  }
}
