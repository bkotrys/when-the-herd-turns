import * as T from 'three'
import { clamp, mix, noise, random, smooth, TAU } from '../math.ts'
import { ground, riverZ, sideChannel, waterLevel } from '../terrain.ts'
import { cover, Grid, type Food, type Habitat } from '../sim/habitat.ts'
import { nestRadius } from '../sim/broods.ts'
import { trail, type Soil } from './soil.ts'
import {fordBeds,margins,quillwort} from './quillwort.ts'
import { hanging } from './hanging.ts'
import { tinyPlant, type LowPlant } from './duff.ts'
import { Branches, V, polar, pigment, type Tier } from './botany.ts'
import type { Leaves } from './leaves.ts'
import type {RockPlant} from './scree.ts'
import { Batches } from './instances.ts'
import {cluster,Cuts,Patch,type Views} from './visibility.ts'

const layers=['cycad','fern','bank','bay','lotus','rush','weed','horsetail','litter','scale','caps','sprout','hanging','quill'] as const
type Plant=typeof layers[number]
type Clump={
  x:number
  y:number
  z:number
  rot:number
  plant:Plant
  hue:number
  height:number
  shape:number
  pose?:PlantPose|null
  food?:Food
  ledge?:boolean
  incline?:T.Vector3
}
export const beds={
  cycad:[36,63,148],fern:[22,47,83],bank:[23,48,116],bay:[27,61,141],
  lotus:[21,36,64],rush:[16,35,69],weed:[12,19,41],horsetail:[17,28,66],
  litter:[6.5,11,15],scale:[10,17,26],caps:[7,12,16],sprout:[7,13,22],hanging:[27,67,133],quill:[6.5,13,23]
}
const grades:Record<Plant,[number,number,number]>={
  cycad:[268,412,1470],fern:[668,2240,4224],bank:[387,764,1841],bay:[229,646,1860],
  lotus:[284,736,1920],rush:[547,1246,3712],weed:[811,1662,4608],horsetail:[260,518,1728],
  litter:[366,527,716],scale:[562,1380,2112],caps:[48,63,76],sprout:[227,498,956],hanging:[236,263,576],quill:[217,487,924]
}

