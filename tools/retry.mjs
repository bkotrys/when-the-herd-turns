import {desktop} from './browser.mjs'
import assert from 'node:assert/strict'

// Fault injection only at the browser boundary. The build remains intact.
let intercepted=0
const before=async page=>{
  await page.route(/\/animals\/triceratops\.glb$/,async action=>{
    intercepted++
    // A plausible HTML fallback with a 200 response on a misconfigured host.
    await action.fulfill({status:200,contentType:'text/html',body:'<p>Missing triceratops</p>'})
  },{times:1})
}
await desktop(async ({page:p,shot,errors})=>{
  const retry=p.locator('#opening button')
  await retry.waitFor({state:'visible',timeout:15000})
  assert.equal(intercepted,1)
  assert.match(await p.locator('#opening').innerText(),/could not load/i)
  assert.equal(errors.length,1,JSON.stringify(errors))
  assert.match(String(errors[0]),/JSON|Unexpected token|Missing triceratops/i)
  errors.shift()
  if(process.argv[2])await shot(process.argv[2]+'-retry')
  await retry.click()
  await p.waitForFunction(()=>performance.getEntriesByName('valley.live').length>0,null,{timeout:30000})
  await p.locator('#opening').waitFor({state:'detached'})
  assert.equal(intercepted,1)
  await p.keyboard.press('h')
  await p.locator('.guide').waitFor({state:'visible',timeout:3000})
  assert.ok(await p.evaluate(()=>!window.game&&!window.valleySnapshot))
  console.log('Missing asset was reported. Retry restored the production game and live keyboard help.')
},{before,release:true,port:Number(process.env.PORT)||4192,width:1152,height:720})
