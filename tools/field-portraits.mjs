import {desktop} from './browser.mjs'
import {mkdir,writeFile} from 'node:fs/promises'

// Render our actual skins with a warm backlight. Supersample alpha so
// small silhouettes and the edges of the horns survive the reduction.
const target=process.argv[2]||'public/field'
await mkdir(target,{recursive:true})
const kinds='rex trike raptor brachio ptera anky para stego spino'.split(' ')
await desktop(async ({page})=>{
  for(const kind of kinds){
    const src=await page.evaluate(async k=>{
      await window.draw(k,'field','idle',0)
      const canvas=document.createElement('canvas')
      canvas.width=480
      canvas.height=320
      const ctx=canvas.getContext('2d')
      ctx.imageSmoothingQuality='high'
      ctx.drawImage(document.querySelector('canvas'),0,0,480,320)
      return canvas.toDataURL('image/webp',.94).split(',')[1]
    },kind)
    const data=Buffer.from(src,'base64')
    console.log(kind,data.length)
    await writeFile(target+'/'+kind+'.webp',data)
  }
},{width:1440,height:960,query:'?studio&field'})