function geometry(type:Plant,tier:Tier,shadow=false){
  if(type==='scale'||type==='sprout'||type==='caps'||type==='litter')return tinyPlant(type,tier)
  if(type==='hanging')return hanging(tier)
  if(type==='quill')return quillwort(tier)
  const u=random(1473+layers.indexOf(type)*261)
  const g=new Branches()
  const near=tier===0,mid=tier===1
  const lift=near?(shadow?3:5):mid?2:1
  const folds=near&&!shadow?.221:.0
  if(type==='cycad'||type==='fern'||type==='lotus'){
    const palm=type==='cycad',broad=type==='lotus'
    const count=palm?24:broad?14:19
    const base=V(0,palm?.24:0,0)
    for(let i=0;i<count;i++){
      const t=i/count
      const angle=i*2.381+.57*u()
      const progress=smooth(.0,.901,t)
      const length=(palm?1.33:broad?.519:.926)*(.636+u()*.613)*(1.-.56*t**3)
      const high=palm?1.451:broad?.907:.986
      const y=(high*(progress+.327*u())-.174)
      const p=base.clone().add(polar(angle,palm?.076:.049,.043*(u()-.5)))
      const q=polar(angle,length,y).add(base)
      const arch=(1-.76*t)*(.32+.45*u())*(palm?1.31:broad?.47:.915)
      const roll=(u()-.5)*(broad?1.73:.84)
      const twist=(u()-.5)*(broad?1.46:.853)
      const width=(palm?.517:broad?.344:.441)*(.92+u()*.3)
      const old=t<.18
      const hue=old?pigment(.813,1.31,.731,.382):pigment(.71+.53*u()+.173*t,1,.92,.78)
      if(!near&&(mid?i%3===0:i%3!==1))continue
      const slot=palm?3:broad?(i%2===0?6:9):4
      const spread=width*(near?1:mid?1.164:broad?1.784:palm?1.55:1.731)
      g.frond(slot,p,q,spread,arch,roll,hue,near?(shadow?5:7):mid?3:2,folds,twist,.016,.083,i%2===1)
    }
    if(palm){
      for(let i=0;i<(near?8:4);i++){
        const angle=i*2.193
        const base=polar(angle,.067,-.104)
        const tip=polar(angle,.193,.631)
        g.frond(3,base,tip,.412,.016,.773*i,pigment(.565,1.76,.746,.331),lift,.0,.37,.012,.018)
      }
    }
  }else if(type==='bay'){
    // Fork the stems before the first flush of leaves. A few leading
    // shoots grow above the crown, with older branches extending sideways.
    // Keep the same tips and branch axes as each level loses fine detail.
    for(let i=0;i<7;i++){
      const a=i*2.38+.646*(u()-.5)
      const age=i/6,r=.77-.48*age+.19*u(),h=.316+.937*age+.341*u()
      const base=polar(a,.103*u(),-.073)
      const elbow=polar(a-.172,r*.327,h*.232)
      const fork=polar(a+.152,r*.617,h*.475)
      const tint=.69+.257*age+.174*u()
      if(near)g.stalk('culm',[base,elbow,fork],[.033,.026,.014],5,pigment(tint,1.74,.841,.539),.014)
      for(let j=0;j<3;j++){
        const side=j===0?0:j===1?-1:1
        const length=(.511+.46*(1-age)+u()*.316)*(side?.81:1)
        const axis=a+side*(.557+.424*u())
        const up=h*(side?.327:.595)+.082*u()
        const tip=polar(axis,length,up).add(fork)
        const roll=(u()-.5)*1.34+.271*side
        const width=(.527+.327*u())*(side?.795:1)
        const colour=pigment(tint*(side?.991:1.176),1.064,1.016,.86)
        const start=near?fork:elbow
        if(near||mid&&j!==2||j===0)
          g.frond(2,start,tip,width*(near?1:mid?1.27:1.71),.128+.104*(1-age),
            roll,colour,near?(shadow?3:4):mid?2:1,folds,.47,.029,.109,i%2===1)
        if(side===1){
          const end=polar(axis+.169,.218+.116*u(),.096+age*.124).add(tip)
          if(near)g.frond(i%2?9:6,tip,end,.134,.052,-.476*roll,pigment(1.11,1.24,1.06,.886),3,.25,.631,.029,.13)
        }
      }
    }
  }else if(type==='horsetail'){
    // A ribbed spore stem and nine whorls of progressively smaller shoots.
    const stars=tier===2?3:4
    for(let k=0;k<stars;k++){
      const base=polar(k*2.361,.138+.236*u(),-.039)
      const tip=base.clone().add(polar(k*2.66,.111,1.154+.466*u()))
      const color=pigment(.726+.337*u(),.841,1,.741)
      if(!near){
        // Consume the same nine whorls of seven twigs as the close stem.
        // The next stem then grows in the same place in all three views.
        for(let i=0;i<63;i++)u()
        for(let face=0;face<2;face++)g.frond(7,base,tip,.078,.0,face*1.571,color,1,0,0,.035,.017)
        g.frond(4,base,tip,mid?.38:.459,.044,k*.736,pigment(.961),mid?2:1,0)
        continue
      }
      g.stalk('culm',[base,base.clone().lerp(tip,.46),base.clone().lerp(tip,.8),tip],
        [.018,.015,.013,.009],5,color,.035)
      if(k%2===0){
        const start=g.colours.length/3
        const axis=tip.clone().sub(base).normalize()
        const length=k===0?.104:.131
        const neck=tip.clone().addScaledVector(axis,length)
        const widths=[.009,.019,.016,.024,.021,.024,.022,.021,.019,.015,.013,.004]
        const path=widths.map((_,i)=>tip.clone().lerp(neck,i/(widths.length-1)))
        g.stalk('cone',path,widths,8,pigment(.991,1.11,.946,.621),.035,.059)
        for(let i=start;i<g.colours.length/3;i++){
          const r=Math.floor((i-start)/9),j=(i-start)%9
          const light=(r%2?.861:1.04)*(.799+.312*Math.cos(j*2.356+r*1.12))
          g.colours[i*3]*=light
          g.colours[i*3+1]*=light*(.856+.237*r/11)
          g.colours[i*3+2]*=light*(.674+.531*r/11)
        }
      }
      for(let i=0;i<9;i++){
        const t=i/11+.13
        const p=base.clone().lerp(tip,t)
        for(let j=0;j<7;j++){
          const a=j*TAU/7+.831*i
          const q=polar(a,.187*(1.-t*.79),.117+.081*u()).add(p)
          g.frond(7,p,q,.026,.046,i*.911,color,1,0,.0,.035,.063)
        }
      }
    }
  }else{
    const reed=type==='bank'
    const litter=type==='weed'
    const n=reed?28:litter?9:14
    const count=near?n:mid?reed?8:5:3
    for(let i=0;i<count;i++){
      const a=i*2.41
      const offset=polar(a,u()*(litter?.214:.358),-.024)
      const wide=i<3
      const length=(reed?1.28:litter?.292:.62)*(.81+.621*u())
      const radius=length*(wide?.262:Math.pow(u(),.79)*.94)
      const tip=polar(a,radius,Math.max(.061,length-radius*.69)).add(offset)
      const h=wide?.081:.14
      const width=(wide?(reed?.921:litter?.319:.51):(.031+u()*.057))
      const dead=u()<(reed?.283:litter?.213:.146)
      const k=.837+.478*u()
      const col=dead?pigment(k,1.223,.794,.431):pigment(k,.833,.956,.773)
      const roll=(u()-.5)*TAU
      const spread=width*(near?1:mid?1.074:1.154)
      g.frond(wide?8:7,offset,tip,spread,h,roll,col,near&&!litter?4:mid&&wide&&!litter?2:1,
        .0,.35,.056,reed?.116:.086,i%2===0)
    }
  }
  return g.build()
}

