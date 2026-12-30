import sharp from 'sharp'
import fs from 'node:fs/promises'

const folder='public/valley/'
await fs.mkdir(folder,{recursive:true})
const name=(id,key)=>'.cache/haven/'+id+'/'+key+'.jpg'
const assets=['brown_mud','river_small_rocks','mud_forest','coast_sand_rocks_02','rock_face_03','coast_sand_01','forest_ground_04','forrest_ground_01','aerial_grass_rock']
const w=1024
const read=async p=>sharp(p).resize(w,w).removeAlpha().toColourspace('srgb').raw().toBuffer()
const rgb=[],normal=[]
// Centre the measured profiles on the local surface. Each scan has
// a different zero height and vertical range. Bound outliers before
// quantisation, then set the physical amplitude in the ground material.
const centres=[108,144,147,160,147,132,98,95,137]
const spans=[122,51,89,102,164,183,55,125,165]
const heights=Buffer.alloc(w*w*9)
for(const key of assets){
  const [col,nrm,arm]=await Promise.all(['Diffuse','nor_gl','arm'].map(k=>read(name(key,k))))
  if([col,nrm,arm].some(q=>q.length!==w*w*3))throw Error(key)
  for(let i=0;i<col.length;i+=3){
    const ao=.54+.46*arm[i]/255
    col[i]*=ao; col[i+1]*=ao;col[i+2]*=ao
    nrm[i+2]=arm[i+1]
  }
  let x=rgb.length
  const rawHeight=await sharp(name(key,'Displacement')).resize(w,w).greyscale().raw().toBuffer()
  for(let j=0;j<w;j++){
    const row=(Math.floor(x/3)*w+j)*(w*3)+(x%3)*w
    for(let i=0;i<w;i++){
      const elevation=(rawHeight[j*w+i]-centres[x])/spans[x]
      heights[row+i]=Math.max(0,Math.min(255,Math.round((elevation+.5)*255)))
    }
  }
  const tile={left:(x%3)*w,top:Math.floor(x/3)*w,raw:{width:w,height:w,channels:3}}
  rgb.push({...tile,input:col})
  normal.push({...tile,input:nrm})
}
await sharp(heights,{raw:{width:w*3,height:w*3,channels:1}})
  .webp({quality:79,effort:5}).toFile(folder+'heights.webp')
for(const [tiles,key] of [[rgb,'beds'],[normal,'facets']]){
  const sheet=sharp({create:{width:w*3,height:w*3,channels:3,background:'#000'}}).composite(tiles)
  const out=folder+key+'.webp'
  const result=await sheet.webp({quality:key==='beds'?86:90,effort:5,smartSubsample:true}).toFile(out)
  console.log(out,result.size)
}
await import('./timber.mjs')
await fs.copyFile('.cache/haven/misty_dawn.hdr',folder+'canopy.hdr')
