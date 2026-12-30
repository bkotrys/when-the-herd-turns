// Rearrange a three by three sheet into nine consecutive texture layers.
// Keep both WebP decoding and the pixel readback off the input thread.
async function unpack(path:string,mono=false) {
  const response=await fetch(path)
  if(!response.ok)throw Error('Missing ground texture '+path)
  const image=await createImageBitmap(await response.blob(),{colorSpaceConversion:'none'})
  const size=1024
  if(image.width!==size*3||image.height!==size*3)throw Error('Unexpected ground atlas dimensions')
  const canvas=new OffscreenCanvas(size,size)
  const brush=canvas.getContext('2d',{willReadFrequently:true})!
  const pixels=new Uint8Array(size*size*(mono?1:4)*9)
  for(let i=0;i<9;i++){
    brush.drawImage(image,(i%3)*size,Math.floor(i/3)*size,size,size,0,0,size,size)
    const tile=brush.getImageData(0,0,size,size).data
    if(mono){
      for(let j=0,k=i*size*size;j<tile.length;j+=4)pixels[k++]=tile[j]
    }else pixels.set(tile,i*size*size*4)
  }
  image.close()
  return pixels
}

self.onmessage=async({data}:MessageEvent<[string,string,string]>)=>{
  try{
    const [earth,facets,height]=await Promise.all([unpack(data[0]),unpack(data[1]),unpack(data[2],true)])
    // Keep height independent on disk. Canvas alpha premultiplication
    // would otherwise destroy normals inside deep fissures. The final
    // arrays still use just two GPU samplers with the original footprint.
    for(let i=0,j=3;i<height.length;i++,j+=4)facets[j]=height[i]
    self.postMessage([earth,facets],{transfer:[earth.buffer,facets.buffer]})
  }catch(e){self.postMessage(String(e))}
}
