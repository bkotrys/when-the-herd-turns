export const TAU = Math.PI * 2
export const clamp = (x: number, min=0, max=1) => Math.max(min, Math.min(max,x))
export const mix = (a: number,b: number,t: number) => a+(b-a)*t
export const damp = (a:number,b:number,rate:number,dt:number) => b+(a-b)*Math.exp(-rate*dt)
export const smooth = (a:number,b:number,x:number) => {
  const t = clamp((x-a)/(b-a))
  return t*t*(3-2*t)
}
export const angle = (theta:number) => Math.atan2(Math.sin(theta),Math.cos(theta))
export const distance = (a:XZ,b:XZ) => Math.hypot(a.x-b.x,a.z-b.z)
export interface XZ {x:number; z:number}
export const bearing = (a:XZ,b:XZ) => Math.atan2(b.x-a.x,b.z-a.z)
export const approach = (a:number,b:number,step:number) => a + clamp(b-a, -step, step)
export const sq = (n:number) => n*n
export function hash(x:number,z:number,seed=0) {
  let n = (Math.imul(x, 0x1f1f1f1f) ^ Math.imul(z,0x6c736f4b) ^ seed) | 0
  n = Math.imul(n ^ (n>>>16),0x7feb352d)
  n = Math.imul(n ^ (n>>>15),0x846ca68b)
  return ((n ^ (n>>>16))>>>0) / 4294967296
}
export function random(seed:number) {
  const draw=() => {
    seed |= 0
    seed = seed + 0x6D2B79F5 | 0
    let x = Math.imul(seed ^ seed >>> 15,1 | seed)
    x = x + Math.imul(x ^ x >>> 7,61 | x) ^ x
    return ((x ^ x >>> 14) >>> 0) / 4294967296
  }
  draw.skip=(samples:number)=>{seed=seed+Math.imul(samples,0x6D2B79F5)|0}
  return draw
}
export function noise(x:number,z:number,seed=479) {
  const i=Math.floor(x), j=Math.floor(z), u=smooth(0,1,x-i), v=smooth(0,1,z-j)
  return mix(mix(hash(i,j,seed),hash(i+1,j,seed),u),
    mix(hash(i,j+1,seed),hash(i+1,j+1,seed),u),v)*2-1
}