const mat=new T.Matrix4(),scale=V(),foodBounds=new T.Box3()
function envelope(o:Clump){
  return o.height*(o.plant==='hanging'?4.3:2.79)+.39
}
function plantBounds(o:Clump,box:T.Box3){
  const r=envelope(o)
  box.min.set(o.x-r,o.y-r,o.z-r)
  box.max.set(o.x+r,o.y+r,o.z+r)
  return beds[o.plant][2]*(.894+.23*o.shape)+.71
}
type PlantPose={
  height:number;colour:T.Color;upright:T.Quaternion;lean?:T.Quaternion
  detail:ReturnType<typeof detail>
}
function castsMiddle(plant:Plant){
  return plant!=='weed'&&plant!=='rush'&&beds[plant][2]>34
}
// Detail distances depend only on a rooted clump and the selected
// quality. At the far edge a shadow-only batch often has no work.
function detail(o:Clump,reach:number,plots:Batches[]){
  const limits=beds[o.plant],micro=limits[2]<30
  const far=(Math.min(14,limits[2])+Math.max(0,limits[2]-14)*reach)*(.894+.23*o.shape)
  // A young fern has the same number of pinnae as its parent,
  // but they become subpixel much sooner. Keep tiny close shoots.
  const size=micro||o.food?1:.52+.48*smooth(.179,.86,o.height)
  const bias=size/(1.09-.193*o.shape)
  const first=limits[0]*bias
  const near=Math.min(8,first)+Math.max(0,first-8)*reach
  const second=limits[1]*bias
  const middle=Math.min(8,second)+Math.max(0,second-8)*reach
  const room=Math.max(.31,.5*(middle-near)-.72)
  const fade=Math.min(room,micro?1.32:Math.min(2.74,.35+.087*near))
  const distant=Math.min(room,micro?1.49:Math.min(3.92,.56+.064*middle))
  const shadow=castsMiddle(o.plant)?middle+distant+.71:near+fade+.71
  const visible=beds[o.plant][2]>29?3:1
  return {plots,reach,far,near,middle,fade,distant,micro,visible,limit:(far+.71)*(far+.71),shadow:shadow*shadow}
}
const yRotation=V(0,1,0)
const q=new T.Quaternion(),tilt=new T.Quaternion(),slope=V(),place=V()
const tileSize=13

