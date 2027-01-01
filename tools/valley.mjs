import {desktop} from './browser.mjs'

const label=process.argv[2]||'world'
const cameras=process.argv[3]||'start,left,ford,south,mud,overview'
const clocks=process.argv[4]||'0'
const width=Number(process.env.WIDTH)||1312
const animals=['rex','trike','raptor','brachio','ptera','anky','para','stego','spino']
const named={
  profile:[1.49,4.14,16.3,-1.25,4.22,17.41,47],
  skull:[2.69,5.83,11.31,-.926,5.52,14.61,35],
  closeEye:[.14,6.105,14.536,-.88,6.133,14.501,40],
  throat:[.37,4.4,11.16,-1.27,5.18,14.27,44],
  hips:[1.798,3.8,20.13,-1.5,3.944,18,51],
  ribs:[.18,4,16.16,-1.18,4.23,17,51],
  mirror:[-6.57,4.71,17.16,-.87,4.449,16.22,51],
  casque:[-2.61,2.4,5.97,-.21,2.1,4.33,46],
  skin:[2.74,1.56,6.639,-.11,2.26,4.331,47],
  mantle:[1.8,2.56,2.716,-.14,2.75,4.193,48],
  face:[-1.42,2,7.99,-.48,2.33,4.774,44],
  columns:[16,4.761,-13.84,10.64,4.81,-18.663,57],
  archer:[16.4,11.93,-15.58,17.1,11.84,-18.83,44],

  nest:[-10.23,2.184,24.38,-10.28,1.861,23,49],
  shell:[-9.536,1.916,23.364,-10.038,1.667,23.0,41],
  wings:[185.21,4.27,-66.37,186,3.722,-67,53],
  cradle:[4.783,1.592,-22.68,6,1.237,-22,56],
  brood:[-73,5.63,-54.4,-73,4.91,-56,49],
  perch:[-10.06,2.58,23.967,-10.086,1.82,23.066,48],
  mouse:[-4.691,1.31,16.56,-4.05,1.158,16.79,43],
  shrew:[-4.32,1.31,17.29,-4.0,1.146,16.79,51],
  pass:[-114,25.86,-78.6,-95,11.67,-71.96,53],
  scout:[-79,13.21,-69.43,-74,1.53,-45.42,51],
  rocks:[-106,19.36,-75.1,-124,21.04,-76,53],
  west:[-74,3.54,-44.3,-75,2.1,-60,54],
  ford2:[-69,12.16,-21.6,-76,0,-29,54],
  verge:[37,5.1,-33.5,45,2,-23.7,51],
  fur:[-3.72,1.21,17.56,-4.01,1.147,16.79,55],
  quarry:[-5.06,1.34,16.86,-4.04,1.11,16.79,43],
  hider:[-4.071,1.23,17.313,-4.109,1.18,16.858,38],
  stalker:[-4.1,1.297,17.54,-6.8,1.476,14.4,45],
  talon:[-4.19,1.561,18.3,-4.21,1.27,16.75,49],
  shelfLight:[167,5.51,-25,186,-.88,-22,58],
  shelfCross:[147,11,-24,168,4,-35.6,58],
  flat:[197,1.8,-18,216,.86,-16,56],
  grass:[88,1.95,37,85,1.16,37.9,51],
  bright:[12,2.4,-1,35,-1,5,53],
  coastline:[208.1,-2.61,-22.3,209.6,-1.89,-30.13,61],
  blue:[199,-1.35,7.91,201.39,-.42,6.69,57],
  red:[196.54,-1.93,6.91,199,-.41,6.6,61],
  shoal:[13,3.8,5,14,-.27,1.52,49],
  run:[9.6,1.4,2,14,-.23,1.8,37],
  fish:[13.63,-.433,1.2,15,-.22,2.1,57],
  shrimp:[12.61,-.241,1.1,13.69,-.22,2.25,41],
  school:[195,8.2,16.3,201,0,7,48],
  herrings:[197.6,-.41,7.47,201,-.21,6.53,43],
  corridor:[169,5,-12,198,-.13,-13,46],
  bend:[4.85,1.46,6.12,8.36,.1,3.7,51],
  weir:[9.06,.87,1.1,8.4,.136,3.8,59],
  sip:[-5,.61,-3,1,.75,2,43],
  contact:[-3.8,.821,4.7,0,.32,1,37],
  current:[-5,1.17,4.7,1,.29,1,45],
  trail:[-4.1,5.51,13,-.56,.54,13,57],
  claw:[.17,1.81,12.41,.2,.43,10.81,43],
  rear:[3.5,2.4,6,-.6,.69,15,51],
  mudbank:[-1.6,1.03,11,.2,.4,7,48],
  eyelevel:[1.1,1.83,20,-1.7,.54,12,42],
  calf:[4,1.13,7,4,.65,-1,46],
  waves:[-3,.6,5.1,0,.08,4.3,36],
  sub:[-12,-.33,1,-5,.2,0,73],
  drift:[192,-1.3,1,202,-.3,3,68],
  rain:[-1.2,3.8,14,0,.5,-6,42],
  fallen:[-10.21,1.36,5.7,-6.61,.12,2.4,49],
  slap:[-6,1.13,8,-9,.25,4,43],
  stone:[6.5,1.69,12.5,9,.9,10,57],
  mat:[-9,1.8,17,-8,.9,16,56],
  amber:[1,5,39,9,1,25,53],
  thicket:[26,4.7,35,16,2,28,58],
  spruce:[-17,2.77,-26,-9,.5,-18,53],
  whorl:[47.39,12.943,-35.297,52.355,12.355,-35.328,67.989],
  browsing:[34.402,11.56,-36.205,37.535,10.201,-32.552,51.069],
  stalking:[31.169,2.296,28.351,26.284,1.244,28.154,54.48],
  fissure:[-207.83,55.25,-78.8,-213.81,58.625,-80.74,63],
  ledgePine:[-126.69,5.11,21.736,-123.816,4.76,23.091,60],
  ledgeSouth:[-122.271,3.349,21.749,-124.201,4.349,22.657,68],
  gully:[236.919,9.663,-149.79,236.622,10.267,-146.915,61],
  burr:[18.222,19.624,98.304,16.923,20.44,99.911,63],
  cedarRoot:[15.719,20.052,97.52,16.119,20.275,99.854,58],
  stilt:[190.295,19.819,-188.927,192.711,20.151,-186.858,55],
  drop:[228.098,2.139,-169.269,227.942,2.308,-171.291,43],
  sink:[170.145,27.866,104.105,170.287,27.999,102.927,50],
  trackway:[-127.917,25.607,-72.178,-128.482,26.166,-70.527,51],
  rootTrail:[9.178,2.585,21.989,7.311,2.27,24.029,61],
  forefoot:[-6.071,2.358,18.336,-5.015,2.031,21.11,50],
  snout:[5.3033,5.8226,11.9654,14.695,4.2276,15.0072,67.9893],
  rhizome:[11.26,1.173,17.72,12.32,.932,18.922,49],
  mantleFern:[12.722,1.793,18.082,12.31,1.29,18.96,53],
  stipe:[11.357,2.483,18.344,12.422,2.576,19.038,48],
  veil:[10.959,3.44,17.634,12.364,4.112,18.723,43],
  thatch:[11.323,2.32,14.921,12.586,3.941,19.288,62],
  plume:[6.088,6.395,13.946,12.188,4.072,18.911,55],
  king:[9.276,3.519,12.246,12.328,2.894,19.241,59],
  brushwood:[13.959,.957,19.064,12.411,.995,19.042,36],
  fringe:[5.875,1.49,20.72,4.251,1.494,21.14,48],
  rosette:[2.839,2.949,19.623,4.031,4.321,21.18,61],
  tuft:[-6.841,1.517,18.442,-4.949,1.718,21.091,51],
  bole:[7.98,2.898,24.22,7.2,2.856,24.69,47],
  fibre:[7.688,3.027,24.521,7.498,3.008,24.886,38],
  knots:[7.39,3.26,23.694,7.449,3.281,24.75,58],
  buttress:[8.488,2.113,23.644,7.458,1.959,24.601,62],
  plates:[5.51,2.92,24.617,7.298,3.538,24.737,55],
  riverBark:[-17.37,2.356,15.267,-17.176,2.302,15.859,56],
  cypress:[-16.156,1.874,15.482,-16.837,1.891,15.779,45],
  snag:[-13.711,1.541,3.087,-13.534,1.731,3.76,59],
  fallenBark:[-13.14,.656,3.44,-13.524,.62,3.872,41],
  sprig:[4.931,2.195,21.03,4.339,2.19,21.168,54],
  breaks:[-25.488,1.924,.717,-24.733,1.927,.54,59],
  pines:[-5,3.52,-17,1,1,-29,67],
  wild:[-11,6,36,6,1,24,64],
  fork:[-12,2.76,-19,-17,2.1,-24,67],
  roots:[-16,1.49,-21,-17,.651,-24,63],
  sand:[1.28,1.3,12,1.7,.39,9.7,48],
  silt:[2.189,.815,10.994,2.526,.321,9.79,46],
  print:[-.327,.949,12,.1,.547,11,45],
  tread:[-5,1.065,13,-4.491,.763,12.41,47],
  outcrop:[-7,1.106,12,-7.59,.66,11.44,53],
  basin:[.24,.551,9,-.368,.177,8.6,49],
  shoals:[-.671,.399,8.24,-.305,.03,7.691,53],
  forestFloor:[-6,1.841,21,-5.63,1.299,20.218,58],
  stones:[3,.961,12,2.461,.454,11.226,48],
  ripple:[-14,.769,-21,-14.296,.214,-21.76,46],
  detritus:[-7,1.389,16,-7.813,.937,15.675,51],
  escarpment:[207,8.991,52,207.39,8.743,53.01,62],
  spit:[220,2.677,46,220.189,2.281,47.376,54],
  facing:[-.3,2.1,14,0,.2,6,47],
  left:[-7,1.8,12,1,1.7,-6,57],
  ford:[-8,3.8,6,2,1.1,-3,53],
  low:[1.4,.53,5,0,1.37,0,51],
  south:[4,3.8,-9,-3,2.4,19,51],
  mud:[-.9,1.49,11,-.8,.0,7,61],
  gravel:[-12,.75,12,-13,.17,6,57],
  forest:[-10,1.6,18,-6,1.1,13,51],
  ground:[-6,2.52,21,-4,1.57,22,59],
  fern:[-4.9,1.32,13,-5.8,1.06,11,45],
  neck:[7,10,-10,16,9,-18,53],
  under:[9,2,-14,12,7,-19,62],
  rim:[-59,23,-75,0,2,0,54],
  overview:[-26,33,45,5,2,-5,54],
  east:[-31,9,-16,10,2,6,62],
  high:[-48,62,99,31,9,10,64],
  peak:[-51,42,-43,73,99,-593,51],
  gorge:[-171,19,29,-215,9,20,60],
  cascade:[-184,7,24,-213,14,9,67],
  pool:[-198,1.32,16,-212,11,8,83],
  shelf:[-203,5.63,1,-208,3,7,61],
  fall:[-189,18,12,-210,13,6,78],
  wall:[-183,32,8,-212,17,7,63],
  fallsWide:[-153,43,50,-211,13,9,61],
  lip:[-218,31.12,4,-211,28.5,10,57],
  third:[-211,6,5,-205,6,19,77],
  bowl:[-208,1.39,8,-208,24,7,73],
  wetland:[70,24,66,136,1,48,63],
  lagoon:[150,33,-40,216,8,2,62],
  coast:[254,17,-26,203,8,-35,66],
  apex:[-181,69,-37,-43,7,4,70],
  sun:[-3,5,17,51,13,-64,51],
  wide:[-16,43,73,71,99,-175,76],
  eastSky:[92,34,-63,176,59,-40,69],
  sky:[31,38,-55,147,176,67,67],
  dusk:[33,27,-10,-14,44,57,62],
  ember:[-139,82,-149,42,128,-597,49],
}
await desktop(async ({page,shot})=>{
  console.log(await page.evaluate(()=>[window.game.firstDraw.toFixed(1),window.game.renderer.info.render]))
  if(process.env.KEYS)for(const k of process.env.KEYS.split(','))await page.keyboard.down(k)
  const ticks=process.env.TICKS?.split(',').map(Number)
  for(const tick of ticks||[0]){
    if(tick>0){
      const samples=await page.evaluate(t=>{
        const g=window.game
        const hits=[]
        while(g.world.ticks<t){
          g.frame(1/60)
          const ring=g.terrain.frame.water.wakes.waves.at(-1)
          if(ring&&Math.abs(ring.start-g.world.time)<.001&&ring.silt>.01)hits.push([g.world.ticks,ring.x.toFixed(2),ring.z.toFixed(2)])
        }
        return hits
      },tick)
      console.log(tick,samples.slice(-5))
    }
  if(process.env.NO_BOUNCE)await page.evaluate(()=>{window.game.terrain.frame.exchange.value=0})
  for(const time of clocks.split(',')){
    if(Number(time)!==0)await page.evaluate(t=>{
      const g=window.game
      const weather=g.world.weather
      const snapshot=new weather.constructor()
      for(let f=0;f<=Math.floor(t*24);f++)snapshot.update(f/24,1/24)
      Object.assign(weather,snapshot)
    },Number(time))
    for(const frame of cameras.split(',')){
      if(frame!=='start'&&!named[frame]&&!animals.includes(frame))throw Error(frame)
      const metrics=await page.evaluate(([pose,time,body,study])=>{
        const g=window.game,c=g.lens.camera,w=g.world
        const camera=c.clone()
        const initial=w.time
        if(time!==0){
          w.time=time
        }
        if(body){
          const a=w.animals.find(a=>a.kind===body)
          const radius=a.species.radius,chest=a.species.chest
          const eye=a.at(2.42*radius,chest+.61*radius,3.83*radius)
          const point=a.at(.88*radius,chest)
          pose=[eye.x,eye.y,eye.z,point.x,point.y,point.z,45]
          const rig=g.rigs[a.id]
          rig.silhouette.update(0,a.size)
          rig.update(time,true,0,w.weather.light)
        }
        if(study)for(const rig of g.rigs){
          if(!rig)continue
          rig.skin.surface.x=w.weather.wet*(1-.63*rig.animal.shelter)
          rig.skin.bankLight.x=w.weather.light
        }
        if(pose){
          c.position.fromArray(pose)
          c.lookAt(...pose.slice(3,6))
          c.fov=pose[6]
          c.updateProjectionMatrix()
          c.updateMatrixWorld(true)
        }
        const start=performance.now()
        for(let i=0;i<31;i++)g.terrain.update(w,c)
        if(g.compose)g.compose()
        else{
          g.renderer.toneMappingExposure=g.terrain.sky.exposure
          g.renderer.render(g.scene,c)
        }
        const r=g.renderer.info.render
        w.time=initial
        c.copy(camera)
        return [r.calls,r.triangles,(performance.now()-start).toFixed(1)]
      },[named[frame]??null,Number(time),animals.includes(frame)?frame:null,!!process.env.SKIN_LIGHT])
      console.log(time,frame,...metrics)
      await shot([label,frame,clocks.includes(',')?time:'',ticks?tick:0].filter(Boolean).join('-'))
    }
  }}
},{width,height:Math.round(width*.5625)})
