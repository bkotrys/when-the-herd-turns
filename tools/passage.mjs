import {desktop, beginCapture} from './browser.mjs'

const label=process.argv[2]||'trip'
const width=Number(process.env.WIDTH)||1440,height=Math.round(width*9/16)
const film=process.argv.includes('--film')
const walk=process.argv.includes('--walk')
const turn=a=>Math.atan2(Math.sin(a),Math.cos(a))
const heading=(p,x,z)=>Math.atan2(x-p.x,z-p.z)

await desktop(async ({page})=>{
  const k=page.keyboard,m=page.mouse
  const inspect=()=>page.evaluate(()=>{
    const g=window.game,a=g.world.playerAnimal
    return {t:g.world.time,id:a.id,x:a.x,y:a.y,z:a.z,yaw:a.yaw,lens:g.lens.yaw,bank:a.bank,
      lift:a.lift,speed:a.motion,vertical:a.vertical,hit:a.hit,catchId:a.catchId,brush:a.brushAt,
      stamina:a.stamina,swim:a.swim,collision:a.collision,action:a.action,air:a.air}
  })
  const held=new Set()
  async function key(key,enabled){
    if(held.has(key)===enabled)return
    if(enabled){held.add(key);await k.down(key)}
    else{held.delete(key);await k.up(key)}
  }
  async function look(yaw,p){
    const shift=-turn(yaw-p.yaw-p.lens)/.00315
    if(Math.abs(shift)<6)return
    const x=width/2-shift*.5
    await m.move(x,height*.47)
    await m.down({button:'right'})
    await m.move(x+shift,height*.47,{steps:Math.ceil(.037*Math.abs(shift))})
    await m.up({button:'right'})
  }
  const time=t=>page.waitForFunction(t=>window.game.world.time>=t,t)
  const info=(p,...args)=>console.log(p.t.toFixed(2),p.id,[p.x,p.y,p.z,p.yaw,p.bank,p.speed,p.lift,p.stamina].map(n=>n.toFixed(1)).join(' '),
    p.action,p.catchId,p.brush.toFixed(1),p.collision>0?'contact':'-',...args)
  await k.press('Shift')
  const finish=film?await beginCapture(page,label+'-passage'):null
  await time(.64)
  await k.press('5')
  await time(.87)
  await key('w',true)
  let last=0,stage=0,dipped=false
  const route=[
    [64,26,21],[84,29,25],[101,18,23],[119,-4,20],[142,-23,14],[157,-31,10],
    [174,-23,5],[194,-16.3,1.73],[218,-14,4]
  ]
  for(let i=0;i<93;i++){
    const p=await inspect()
    if(p.x>208||!p.air||p.t>25)break
    if(p.x>route[stage][0]-13&&stage<route.length-1)stage++
    const [x,z,h]=route[stage]
    const ahead=heading(p,x,z)
    await look(ahead,p)
    const predicted=p.y+p.vertical*.39
    if(!dipped&&p.x>180.4){
      await key('c',false)
      await key('Space',false)
      await key('w',false)
      await k.press('b')
      dipped=true
    }else if(!dipped){
      await key('c',predicted>h+1.24)
      await key('Space',predicted<h-1.6)
    }
    if(p.t-last>.93){
      info(p,stage)
      last=p.t
    }
    await time(p.t+.26)
  }
  for(const name of held)await key(name,false)
  await key('a',true)
  const start=(await inspect()).t
  await time(start+2.18)
  await key('a',false)
  info(await inspect())
  await time(start+2.96)
  if(walk){
    await k.press('3')
    await time(start+4.62)
    let goal=0,stuck=0
    const path=[[106,30.5],[103,34.21],[98.7,32.14],[90,36.16],[82.1,35.86],[76,41],[70,39.2],[64,35],[58,30.9],[53,27],[45,23.1],[38,20],[30,18],[25,17.4],[20,15.1],[13,13.43],[3,12.41],[0,9.9]]
    let sprint=true
    for(let i=0;i<230&&goal<path.length;i++){
      const p=await inspect()
      const [x,z]=path[goal]
      if(p.x<x+.5||Math.hypot(x-p.x,z-p.z)<1.9){goal++;continue}
      const angle=heading(p,x,z)
      stuck=p.collision>0&&p.speed<.56?stuck+1:0
      if(stuck===4&&p.swim<.21)await k.press('b')
      await look(angle+(stuck>4?.94:0),p)
      await key('w',true)
      sprint=p.stamina>(sprint?.116:.336)
      await key('Shift',sprint&&Math.abs(turn(angle-p.yaw))<.97&&p.swim<.45)
      if(p.t-last>.93){info(p,goal);last=p.t}
      await time(p.t+.2)
    }
    for(const name of held)await key(name,false)
    info(await inspect(),'waypoints',goal,path.length)
    await time((await inspect()).t+1.6)
  }
  if(finish)await finish()
},{width,height,live:true})