class Colonies {
  grid=new Grid<Clump>(15)
  nearby=new Map<number,Patch<Clump>>()
  close=new Map<number,Patch<Clump>>()
  grazing:Clump[]=[]
  patches=new Grid<Food>(5)
  // Repeated visits keep a low, trampled fringe around forage. Leave
  // the actual edible crown intact until a muzzle takes a mouthful.
  browsed(x:number,z:number,size:number){
    if(size<.317)return size
    let limit=size
    this.patches.near(x,z,3.98,f=>{
      const gap=Math.hypot(x-f.x,z-f.z)
      limit=Math.min(limit,.296+1.67*smooth(1.728,3.98,gap))
    })
    return limit
  }
  constructor(habitat:Habitat,soil:Soil){
    const u=random(19183)
    const put=(plant:Plant,x:number,z:number,size:number,food?:Food)=>{
      const h=ground(x,z)
      const col={x,y:h,z,rot:TAU*u(),plant,hue:u(),height:size,shape:u(),pose:undefined,food}
      soil.shelterPlant(x,z,size*(plant==='cycad'?1.321:plant==='fern'?.91:.713))
      if(food)this.grazing.push(col)
      else this.grid.add(col)
    }
    for(const food of habitat.food){
      if(food.type!=='fern')continue
      this.patches.add(food)
      put('fern',food.x,food.z,(food.y-ground(food.x,food.z))*1.36,food)
    }
    for(const [x,z,n] of [[-6.41,17.41,1.041],[5.3,15.2,1.24],[11.3,12.41,.84],[-8.23,11.23,.77],
      [-9.14,22,.95],[4.3,22.07,.75],[-13.7,-16.81,1.14],[13.93,-13.7,.7],
      [20.1,-19,1.01],[-16.31,-22,.94],[1,-28,.83],[-12.6,13.4,1.25]])put('cycad',x,z,n)
    for(const [x,z] of [[-6.57,8.35],[6.76,9.34],[9.03,8.19],[-5.66,9.42],[3.58,10.36],
      [-5.64,-12.1],[12.3,-10.16],[10.67,-12.71],[-9.26,-12.7],[.89,-14.5]]){
      for(let j=0;j<9;j++){
        const px=x+(u()-.5)*2.71,pz=z+(u()-.5)*1.67
        put(j%3===0?'horsetail':j%3===1?'bank':'rush',px,pz,.52+u()*.58)
      }
    }
    for(let i=0;i<45370;i++){
      const x=u()*596-303,z=u()*523-262
      const h=ground(x,z)
      const humidity=h-waterLevel(x)
      if(humidity<-.43||h>83)continue
      const d=cover(x,z),rho=noise(x*.067,z*.079,187)
      const slope=Math.abs(ground(x+1.67,z)-h)+Math.abs(ground(x,z+1.67)-h)
      const path=trail(x,z)
      const refuge=clamp(.19+.683*d+.372*rho-.741*path-.147*slope)
      if(u()>refuge)continue
      const wet=humidity<.46
      const young=u()
      const grove:Plant=wet?'bank':young<.226?'cycad':young<.563?'bay':young<.773?'lotus':'fern'
      const size=(.341+u()**1.41*1.206)*(.756+.474*d)*(1-.551*path)
      if(!wet&&h<1.6&&Math.abs(z-riverZ(x))<16&&Math.abs(x)<12)continue
      put(grove,x,z,this.browsed(x,z,size))
      for(let j=0;j<3;j++){
        if(u()>.57)continue
        const px=x+(u()-.5)*4,pz=z+(u()-.5)*4
        const py=ground(px,pz)-waterLevel(px)
        if(py<-.27||Math.abs(py-humidity)>1.65)continue
        put(py<.33?'bank':j===1?'lotus':'fern',px,pz,this.browsed(px,pz,(.371+.566*u())*size))
      }
    }
    // A broken high-water line follows the meanders and runs along both
    // sides of the gravel islands. Leave migration and watering gaps.
    for(const side of [-1,1])for(let x=-242;x<203;x+=.64){
      const centre=riverZ(x)
      const water=waterLevel(x)
      if(Math.abs(x)<4.61||Math.abs(x+74)<3.64)continue
      if(noise(x*.096,side*76)<-.44)continue
      const w=10.4-2*smooth(-86,-173,x)+8*smooth(90,196,x)
      for(let i=0;i<5;i++){
        const z=centre+side*(w+6.6*(u()-.43)),y=ground(x,z)-water
        if(y<-.289||y>.74)continue
        const kind=y<.41?'bank':i%2===0?'horsetail':'rush'
        put(kind,x+.12*u(),z,.276+.68*u())
      }
    }
    for(const side of [-1,1])for(let x=45;x<178;x+=.404){
      const z=sideChannel(x)+side*(3.87+u()*5.28)
      const y=ground(x,z)
      if(y>-.38&&y<.56)put('bank',x,z,.511+.623*u())
    }
    // At the high-water line the long-lived ferns spread along the
    // contour. Keep them out of drinking gaps, active nests and trails.
    // Separate seeds let a bed change without moving any of the trees.
    const colony=(x:number,z:number,r:number,yaw:number,n:number,size:number,bank:()=>number)=>{
      const tint=.12+.48*bank()
      const dx=Math.cos(yaw),dz=Math.sin(yaw)
      for(let i=0;i<n;i++){
        const t=bank()*2-1,k=(bank()-.5)*.81+.158*Math.sin(t*5)
        const px=x+r*(t*dx-k*dz),pz=z+r*(t*dz+k*dx)
        const h=ground(px,pz),water=h-waterLevel(px)
        if(water<.041||water>54)continue
        // A shelf too steep for soil uses the separate hanging growth.
        if(Math.hypot(ground(px+.46,pz)-h,ground(px,pz+.46)-h)>.256)continue
        const open=trail(px,pz)
        if(open>.59)continue
        const outer=smooth(.41,1.06,Math.abs(t)+.47*Math.abs(k))
        const sizeHere=size*(1-.64*outer)*(.56+.648*bank())*(1-.82*open)
        if(sizeHere<.159)continue
        const seed=bank()
        const kind:Plant=water<.35?seed<.69?'bank':'horsetail':
          seed<.143?'lotus':seed<.236?'cycad':seed<.318?'horsetail':'fern'
        const height=this.browsed(px,pz,sizeHere)
        const hue=clamp(tint+.133*outer+.362*(bank()-.5))
        this.grid.add({x:px,y:h,z:pz,plant:kind,rot:TAU*bank(),hue,height,shape:bank()})
        if(height>.51)soil.shelterPlant(px,pz,height*.721)
      }
    }
    for(const [x,z,r,a,n,s] of [[-12.31,-12.1,4.89,.12,31,.91],[-8,-19.94,5.75,-.318,28,.776],
      [10.26,-22.28,5.32,.483,34,.844],[14.18,-10.65,7.263,-.473,39,.915],
      [-9.67,-30.657,8.5,.275,49,1.261],[11.216,-31.12,8.63,.092,52,1.41],
      [8.36,12.85,4.74,.34,31,1.136],[-7.16,12.63,3.98,-.198,26,.76],
      [-20.72,13.61,7.17,.23,40,1.16],[13.46,21.32,6.35,.187,32,1.12]])
      colony(x,z,r,a,n,s,random(Math.round(x*1259+z*3779)))
    for(const o of fordBeds()){
      o.height=this.browsed(o.x,o.z,o.height)
      if(o.height>.37)soil.shelterPlant(o.x,o.z,o.height*(o.plant==='fern'?.825:.471))
      this.grid.add(o)
    }
    for(const o of habitat.obstacles){
      if(o.basalt||o.y<.03||o.y>54||o.r<.348||o.type==='log')continue
      const bank=random(o.seed+2416)
      if(bank()>.378)continue
      const side=bank()*TAU
      const radius=o.r+.51
      colony(o.x-Math.sin(side)*radius,o.z+Math.cos(side)*radius,
        1.21+bank()*2.13,side,5+Math.floor(bank()*7),.508+bank()*.551,bank)
    }
    for(const tuft of soil.gardens)this.grid.add(tuft)
    const seeds=random(33177)
    for(const o of habitat.obstacles){
      if(!o.basalt)continue
      const y=o.y+o.height
      if(y<.26||seeds()>.714)continue
      const angle=Math.atan2(.861+seeds(),(riverZ(o.x)-o.z)*.372)+(seeds()-.5)*1.319
      const width=o.r*.716
      const x=o.x+Math.sin(angle)*width,z=o.z+Math.cos(angle)*width
      const dangling=y>1.82&&seeds()<.671
      this.grid.add({x,z,y:y-.128,rot:angle,ledge:true,plant:dangling?'hanging':'fern',
        hue:.12+seeds()*.58,height:.616+seeds()*.72,shape:seeds(),pose:undefined})
    }
    for(let i=0;i<4907;i++){
      const x=-219+seeds()*82,z=riverZ(x)+(seeds()>.5?1:-1)*(8+seeds()*16)
      const h=ground(x,z),dx=ground(x-.61,z)-h,dz=ground(x,z-.61)-h
      if(h<.08||Math.abs(dx)+Math.abs(dz)>1.814||noise(x*.11,z*.179,31)<-.22)continue
      const angle=Math.atan2(dx,dz)
      const plant:Plant=seeds()>.48?'fern':seeds()<.55?'bay':h>4&&Math.abs(dx)+Math.abs(dz)>.714?'hanging':'cycad'
      const q=seeds()
      this.grid.add({x,y:h-(plant==='hanging'?.12:0),z,rot:angle,plant,hue:.128+seeds()*.61,
        height:.44+seeds()*1.269,shape:q,pose:undefined,ledge:plant==='hanging'})
    }
  }

