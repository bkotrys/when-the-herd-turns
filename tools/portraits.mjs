import {desktop} from './browser.mjs'

const [, ,label='profile',animals='rex',angles='full,head,side',pose='idle',time='0']=process.argv
const width=Number(process.env.WIDTH)||1088
await desktop(async ({page,shot})=>{
  for(const kind of animals.split(','))for(const t of time.split(','))for(const name of angles.split(',')){
    const args=[kind,name.replace('grey-',''),pose,Number(t),name.startsWith('grey-')]
    const result=await page.evaluate(a=>window.draw(...a),args)
    if(!result)throw Error('Missing canvas')
    await shot([label,kind,name,pose==='idle'?'':pose,time.includes(',')?t:''].filter(Boolean).join('-'))
  }
},{width,height:Math.round(width*.5625),query:'?studio'+(label.startsWith('young')?'&young':'')})
