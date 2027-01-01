import {test} from 'node:test'
import assert from 'node:assert/strict'
import {weatherMaps} from '../src/render/weather-maps.ts'

test('the cloud volume and the wind field are repeatable after a graphics reset',()=>{
  const {density,noise,cloud}=weatherMaps()
  assert.equal(noise.data.length,noise.width*noise.height*4)
  assert.equal(density.data.length,density.width*density.height*density.depth*4)
  const again=weatherMaps()
  assert.deepEqual(again.noise.data,noise.data)
  assert.deepEqual(again.density.data,density.data)
  assert.deepEqual(again.cloud,cloud)
})

test('the four channels of the cloud volume wrap without a visible seam on any face',()=>{
  const {density:{data:d,width:n}}=weatherMaps()
  for(let channel=0;channel<4;channel++){
    for(const step of [1,n,n*n]){
      // Position zero is a grid point of every smooth noise octave.
      // Compare the intervals immediately before and after that point.
      let boundary=0,first=0
      for(let j=0;j<n*n*n;j++){
        if(Math.floor(j/step)%n!==0)continue
        const local=d[4*j+channel]
        boundary+=Math.abs(local-d[4*(j+step*(n-1))+channel])
        first+=Math.abs(local-d[4*(j+step)+channel])
      }
      const ratio=boundary/first
      assert.ok(ratio>.79&&ratio<1.21,'channel '+channel+' stride '+step+' edge ratio '+ratio)
    }
  }
})

test('cumulus has clear limits, broad bases, isolated rising towers and continuous side faces',()=>{
  const {density,cloud:{width:w,height:h,depth:d,data}}=weatherMaps()
  assert.equal(data.length,w*h*d*4)
  const n=density.width
  const support=new Uint32Array(h)
  const at=(x:number,y:number,z:number)=>4*(x+w*(y+h*z))
  let seam=0,error=0,edge=0
  for(let z=0;z<d;z++)for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=at(x,y,z),mass=data[i]
    if(y===0||y===h-1)edge=Math.max(edge,mass)
    if(mass>128)support[y]++
    if(x===0)seam=Math.max(seam,Math.abs(mass-data[at(w-1,y,z)]))
    if(z===0)seam=Math.max(seam,Math.abs(mass-data[at(x,y,d-1)]))
    const base=4*((x%n)+n*(y%n+n*(z%n)))
    error|=(data[i+1]^density.data[base])|(data[i+2]^density.data[base+2])|(data[i+3]^density.data[base+3])
  }
  assert.equal(error,0)
  assert.equal(edge,0)
  assert.ok(seam<45)
  const widest=Math.max(...support)
  assert.ok(widest>w*d*.29&&widest<w*d*.59)
  assert.ok(support.indexOf(widest)<.36*h)
  assert.ok(support[Math.floor(h*.72)]>0&&support[Math.floor(h*.72)]<.15*widest)
})
