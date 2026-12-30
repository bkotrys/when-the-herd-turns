import sharp from 'sharp'

// Source UVs cover approximately two metres of real bark. Preserve the
// native texel density in close views. Pack roughness and height beside
// the two normal coordinates, with no extra sampler or texture fetch.
const folder='public/valley/'
const width=2048
const raw={width,height:width,channels:4}
const name=key=>'.cache/haven/pine_bark/'+key+'2.jpg'
const read=key=>sharp(name(key)).resize(width,width).removeAlpha().toColourspace('srgb').raw().toBuffer()
const [slope,arm,heights]=await Promise.all(['nor_gl','arm','Displacement'].map(read))
const facets=Buffer.allocUnsafe(width*width*4)
for(let i=0,k=0;i<facets.length;i+=4,k+=3){
  facets[i]=slope[k]
  facets[i+1]=slope[k+1]
  facets[i+2]=arm[k+1]
  facets[i+3]=heights[k]
}
for(const [file,out] of [
  ['bark',sharp(name('Diffuse')).resize(width,width).webp({quality:86,smartSubsample:true,effort:5})],
  ['bark-n',sharp(facets,{raw}).webp({quality:90,alphaQuality:82,smartSubsample:true,effort:5})]
]){
  const info=await out.toFile(folder+file+'.webp')
  console.log(file,info.width,info.height,info.size)
}
