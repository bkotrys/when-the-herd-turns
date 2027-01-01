import * as T from 'three'
import { fieldNotes } from './field-notes.ts'
import { World,step } from './sim/world.ts'
import { species } from './sim/species.ts'
import { loadModel } from './models.ts'
import type { Input } from './controls/input.ts'
import { CameraRig } from './controls/camera.ts'
import { Overlay } from './controls/overlay.ts'
import { Rig } from './render/pose.ts'
import { coverAnimals } from './render/body-shadow.ts'
import { Budget, grades, pixelRatio } from './render/budget.ts'
import { terrainMaps } from './render/soil.ts'
import { prepareAtlas } from './render/leaves.ts'
import {releaseThread} from './render/preload.ts'
import {checkGraphics,protectSession} from './render/session.ts'
import { Landscape } from './render/landscape.ts'
import { distance, mix } from './math.ts'
import { ValleyAudio } from './audio/valley.ts'

export class Game {
  renderer:T.WebGLRenderer
  scene=new T.Scene()
  private maps=[terrainMaps(),prepareAtlas()]
  private models=species.map(async k=>[k,await loadModel(k)] as const)
  world=new World()
  lens=new CameraRig()
  overlay=new Overlay(code=>{
    if(!this.paused)this.sound.wake()
    this.key(code)
  })
  // Permanent history IDs need not keep a whole skeleton alive.
  rigs:(Rig|undefined)[]=[]
  private bodies:Rig[]=[]
  input:Input
  terrain!:Landscape
  paused=false
  muted=false
  sound=new ValleyAudio()
  accumulator=0
  last=0
  firstDraw=0
  budget=new Budget()
  scale=1
  private spawn=()=>{}
  private record?:ReturnType<typeof fieldNotes>
  static open(canvas:HTMLCanvasElement,input:Input){
    const renderer=new T.WebGLRenderer({canvas,powerPreference:'high-performance',antialias:false})
    // Fail before allocating the model and landscape workers. A device
    // without HDR cannot render the linear intermediate buffers at all.
    checkGraphics(renderer)
    return new Game(renderer,input)
  }
  private constructor(renderer:T.WebGLRenderer,input:Input){
    this.input=input
    this.renderer=renderer
    this.lens.camera.layers.enable(1)
    this.renderer.shadowMap.enabled=true
    this.renderer.shadowMap.type=T.PCFShadowMap
    this.renderer.toneMapping=T.ACESFilmicToneMapping
    this.renderer.toneMappingExposure=1.13
    performance.mark('valley.world')
    input.connect({
      key:code=>this.key(code),
      guide:toggle=>this.overlay.strip.guide(toggle),
      look:(x,y)=>this.lens.look(x,y,this.world),
      zoom:x=>this.lens.zoom(x),
      select:()=>{
        if(this.lens.subject<0)return
        const a=this.lens.target(this.world)
        if(a)this.world.possess(a.id)
        else this.overlay.show('Look at a nearby animal')
      },
      wake:()=>this.sound.wake(),
      isPaused:()=>this.paused,
      pause:()=>{
        if(this.paused)return false
        this.paused=true
        this.world.playerAnimal.queued=false
        this.sound.pause(true)
        this.input.clear()
        return true
      },
      resume:()=>{this.last=performance.now();this.paused=false;this.sound.pause(false)}
    })
    this.resize()
    performance.mark('valley.connected')
    window.addEventListener('resize',()=>this.resize())
  }
  key(code:string) {
    const w=this.world
    if(code.startsWith('Digit')){
      const k=species[Number(code.slice(-1))-1]
      if(k&&!w.select(k))this.overlay.show('No survivors of this species')
    }
    switch(code){
      case 'KeyV': this.lens.viewpoint(w);break
      case 'KeyI': this.overlay.strip.toggle();break
      case 'KeyO': w.observe();break
      case 'KeyP': w.peace();this.overlay.show(w.peaceful?'Peaceful · attacks off':'Hunting and defense on');break
      case 'KeyM': w.survival=!w.survival;this.overlay.show(w.survival?'Survival':'Exploration');break
      case 'KeyK': this.muted=!this.muted;this.sound.mute(this.muted);this.overlay.show(this.muted?'Sound off':'Sound on');break
    }
  }
  quality(level:number){
    const {ratio,shadow,mirror,range,samples}=grades[level]
    const {sky,frame,forest,understorey}=this.terrain
    const light=sky.sun.shadow
    if(light.mapSize.x!==shadow){
      light.map?.dispose()
      light.map=null
      light.mapSize.set(shadow,shadow)
      light.normalBias=.026*Math.sqrt(3072/shadow)
    }
    forest.reach=understorey.reach=range
    forest.previous.setScalar(1e6)
    understorey.previous.setScalar(1e6)
    sky.params.reliefDetail.value=level===0?1:level===1?.71:0
    frame.mirrorScale=mirror
    frame.rayQuality.set(level===0?1:level<3?.74:0,level<3?1:level===3?.67:0)
    frame.water.stagger=level>0
    frame.water.uniforms.waterDetail.value=level<2?1:0
    frame.sampling(samples,level<2)
    // Keep the presentation buffer and the HUD fixed. Changing the
    // canvas width while the GPU is busy can drain several queued frames.
    this.scale=ratio
    this.renderer.domElement.dataset.renderScale=String(ratio)
  }
  resize(){
    const w=window.innerWidth,h=window.innerHeight
    this.renderer.setDrawingBufferSize(w,h,pixelRatio(w,h,window.devicePixelRatio,1))
    this.lens.resize(w,h)
    if(this.paused&&this.firstDraw&&!this.input.suspended)this.compose()
  }
  async start(progress:(amount:number)=>void){
    let loaded=0
    // Each asset advances the bar. Keep all groups concurrent and reserve
    // the last steps for rig creation and the first successful frame.
    const ready=<T>(asset:T)=>{
      progress(.25+.55*++loaded/(this.models.length+this.maps.length+1))
      return asset
    }
    const decoded=new Set<T.Texture>()
    const upload=async(textures:Iterable<T.Texture>)=>{
      for(const map of textures){
        decoded.add(map)
        this.renderer.initTexture(map)
        await releaseThread()
      }
    }
    const maps=this.maps.map(async group=>ready(await upload(await group)))
    const models=Promise.all(this.models.map(async model=>{
      const pair=await model
      // Upload decoded skins while the rest of the valley is loading.
      // Waiting until an animal first appears in a reflection can stall a
      // handoff for several frames. Mesh clones reuse these exact textures.
      const maps=new Set<T.Texture>()
      pair[1].scene.traverse(o=>{
        if(!(o instanceof T.Mesh)||!(o.material instanceof T.MeshStandardMaterial))return
        const m=o.material
        for(const t of [m.map,m.normalMap,m.roughnessMap,m.metalnessMap,m.aoMap])if(t)maps.add(t)
      })
      await upload(maps)
      return ready(pair)
    })).then(entries=>{
      performance.mark('valley.models')
      return new Map(entries)
    })
    const landscape=releaseThread().then(()=>{
      this.terrain=new Landscape(this.scene,this.world,this.renderer)
      performance.mark('valley.terrain')
      return this.terrain.ready.then(ready)
    })
    const [assets]=await Promise.all([models,...maps,landscape] as const)
    performance.mark('valley.scenery')
    const spawnUntil=(end:number)=>{
      while(this.rigs.length<end){
        const a=this.world.animals[this.rigs.length]
        if(a.retired){this.rigs.push(undefined);continue}
        const rig=new Rig(assets.get(a.kind)!,a)
        if(a.bornAt>=0)rig.feet.elevation=this.world.broods.floor
        this.rigs.push(rig)
        this.bodies.push(rig)
        if(a.species.diet==='fish')this.terrain.silver.carriers.push(rig)
        if(a.species.diet==='fern'||a.species.diet==='crown')this.terrain.crops.grazers.push(rig)
        this.scene.add(rig.root)
      }
    }
    this.spawn=()=>spawnUntil(this.world.animals.length)
    const manual=import.meta.env.DEV&&new URLSearchParams(location.search).has('fixed')
    const count=this.world.animals.length
    for(let i=0;i<count;i+=6){
      await releaseThread()
      spawnUntil(Math.min(i+6,count))
      progress(.8+.116*this.rigs.length/count)
    }
    if(new URLSearchParams(location.search).has('sample'))this.record=fieldNotes(this)
    performance.mark('valley.bodies')
    await releaseThread()
    await this.terrain.frame.prepare(this.renderer,this.scene,this.lens.camera,t=>progress(.916+.056*t))
    performance.mark('valley.shaders')
    progress(.972)
    await releaseThread()
    this.render(0)
    if(this.renderer.getContext().isContextLost())throw Error('Graphics reset during loading')
    this.last=this.firstDraw=performance.now()
    protectSession(this.renderer,()=>{
      this.input.suspended=true
      this.input.pausedByTab=false
      this.world.playerAnimal.queued=false
      this.input.clear()
      this.paused=true
      this.sound.pause(true)
      if(this.input.locked)document.exitPointerLock()
      this.terrain.frame.release(this.renderer,this.scene,decoded)
    },async valid=>{
      const {frame,sky}=this.terrain
      await sky.radiance.load(this.renderer,this.scene)
      for(const map of decoded){
        if(!valid())return
        this.renderer.initTexture(map)
        await releaseThread()
      }
      if(!valid())return
      await frame.prepare(this.renderer,this.scene,this.lens.camera,()=>{},grades[this.budget.level].samples)
      if(!valid())return
      this.resize()
      this.compose()
      if(!valid())return
      this.last=performance.now()
      this.input.suspended=false
      this.frame(0)
    })
    performance.mark('valley.first-draw')
    if(import.meta.env.DEV) Object.assign(window,{game:this,ready:true})
    let live=false
    if(!manual)this.renderer.setAnimationLoop(time=>{
      if(this.input.suspended)return
      const elapsed=(time-this.last)*.001
      if(!this.paused&&this.budget.sample(elapsed))this.quality(this.budget.level)
      const dt=Math.max(0,Math.min(.1,elapsed))
      this.last=time
      this.frame(dt)
      if(this.world.ticks>0&&!live){live=true;performance.mark('valley.live')}
    })
  }
  frame(dt:number){
    if(!this.paused){
      this.accumulator+=dt
      while(this.accumulator>=step-1e-8){
        const c=this.input.sample()
        this.lens.input(this.world,c,step)
        this.world.tick(c,step)
        this.lens.after(this.world,c)
        this.accumulator-=step
      }
      this.render(dt)
    }
    const held=this.input.held, aim=held.has('KeyQ')
    const target=aim?this.lens.target(this.world):undefined
    const help=this.overlay.strip.update(this.world,this.input,this.lens.follow,this.paused,aim,!!target)
    this.overlay.update(this.world,this.paused,help,aim,target,this.lens.reticle,dt,this.lens.follow)
  }
  render(dt:number) {
    this.spawn()
    const w=this.world, p=w.playerAnimal
    w.viewpoint=this.lens.camera.position
    const alpha=this.accumulator/step
    const focus=w.observer?this.lens.camera.position:p
    const changing=this.lens.transition>0||this.lens.subject!==p.id
    const range=grades[this.budget.level].range
    for(let i=0;i<this.bodies.length;i++) {
      const rig=this.bodies[i],a=rig.animal
      if(a.retired){
        this.bodies.splice(i--,1)
        this.rigs[a.id]=undefined
        const {silver,crops}=this.terrain
        silver.carriers=silver.carriers.filter(r=>r!==rig)
        crops.grazers=crops.grazers.filter(r=>r!==rig)
        rig.dispose()
        continue
      }
      const d0=distance(a,focus)
      const d=changing?Math.min(d0,distance(a,this.lens.camera.position)):d0
      rig.root.visible=d<205||a===p
      if(!rig.root.visible)continue
      const detailRange=a===p&&!w.observer?0:d+Math.max(0,d-15)*(1/range-1)
      rig.silhouette.update(detailRange,a.size)
      if(d<48 || a===p || w.time-rig.lastUpdate> (d<95?.033:.096))rig.update(w.time,d<32||a===p,alpha,w.weather.light)
    }
    for(const rig of this.bodies){
      const a=rig.animal
      if(!rig.root.visible||rig.lastUpdate!==w.time)continue
      if(a.kind==='rex'&&distance(a,focus)<32)rig.clearSnout(this.bodies,w.time)
      if(a.biteContact){
        const victim=this.rigs[a.biteTarget]
        if(victim?.root.visible)rig.pinBite(victim,w.time)
      }else if(a.action==='eat'&&a.species.diet==='meat'){
        const food=w.habitat.food[a.foodId]
        if(food?.type!=='carrion'||food.source<0)continue
        const body=this.rigs[food.source]
        if(body?.root.visible&&body.lastUpdate===w.time)rig.pinMeal(body)
      }
    }
    this.terrain.mouthfuls.update(this.bodies,w.time)
    this.lens.rigs=this.bodies
    this.lens.update(w,this.rigs[p.id]!,dt)
    coverAnimals(this.bodies,this.lens.camera.position)
    const events=w.consume()
    this.record?.(events)
    const legs=this.terrain.frame.water.wakes.legs
    legs.length=0
    for(const rig of this.bodies){
      if(rig.root.visible&&distance(rig.animal,this.lens.camera.position)<44)
        rig.runoff.update(w,rig,events,legs)
    }
    this.terrain.leaves.partCrowns(this.bodies,this.lens.camera)
    this.terrain.update(w,this.lens.camera,events,w.observer?this.lens.follow:!this.lens.first)
    this.compose()
    this.sound.update(w,this.lens.camera,events)
  }
  compose(){
    const actor=this.world.playerAnimal
    const span=distance(actor,this.lens.camera.position)
    const close=this.lens.first&&!this.world.observer
    let dioptres=close?.354:this.world.observer?.095:1/Math.max(3,span*1.78)
    if(this.lens.headWeight>0)dioptres=mix(dioptres,1/Math.max(.4,this.lens.faceDistance),this.lens.headWeight)
    const p=this.lens.camera.position
    if(!this.world.observer&&actor.focus>.001&&actor.scentTarget){
      const f=actor.scentTarget
      const range=Math.hypot(p.x-f.x,p.y-f.y,p.z-f.z)
      dioptres=mix(dioptres,1/Math.max(1.14,range),actor.focus)
    }
    if(this.lens.peck>0&&actor.goal){
      const f=actor.goal
      dioptres=mix(dioptres,1/Math.max(.285,Math.hypot(p.x-f.x,p.y-f.y,p.z-f.z)),this.lens.peck)
    }
    const aperture=close?.000677:this.world.observer?.00118:.00151
    this.terrain.particles.mesh.material.uniforms.px.value=1/Math.max(1,Math.floor(this.renderer.domElement.height*this.scale))
    this.terrain.frame.glass.set(dioptres,aperture*(1+actor.focus*.661))
    this.terrain.frame.temporal.reduced=this.lens.reduced||this.lens.transition>0
    this.terrain.soil.prints.render(this.renderer,this.lens.camera)
    this.terrain.soil.contacts.render(this.renderer,this.lens.camera,this.bodies,this.world)
    this.terrain.soil.morph.begin(this.lens.camera.position)
    this.terrain.frame.render(this.renderer,this.scene,this.lens.camera,this.scale)
    for(const rig of this.bodies)if(rig.root.visible)rig.skin.impacts.pressure.remember()
    this.terrain.soil.morph.remember()
    this.terrain.leaves.remember()
  }
}