  duff(x:number,z:number){
    const key=x+z*131072
    const saved=this.close.get(key)
    if(saved)return saved
    const u=random(key*6173+3176)
    const result:Clump[]=[]
    for(let i=0;i<174;i++){
      const px=(x+u())*7,pz=(z+u())*7
      const h=ground(px,pz),wet=h-waterLevel(px)
      if(wet<-.022||wet>54)continue
      const path=trail(px,pz),density=cover(px,pz)
      const clump=noise(px*.351,pz*.327,417)
      const flow=clamp(.24+.677*density+.37*clump-.685*path)
      const spring=u()
      if(spring>flow*.86+.141)continue
      const leaf:LowPlant=wet<.16||spring>flow||u()<.259?'litter':
        u()<.019&&density>.5?'caps':u()<.323?'sprout':'scale'
      const height=(.391+.801*u())*(.834+.44*density)*(1-.416*path)
      for(let j=0;j<(leaf==='scale'?2:1);j++){
        const a=px+(u()-.5)*.49,b=pz+(u()-.5)*.49,y=ground(a,b)
        if(Math.abs(y-h)>.12)continue
        result.push({x:a,y,z:b,rot:u()*TAU,plant:leaf,hue:u(),height:height*(1.12-.45*j),shape:u(),pose:undefined})
      }
    }
    if(this.close.size>120)this.close.delete(this.close.keys().next().value!)
    const patch=new Patch(result,plantBounds)
    this.close.set(key,patch)
    return patch
  }

