import * as T from 'three'
import { Mouthfuls } from './mouthful.ts'
import { Crops } from './crops.ts'
import { Leaves } from './leaves.ts'
import { crags } from './scree.ts'
import { Driftwood } from './driftwood.ts'
import { Groundcover } from './groundcover.ts'
import { Forest } from './stands.ts'
import { Nursery } from './nursery.ts'
import { SmallGame } from './scurry.ts'
import { Soaring } from './soaring.ts'
import { Silver } from './silver.ts'
import { Spray } from './spray.ts'
import { Discharge } from './lightning.ts'
import { Airborne } from './rain.ts'
import { Spindrift } from './spindrift.ts'
import { stacks } from './stacks.ts'
import { headlands } from './headlands.ts'
import { Uplands } from './uplands.ts'
import { vent } from './vent.ts'
import { Whitewater } from './whitewater.ts'
import { Views } from './visibility.ts'
import { Frame } from './frame.ts'
import { Sky } from './sky.ts'
import {releaseThread} from './preload.ts'
import { Soil } from './soil.ts'
import type { World } from '../sim/world.ts'
import type { Signal } from '../sim/animal.ts'

export class Landscape {
  views=new Views()
  sky:Sky
  soil:Soil
  frame:Frame
  rapids:Whitewater
  particles:Airborne
  storm:Discharge
  spray:Spray
  silver:Silver
  soaring!:Soaring
  spindrift!:Spindrift
  mouthfuls:Mouthfuls
  small:SmallGame
  nursery:Nursery
  leaves:Leaves
  debris:Driftwood
  forest!:Forest
  uplands!:Uplands
  understorey!:Groundcover
  crops!:Crops
  ready:Promise<unknown>
  constructor(scene:T.Scene,world:World,renderer:T.WebGLRenderer) {
    this.sky=new Sky(scene,renderer)
    const light=this.sky.skylight.load(world.habitat.obstacles)
    this.soil=new Soil(scene,this.sky,world.habitat)
    scene.add(vent(this.sky,this.soil.mountainMap))
    this.frame=new Frame(this.sky,this.soil)
    this.rapids=new Whitewater(scene,this.sky)
    this.storm=new Discharge(scene)
    this.particles=new Airborne(this.frame.composite,this.sky,this.soil.shelter,
      this.frame.water.uniforms.diving,this.frame.temporal.reprojection)
    this.mouthfuls=new Mouthfuls(scene)
    this.silver=new Silver(scene,world.shoals.fish.length)
    this.small=new SmallGame(scene)
    this.nursery=new Nursery(scene,world,this.sky.params.worldNoise.value)
    const near=this.nursery.nests[0]
    // The first turn towards the herd can reveal the entire gorge.
    // Upload its stationary joints with the rest of the waterfall.
    this.frame.prime(this.soil.cliff,...this.rapids.group.children)
    if(near?.pieces.length)this.frame.prime(near.group.children[0],near.pieces[0].lower)
    this.spray=new Spray(scene,this.sky)
    this.debris=new Driftwood(scene,this.sky,world.habitat)
    this.leaves=new Leaves(this.sky,this.soil.prints)
    const flyers=Soaring.prepare(scene).then(group=>{this.soaring=group})
    const coast=stacks(scene,this.sky).then(arch=>{this.frame.prime(arch);return arch})
    const forest=Promise.all([Forest.prepare(world.habitat),this.leaves.ready]).then(async ([trees])=>{
      this.crops=new Crops(scene,this.leaves)
      this.forest=trees(scene,this.leaves)
      this.sky.range.populate(this.forest,this.leaves)
      await releaseThread()
      this.understorey=new Groundcover(scene,this.leaves,world.habitat,this.soil)
    })
    this.ready=Promise.all([coast,this.soil.ready,this.sky.ready,this.debris.ready,forest,light,flyers]).then(([rock])=>{
      this.spindrift=new Spindrift(scene,this.sky,rock.geometry)
      this.frame.prime(...this.spindrift.plumes)
      this.understorey.addCrags(crags(this.debris.props))
      const mountains=this.soil.mountainMap.value!.image.data as Uint8Array
      this.uplands=new Uplands(scene,this.leaves,mountains,rock.geometry)
      const depth=new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false})
      for(const bed of headlands(mountains)){
        const wall=new T.Mesh(bed,rock.material)
        wall.name='Coastal cliffs'
        scene.add(wall)
        this.frame.prime(wall)
        this.sky.range.scene.add(new T.Mesh(bed,depth))
      }
    })
  }
  update(w:World,camera:T.PerspectiveCamera,events:Signal[]=[],following=!w.observer){
    this.soil.update(camera.position)
    this.soil.prints.update(w,camera)
    this.sky.update(w,camera)
    this.leaves.update(w,camera,following)
    const {water,dry}=this.frame
    water.update(w,camera,events)
    const mirror=water.uniforms.mirrorWeight
    if(mirror.value>.004&&!this.soil.shoreline.needed(camera,w.weather.flood,water.wakes.peakLift,dry.height)){
      mirror.value=0
    }
    this.views.update(camera,this.sky.sun,water.uniforms)
    this.forest.update(w,camera,this.views)
    this.uplands.update(camera,this.views)
    this.understorey.update(camera,w.time,this.views)
    this.crops.update(w,camera)
    this.debris.update(camera,this.views)
    this.silver.update(w,camera)
    this.soaring.update(w)
    this.spindrift.update(camera)
    this.small.update(w,camera)
    this.nursery.update(w,camera)
    this.spray.update(w,camera,events)
    this.rapids.update(camera)
    this.storm.update(w.weather)
    this.particles.update(w,camera)
  }
}
