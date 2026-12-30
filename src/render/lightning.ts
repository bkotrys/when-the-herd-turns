import * as T from 'three'
import { random } from '../math.ts'
import type { Weather } from '../sim/weather.ts'

/** One three-dimensional discharge and a few much dimmer side channels.
 * The thunder source in the simulation is the foot of the same column. */
export class Discharge {
  mesh:T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>
  strike=-1
  constructor(scene:T.Scene){
    const material=new T.MeshBasicMaterial({
      vertexColors:true,transparent:true,blending:T.AdditiveBlending,
      side:T.DoubleSide,depthWrite:false,forceSinglePass:true
    })
    this.mesh=new T.Mesh(new T.BufferGeometry(),material)
    this.mesh.visible=false
    this.mesh.name='Distant lightning'
    this.mesh.renderOrder=4
    scene.add(this.mesh)
  }
  update(weather:Weather){
    const {boltX:x,boltZ:z,flash,alarmAt}=weather
    this.mesh.visible=flash>.023
    if(!this.mesh.visible)return
    this.mesh.material.opacity=flash*.53
    if(this.strike===alarmAt)return
    this.strike=alarmAt
    const u=random(Math.floor(alarmAt*20611))
    const pos:number[]=[],col:number[]=[]
    const branch=(start:T.Vector3,end:T.Vector3,steps:number,r:number,mass:number)=>{
      let from=start
      for(let j=1;j<=steps;j++){
        const s=j/steps
        const reach=(1.-s)**.75
        const next=from.clone().lerp(end,1/(1.+steps-j))
        next.x+=reach*(u()-.5)*8.71
        next.z+=reach*(u()-.5)*5.31
        if(mass>1&&j>3&&u()<.127)branch(next,next.clone().add(new T.Vector3((u()-.5)*87,-18-32*u(),17*u())),18,.223,.62)
        const width=r*(.284+.716*reach)
        const light=mass*(.47+.53*u())
        for(const [p,sign] of [[from,1],[from,-1],[next,1],[next,1],[from,-1],[next,-1]] as const){
          pos.push(p.x+sign*width,p.y,p.z)
          col.push(.541*light,.811*light,light)
        }
        from=next
      }
    }
    branch(new T.Vector3(x-28,287,z+11),new T.Vector3(x,-12,z),113,.745,12)
    this.mesh.geometry.dispose()
    const g=this.mesh.geometry=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setAttribute('color',new T.Float32BufferAttribute(col,3))
  }
}