  floor(x:number,z:number){
    const key=x+z*131072
    const saved=this.nearby.get(key)
    if(saved)return saved
    const u=random(239+key*9871)
    const result:Clump[]=[]
    for(let i=0;i<248;i++){
      const px=(x+u())*tileSize,pz=(z+u())*tileSize
      const h=ground(px,pz),wet=h-waterLevel(px)
      if(wet<-.097||wet>49)continue
      const trailWidth=trail(px,pz)
      const climate=cover(px,pz)
      const clump=noise(px*.173,pz*.257,159)
      const extent=clamp(.327+climate*.762+.528*clump-.847*trailWidth+.133*(wet<.55?1:0))
      if(u()>extent)continue
      const quality=clamp(.57+noise(px*.044,pz*.048)*.363+clump*.26)
      const reach=u(),group=u()
      const plant:Plant=reach<.081?'horsetail':reach<.161?'lotus':reach<.276?'fern':reach<.49?'rush':'weed'
      const size=(.224+.901*u())*(.691+.61*quality)*(1-.746*trailWidth)
      if(size<.14)continue
      for(let j=0;j<(group<.326?3:1);j++){
        const a=px+(u()-.5)*.637,b=pz+(u()-.5)*.638,y=ground(a,b)
        if(Math.abs(y-h)>.21)continue
        result.push({x:a,y,z:b,rot:u()*TAU,plant,hue:u(),height:this.browsed(a,b,size*(.73+.468*u())),shape:u(),pose:undefined})
      }
    }
    // Rushes spread along wet contours by runners. Keep colonies
    // coherent in height and autumn colour. Small shoots fill the
    // margins without closing the wider drinking gaps on the trail.
    const bank=random(31154+key*937)
    for(let i=0;i<42;i++){
      const px=(x+bank())*tileSize,pz=(z+bank())*tileSize
      const h=ground(px,pz),wet=h-waterLevel(px)
      if(wet<-.151||wet>1.17||px>197)continue
      const age=noise(px*.247,pz*.217,641)
      if(age<-.34)continue
      const path=trail(px,pz)
      const size=(.318+.598*bank())*(1-.795*path)*(1-.551*smooth(.37,1.15,wet))
      const mount=this.browsed(px,pz,size)
      if(mount<.132)continue
      const dx=ground(px+.46,pz)-h,dz=ground(px,pz+.46)-h
      if(Math.hypot(dx,dz)>.16)continue
      const yaw=Math.atan2(-dx,dz)+.376*(bank()-.5)
      const along=Math.cos(yaw),across=Math.sin(yaw)
      const tint=.451+.371*age+.116*bank()
      const n=6+Math.floor(bank()*7)
      for(let j=0;j<n;j++){
        const s=(bank()-.5)*2.93
        const l=(bank()-.5)*.844+.146*Math.cos(4*s)
        const a=px+along*s-across*l,b=pz+across*s+along*l,y=ground(a,b)
        if(Math.abs(y-h)>.149||y-waterLevel(a)<-.121)continue
        const outer=smooth(.3,1.46,Math.abs(s))
        const height=mount*(.64+.611*bank())*(1-.68*outer)
        const young=bank()
        const plant:Plant=wet<.031?'bank':outer>.72||young<.36?'weed':
          wet>.288&&young>.84?'scale':wet>.168&&young>.75?'fern':'rush'
        result.push({x:a,y,z:b,rot:TAU*bank(),plant,hue:clamp(tint+.263*(bank()-.29)),height,shape:bank()})
      }
    }
    margins(x,z,tileSize,result)
    if(this.nearby.size>=158)this.nearby.delete(this.nearby.keys().next().value!)
    const patch=new Patch(result,plantBounds)
    this.nearby.set(key,patch)
    return patch
  }
}

