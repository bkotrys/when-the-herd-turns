// Trace the actual lens against animated triangles during changes of body.
// Two rays hitting the back faces on their way out are evidence of penetration.
// Run with node --experimental-strip-types tools/eye-clearance.mjs
import {neutral} from '../src/sim/animal.ts'
import {World,step} from '../src/sim/world.ts'
import * as math from '../src/math.ts'
import * as T from 'three'
import {readRig} from './measure-rigs.mjs'
import {Rig} from '../src/render/pose.ts'
import {CameraRig} from '../src/controls/camera.ts'
const names={
  rex:'tyrannosaurus-rex',trike:'triceratops',raptor:'velociraptor',brachio:'brachiosaurus',
  ptera:'pteranodon',anky:'ankylosaurus',para:'parasaurolophus',stego:'stegosaurus',spino:'spinosaurus'
}
const models={}
for(let [k,path] of Object.entries(names)){
 const m=await readRig(path)
 models[k]={scene:m.scene,clips:new Map(m.animations.map(clip=>[clip.name,clip])),speeds:new Map()}
}

const rays=[new T.Vector3(.13,.96,.092).normalize(),new T.Vector3(-.25,-.68,.78).normalize()]
const ray=new T.Raycaster()
function inside(c,rig){
 const a=rig.animal
 if(math.distance(c.position,a)>a.size*(a.kind==='brachio'?10:6))return false

 for(const name of ['Head_1','Body']){
   const b=rig.meshes.get(name)
   if(!b)continue
   if(name==='Head_1'&&rig.bones.get('Head').getWorldPosition(new T.Vector3()).distanceTo(c.position)>a.size*2.7)continue
   b.skeleton.update()
   b.material.side=T.DoubleSide
   let count=0
   for(const v of rays){
     ray.set(c.position,v)
     const [first]=ray.intersectObject(b,false)
     if(!first||!first.face||first.face.normal.transformDirection(b.matrixWorld).dot(v)<0)break
     count++
   }
   if(count===2)return name
 }
}
for(const route of ['eyes','survive','peace','defend','self','release','raptor','eye2eye','eye2high']){
 const w=new World()
 const lens=new CameraRig(),camera=lens.camera,p=new T.Vector3(),q=new T.Quaternion()
 lens.resize(1440,810)
 const rigs=w.animals.filter(a=>a.id<8||a.id===27).map(a=>new Rig(models[a.kind],a))
 lens.rigs=rigs
 let count=0,occ=[],max=0,angle=0,peak=0,tw=0
 for(let i=0;i<=(route==='survive'?397:route==='defend'?333:255);i++){
   const eyes=['eyes','self','release','raptor','eye2eye','eye2high'].includes(route)
   const part=route==='defend'
   if(i===2&&eyes)lens.viewpoint(w)
   if(i===79&&route==='raptor')w.select('raptor')
   if(i===154&&part)w.possess(1)
   if(i===185){
     if(route==='release')w.observe()
     else if(route==='self')lens.viewpoint(w)
     else if(route==='eye2high')w.select('brachio')
     else if(!part)w.select('trike')
     if(route==='peace')w.peace()
   }
   const az= Math.PI-.17-46*.00315
   const keys=part?i>60&&i<=147?{thrust:1,run:true}:i>=177&&i<=212?{primary:i<212,release:i===212}:{}:
     i>1&&i<=184?{thrust:1,run:i<=162,pressed:i===163,azimuth:route==='eyes'?undefined:az}:{}
   if(i>0)w.tick({...neutral(),...keys})
   for(const r of rigs)r.update(w.time)
   lens.update(w,rigs.find(r=>r.animal.id===w.player),step)
   const move=p.distanceTo(camera.position),turn=q.angleTo(camera.quaternion)
   if(i>0&&move>max){max=move;peak=i}
   if(i>0&&turn>angle){angle=turn;tw=i}
   p.copy(camera.position);q.copy(camera.quaternion)
   if(!(i>181&&i<246||i<24&&eyes||route==='survive'&&i>310||part&&i>154&&i<208||route==='raptor'&&i>79&&i<137))continue
   for(const r of rigs){
     if(r.animal.id>2&&r.animal.id!==w.player&&r.animal.id!==6)continue
     const b=inside(camera,r)
     if(!b)continue
     count++
     occ.push([i,r.animal.id+b[0]].join(':'))
   }
 }
 if(count)process.exitCode=1
 console.log(route,'peak',max.toFixed(2),peak,angle.toFixed(3),tw,'inside',count,occ.slice(0,22).join(' '))
}

// Inhabit each species at rest. Move through the orbit, into the socket,
// then back out while eating, wading, banking or intercepting.
for(const kind of Object.keys(names)){
 const w=new World()
 w.select(kind)
 const a=w.playerAnimal
 const lens=new CameraRig()
 lens.resize(1920,1080)
 const rigs=w.animals.filter(b=>b===a||math.distance(a,b)<14)
   .map(b=>new Rig(models[b.kind],b))
 lens.rigs=rigs
 const actor=rigs.find(r=>r.animal===a)
 const occ=[]
 for(let i=0;i<136;i++){
   if(i===21||i===90)lens.viewpoint(w)
   if(i>0)w.tick({...neutral(),thrust:i<59?.53:0,steer:i<36?.4:0,
     use:i>=62&&a.species.diet==='fern',pressed:i===59&&a.species.diet!=='fern'})
   for(const r of rigs)r.update(w.time)
   lens.update(w,actor,step)
   for(const r of rigs){
     const surface=inside(lens.camera,r)
     if(surface)occ.push(i+':'+r.animal.id+surface[0])
   }
 }
 if(occ.length)process.exitCode=1
 console.log(kind,'eye & shoulder, inside',occ.length,occ.slice(0,20).join(' '))
}
