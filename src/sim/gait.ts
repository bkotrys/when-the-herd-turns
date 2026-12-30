import type { Kind } from './species.ts'
import type { Animal } from './animal.ts'
import { mix } from '../math.ts'

/** One left stance, measured in the clip. Right contact is half a cycle later.
 * Values after the timing pair are pad centre X, forward Z at strike and lift. */
type Contact = readonly [start:number,end:number,x:number,plant:number,lift:number]
type Track = {
  walk:Contact
  run:Contact
  length:number
  sole:number
  rest:number
}
const steps:Record<Kind,Track[]>={
  rex:[{
    walk:[.004,.61,.568,1.44,-.64],run:[.016,.417,.538,1.93,-1.03],length:1.28,sole:.204,rest:.39
  }],
  trike:[{
    walk:[.004,.647,.603,-.08,-1.407],run:[.027,.417,.599,.127,-1.65],length:.63,sole:.228,rest:-.777
  },{
    walk:[.245,.81,.663,1.825,.69],run:[.508,.893,.676,2.13,.37],length:.572,sole:.228,rest:1.14
  }],
  raptor:[{
    walk:[.005,.563,.065,.26,-.1],run:[.017,.324,.066,.38,-.178],length:.18,sole:.027,rest:.073
  }],
  brachio:[{
    walk:[.067,.675,1.052,-.561,-3.26],run:[.078,.518,1.06,-.37,-3.60],length:1.14,sole:.45,rest:-1.796
  },{
    walk:[.28,.815,1.169,3.04,.649],run:[.546,.914,1.201,3.27,.686],length:1.01,sole:.45,rest:1.64
  }],
  anky:[{
    walk:[.006,.671,.638,-.469,-1.23],run:[.025,.473,.637,-.393,-1.326],length:.413,sole:.138,rest:-.857
  },{
    walk:[.261,.84,.643,1.271,.612],run:[.51,.931,.657,1.393,.526],length:.391,sole:.138,rest:.898
  }],
  para:[{
    walk:[.008,.64,.546,-.018,-1.48],run:[.022,.412,.544,.378,-1.923],length:.746,sole:.229,rest:-.774
  },{
    walk:[.258,.851,.484,2.233,.862],run:[.554,.887,.471,2.44,.489],length:.325,sole:.194,rest:1.485
  }],
  stego:[{
    walk:[.006,.668,.534,-.175,-1.369],run:[.014,.455,.538,.054,-1.52],length:.54,sole:.207,rest:-.779
  },{
    walk:[.259,.8,.576,1.741,.786],run:[.536,.925,.578,1.874,.523],length:.5,sole:.191,rest:1.148
  }],
  spino:[{
    walk:[.01,.621,.636,1.391,-.652],run:[.02,.424,.607,1.87,-1],length:1.425,sole:.214,rest:.354
  }],
  ptera:[{
    walk:[.018,.603,.118,.043,-.27],run:[.018,.603,.118,.043,-.27],length:.255,sole:.043,rest:-.111
  }]
}
export function gaitTracks(kind:Kind) {return steps[kind]}
export function support(track:Track,blend:number,side:number){
  const half=side>0?0:.5
  const start=mix(track.walk[0],track.run[0],blend)+half
  const end=mix(track.walk[1],track.run[1],blend)+half
  return {start,end}
}
export function padPosition(a:Animal,track:Track,side:number,forward:boolean) {
  const x=mix(track.walk[2],track.run[2],a.gait)*side
  const i=forward?3:4
  const z=mix(track.rest,mix(track.walk[i],track.run[i],a.gait),a.walk)
  return a.at(z,0,x)
}