export class Groundcover {
  reach=1
  colonies:Colonies
  private patches:Patch<Clump>[]
  beds:{x:number,z:number,r:number}[]
  sets={} as Record<Plant,Batches[]>
  patch=new T.Group()
  private cuts=new Cuts()
  previous=V(500,500,500)
  private revision=-1
  lastFood=0
  generation=0
  constructor(scene:T.Scene,leaves:Leaves,habitat:Habitat,soil:Soil){
    this.beds=habitat.nests.map(n=>({x:n.x,z:n.z,r:nestRadius(n)}))
    this.colonies=new Colonies(habitat,soil)
    this.patches=cluster(this.colonies.grid.buckets,plantBounds)
    this.patch.name='Wet meadows and the understorey'
    for(const [index,key] of layers.entries()){
      const plots:Batches[]=this.sets[key]=[]
      for(const tier of [0,1,2] as const){
        const set=new Batches(this.patch,geometry(key,tier),leaves.fronds,grades[key][tier],true)
        set.mesh.name=key+' '+tier
        // Draw nearby shoots first. Keep overflow pages of the same
        // plant and detail level together, even across a camera cut.
        set.mesh.renderOrder=1+(tier*layers.length+index)/(3*layers.length)
        plots.push(set)
      }
      for(const [tier,plot] of plots.entries()){
        const cast=tier===0||tier===1&&castsMiddle(key)
        const mirror=beds[key][2]>29?plots[Math.max(1,tier)]:undefined
        // Shadows keep the same axes, length, masks and animation. Fine
        // folds inside a blade do not resolve on the sun's depth map.
        const cost=tier===0&&(key==='fern'||key==='cycad'||key==='lotus'||key==='bay')
        const caster=cost?geometry(key,0,true):plot.mesh.geometry
        plot.split(mirror,cast,leaves.groundShadow,caster)
      }
    }
    scene.add(this.patch)
  }
  addCrags(ferns:Grid<RockPlant>){
    this.patches.push(...cluster<Clump>(ferns.buckets,plantBounds))
  }
  // Geometry, tint and incline belong to a rooted plant. Wind, bending,
  // changes in browsing and projection-dependent detail remain live.
  private root(o:Clump):PlantPose|null{
    let height=o.height
    if(!o.food)for(const nest of this.beds){
      if(Math.abs(o.x-nest.x)>2||Math.abs(o.z-nest.z)>2)continue
      const reach=Math.hypot(nest.x-o.x,nest.z-o.z)/nest.r
      if(reach<.849)return null
      height*=.132+.868*smooth(.85,1.96,reach)
    }
    // An animal trail through the two cycads above the near bank. Keep
    // the larger fronds at the edges and crushed shoots between them.
    if(o.x< -1.61&&o.x> -10.52&&o.z>11.4&&o.z<19.2&&!o.food&&beds[o.plant][2]>29){
      const t=clamp(((o.x+8.23)*.766+(o.z-13.13)*.643)/6.03)
      const radial=Math.hypot(o.x+8.23-t*4.62,o.z-13.13-t*3.878)
      height*=1-.839*(1-smooth(.79,1.94,radial))
    }
    const light=.591+.602*o.shape
    const temperature=mix(.794,1.19,o.hue)
    const colour=new T.Color(light*temperature,light*(.922+.075*o.hue),light*(1.09-.371*o.hue))
    if(o.hue<.072)colour.multiplyScalar(.71)
    if(o.hue>.929)colour.multiply(amber)
    if(o.plant==='scale'||o.plant==='sprout')colour.multiply(floorGreen)
    if(o.plant==='rush'||o.plant==='bank')colour.multiply(sedge)
    const upright=new T.Quaternion().setFromAxisAngle(yRotation,o.rot)
    if(o.incline)upright.premultiply(tilt.setFromUnitVectors(yRotation,o.incline))
    return {height,colour,upright,
      detail:detail(o,this.reach,this.sets[o.plant])}
  }
  update(c:T.PerspectiveCamera,time:number,views:Views){
    const p=c.position
    const eaten=this.colonies.grazing.some(o=>o.food!.lastBite>this.lastFood)
    if(!eaten&&this.revision===views.generation&&p.distanceToSquared(this.previous)<1.821)return
    this.revision=views.generation
    this.lastFood=time
    this.previous.copy(p)
    for(const plant of layers)for(const set of this.sets[plant])set.begin()
    const draw=(o:Clump,mask:number)=>{
      if(!mask)return
      const x=o.x-p.x,z=o.z-p.z,dy=o.y-p.y
      const d2=x*x+z*z+dy*dy
      if(o.pose===undefined){
        const range=beds[o.plant][2]*(.894+.23*o.shape)+.71
        if(d2>range*range)return
        o.pose=this.root(o)
      }
      const pose=o.pose
      if(!pose)return
      if(pose.detail.reach!==this.reach)pose.detail=detail(o,this.reach,pose.detail.plots)
      const {plots,far,near,middle,fade,distant,micro,limit,shadow,visible}=pose.detail
      if(d2>limit)return
      mask&=visible|(d2>shadow?0:4)
      if(!mask)return
      // The batch can straddle the camera or the river plane. Keep
      // off-camera shoots only in the passes that can still see them.
      if(this.cuts.count)mask=this.cuts.narrow(mask,o.x,o.y,o.z,envelope(o))
      if(!mask)return
      const d=Math.sqrt(d2)
      let h=pose.height
      if(o.food)h*=.238+.762*o.food.amount/o.food.initial
      const bush=o.plant==='bay'
      const width=h*(bush?.772+.428*o.shape:.814+.394*o.shape)
      const vanish=d>.79*far-.71?far:0
      const dx=o.x,dz=o.z
      scale.set(width,h*(bush?1.21-.612*o.shape:1),width*(.714+.48*o.hue))
      place.set(o.x,o.y-(micro?.004:.031*h+.015),o.z)
      let orientation=pose.upright
      if(d<37&&!o.ledge){
        if(!pose.lean){
          const h0=o.y
          if(micro)slope.set(ground(dx-.21,dz)-ground(dx+.21,dz),.42,ground(dx,dz-.21)-ground(dx,dz+.21)).normalize()
          else slope.set((h0-ground(dx+.376,dz))*.82,.635,(h0-ground(dx,dz+.376))*.82).normalize()
          pose.lean=pose.upright.clone().premultiply(tilt.setFromUnitVectors(yRotation,slope))
        }
        orientation=d<=31?pose.lean:q.slerpQuaternions(pose.lean,pose.upright,smooth(31,37,d))
      }
      mat.compose(place,orientation,scale)
      // Express the quality-scaled breakpoints in metres. Only clumps
      // that could be blending before the next visibility update need
      // two representations. Their fragments use complementary masks.
      const centre=o.y-place.y
      if(Math.abs(d-near)<fade+.71){
        plots[0].select(mask,mat,pose.colour,centre,near,fade,vanish)
        plots[1].select(mask,mat,pose.colour,centre,-near,fade,vanish)
      }else if(Math.abs(d-middle)<distant+.71){
        plots[1].select(mask,mat,pose.colour,centre,middle,distant,vanish)
        plots[2].select(mask,mat,pose.colour,centre,-middle,distant,vanish)
      }else plots[d<near?0:d<middle?1:2].select(mask,mat,pose.colour,centre,0,1,vanish)
    }
    this.cuts.count=0
    for(const o of this.colonies.grazing){
      plantBounds(o,foodBounds)
      draw(o,views.mask(foodBounds))
    }
    for(const patch of this.patches)patch.visit(views,p,draw,this.cuts)
    if(p.y<81){
      const ix=Math.floor(p.x/tileSize),iz=Math.floor(p.z/tileSize)
      for(let j=-4;j<=4;j++)for(let i=-4;i<=4;i++){
        if(i*i+j*j>20)continue
        const local=this.colonies.floor(ix+i,iz+j)
        local.visit(views,p,draw,this.cuts)
      }
    }
    if(p.y<55){
      const ix=Math.floor(p.x/7),iz=Math.floor(p.z/7)
      for(let j=-4;j<=4;j++)for(let i=-4;i<=4;i++){
        if(i*i+j*j>20)continue
        const local=this.colonies.duff(ix+i,iz+j)
        local.visit(views,p,draw,this.cuts)
      }
    }
    for(const key of layers)for(const set of this.sets[key])set.end()
    this.generation++
  }
}
const amber=new T.Color(1.384,.789,.326)
const floorGreen=new T.Color(.846,.861,.823)
const sedge=new T.Color(1.091,.967,.891)
