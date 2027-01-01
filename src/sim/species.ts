/** Model-space dimensions and handling. Rest coordinates measured from the rigs.
 * Speeds are gameplay choices in metres per second, not fossil measurements. */
export const species = ['rex','trike','raptor','brachio','ptera','anky','para','stego','spino'] as const
export type Kind = typeof species[number]
export interface Species {
  name:string
  eye:number
  skull:number
  muzzle:number
  feedReach:number
  height:number
  radius:number
  tail:number
  chest:number
  mass:number
  health:number
  diet:'meat'|'fern'|'crown'|'fish'
  walk:number
  run:number
  turn:number
  acceleration:number
  cycle:[number,number] // distance covered per complete left-right stride
  wade:number
  voice:number
  camera:[number,number,number] // rise, distance, shoulder
}
export const traits:Record<Kind,Species> = {
  rex:{
    name:'Tyrannosaurus rex',eye:5.21,skull:3.58,muzzle:4.65,feedReach:3.65,height:5.48,radius:1.04,tail:7.42,chest:3.2,
    mass:7900,health:135,diet:'meat',walk:2.55,run:9.55,turn:1.65,acceleration:3.95,
    cycle:[3.468,7.619],wade:2.62,voice:46,camera:[5.51,5.9,2.92],
  },
  trike:{
    name:'Triceratops',eye:2.48,skull:2.86,muzzle:3.94,feedReach:2.04,height:3.75,radius:1.03,tail:4.39,chest:2.12,
    mass:6050,health:120,diet:'fern',walk:1.65,run:6.95,turn:1.55,acceleration:3.85,
    cycle:[2.1,4.486],wade:1.85,voice:72,camera:[4.14,6,2.35],
  },
  raptor:{
    name:'Velociraptor',eye:.955,skull:.56,muzzle:.72,feedReach:.56,height:.99,radius:.17,tail:1.31,chest:.58,
    mass:16,health:29,diet:'meat',walk:1.22,run:5.76,turn:4.2,acceleration:7.5,
    cycle:[.666,1.894],wade:.56,voice:225,camera:[1.36,1.92,.52],
  },
  brachio:{
    name:'Brachiosaurus',eye:11.41,skull:6.06,muzzle:6.91,feedReach:6.99,height:11.88,radius:1.92,tail:10.62,chest:4.59,
    mass:33500,health:420,diet:'crown',walk:1.93,run:5.05,turn:.79,acceleration:1.85,
    cycle:[4.553,7.485],wade:3.9,voice:34,camera:[10.93,10.5,4.06],
  },
  anky:{
    name:'Ankylosaurus',eye:1.04,skull:2.43,muzzle:2.97,feedReach:2.718,height:1.8,radius:.974,tail:4.29,chest:1.06,
    mass:5650,health:149,diet:'fern',walk:.98,run:3.74,turn:1.39,acceleration:2.41,
    cycle:[1.149,2.125],wade:1.02,voice:58,camera:[2.68,5.34,2.23],
  },
  para:{
    name:'Parasaurolophus',eye:3.82,skull:3.31,muzzle:4.11,feedReach:2.41,height:4.86,radius:.893,tail:5.63,chest:2.64,
    mass:2870,health:89,diet:'fern',walk:1.78,run:8.74,turn:1.81,acceleration:4.01,
    cycle:[2.319,6.0],wade:2.42,voice:93,camera:[5.31,6.58,2.38],
  },
  stego:{
    name:'Stegosaurus',eye:1.54,skull:3.36,muzzle:3.93,feedReach:3.249,height:4.21,radius:.824,tail:5.24,chest:2.13,
    mass:4250,health:113,diet:'fern',walk:1.26,run:4.93,turn:1.25,acceleration:2.87,
    cycle:[1.809,3.587],wade:1.52,voice:67,camera:[4.45,6.28,2.72],
  },
  spino:{
    name:'Spinosaurus',eye:5.14,skull:4.64,muzzle:6.19,feedReach:4.19,height:6.48,radius:1.04,tail:9.1,chest:3.39,
    mass:7100,health:135,diet:'fish',walk:2.23,run:7.25,turn:1.26,acceleration:3.68,
    cycle:[3.319,7.241],wade:2.37,voice:48,camera:[6.5,7.61,3.5],
  },
  ptera:{
    name:'Pteranodon',eye:1.31,skull:.62,muzzle:1.42,feedReach:.8,height:1.51,radius:.33,tail:.53,chest:.91,
    mass:32,health:32,diet:'fish',walk:.6,run:1.65,turn:2.81,acceleration:3.8,
    cycle:[.54,.54],wade:.72,voice:166,camera:[2.1,3.8,.46],
  }
}
