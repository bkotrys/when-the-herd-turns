import {DataUtils} from 'three'
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {airTable,atmosphereBytes,elevation,molecularPhase} from '../../src/render/scattering.ts'
import {integrate,multipleScattering,sunlight} from './optics.mjs'

const file=new URL('../../public/valley/air.bin',import.meta.url)
const cells=Buffer.alloc(atmosphereBytes)
const indirect=multipleScattering()
const {views,lights,azimuths}=airTable
const write=(at,value)=>{
  assert.ok(Number.isFinite(value)&&value>=0&&value<=255)
  cells.writeUInt16LE(DataUtils.toHalfFloat(value),at*2)
}
for(let j=0;j<lights;j++){
  const sun=elevation(j)
  const direct=sunlight(0,sun)
  for(let z=0;z<azimuths;z++){
    const a=2*z/(azimuths-1)-1
    for(let x=0;x<views;x++){
      const y=(x/(views-1))**2
      const mu=y*sun+a*Math.sqrt((1-y*y)*(1-sun*sun))
      const q=integrate(0,y,sun,mu,80,indirect)
      const row=(x+j*views+z*views*lights)*4
      const next=row+azimuths*lights*views*4
      for(let c=0;c<3;c++){
        write(row+c,q.molecular[c]+q.multiple[c]/molecularPhase(mu))
        write(next+c,q.aerosol[c])
      }
      // The ground-level key and diffuse exposure are available to
      // the CPU from the spare components in each row.
      if(x<3){
        write(row+3,direct[x])
        write(next+3,indirect[j*3+x])
      }
    }
  }
}
if(process.argv.includes('--check')){
  assert.ok(cells.equals(await readFile(file)),'The atmosphere table needs rebuilding')
}else await writeFile(file,cells)
console.log('air.bin',cells.length,'bytes')
