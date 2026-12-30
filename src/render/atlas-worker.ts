// Rearrange a three by three sheet into nine consecutive texture layers.
// Keep both WebP decoding and the pixel readback off the input thread.
async function unpack(path:string) {
  const response=await fetch(path)
  if(!response.ok)throw Error('Missing ground texture '+path)
  const image=await createImageBitmap(await response.blob(),{colorSpaceConversion:'none'})
  const size=1024
  if(image.width!==size*3||image.height!==size*3)throw Error('Unexpected ground atlas dimensions')
  const canvas=new OffscreenCanvas(size,size)
  const brush=canvas.getContext('2d',{willReadFrequently:true})!
  const pixels=new Uint8Array(size*size*4*9)
  for(let i=0;i<9;i++){
    brush.drawImage(image,(i%3)*size,Math.floor(i/3)*size,size,size,0,0,size,size)
    pixels.set(brush.getImageData(0,0,size,size).data,i*size*size*4)
  }
  image.close()
  return pixels
}

self.onmessage=async({data}:MessageEvent<[string,string]>)=>{
  try{
    const sheets=await Promise.all(data.map(unpack))
    self.postMessage(sheets,{transfer:sheets.map(sheet=>sheet.buffer)})
  }catch(e){self.postMessage(String(e))}
}
