import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'
const browser = await chromium.launch({channel:'chrome',chromiumSandbox:true,headless:true})
try {
 const page=await browser.newPage({viewport:{width:1280,height:720}})
 page.on('console',msg=>{if(['warning','error'].includes(msg.type()))console.log(msg.text().slice(-900))})
 page.on('pageerror',err=>console.error(err))
 await page.goto('http://127.0.0.1:5182/?study&fixed'+(process.argv.includes('--skin')?'&skin':''))
 await page.waitForFunction(()=>window.ready,null,{timeout:15000})
 await mkdir('.cache/review',{recursive:true})
 for(const a of ['player','side','front','herd','rex','trike']) {
   for(const time of (a==='side'?[0,.22,.46,.74,1.2]:[0])) {
    const measure=await page.evaluate(([angle,t])=>window.study.shoot(angle,t),[a,time])
    if(a==='side')console.log(time,JSON.stringify(measure,(_k,v)=>typeof v==='number'?+v.toFixed(2):v))
    await page.screenshot({path:'.cache/review/'+(process.argv.includes('--skin')?'skin-':'clay-')+a+'-'+time+'.jpg',quality:92})
   }
 }
} finally { await browser.close() }
