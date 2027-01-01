import {desktop} from './browser.mjs'
import {mkdir,writeFile} from 'node:fs/promises'

// Render our actual skins with a warm backlight. Supersample alpha so
// small silhouettes and the edges of the horns survive the reduction.
const icons=process.argv.includes('--icons')
const target=process.argv.slice(2).find(arg=>arg!=='--icons')||'public/field'
await mkdir(target,{recursive:true})
const kinds='rex trike raptor brachio ptera anky para stego spino'.split(' ')
await desktop(async ({page})=>{
  if(icons){
    const src=await page.evaluate(async list=>{
      const size=140
      const sheet=document.createElement('canvas')
      sheet.width=sheet.height=3*size
      const context=sheet.getContext('2d')
      context.imageSmoothingQuality='high'
      for(const [i,kind] of list.entries()){
        await window.draw(kind,'icon','idle',0)
        context.drawImage(document.querySelector('canvas'),i%3*size,Math.floor(i/3)*size,size,size)
      }
      return sheet.toDataURL('image/webp',.94).split(',')[1]
    },kinds)
    const data=Buffer.from(src,'base64')
    console.log('heads',data.length)
    await writeFile(target+'/heads.webp',data)
    return
  }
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
},{width:icons?960:1440,height:960,query:'?studio&field'})
