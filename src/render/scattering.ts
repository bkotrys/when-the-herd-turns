// Elevations are sines of altitude angles. Sample densely near the
// horizon and just below it, where the atmosphere changes most quickly.
// Each RGB field varies slowly with relative azimuth. Apply the angular
// phase functions after interpolation to keep a narrow forward lobe.
export const airTable={views:48,lights:96,azimuths:12,twilight:24,night:-.18}
const {views,lights,azimuths,twilight,night}=airTable
export const atmosphereBytes=views*lights*azimuths*2*4*2

export function elevation(row:number){
  return row<twilight?night*(1-row/twilight):((row-twilight)/(lights-1-twilight))**2
}
export function lightRow(height:number){
  if(height<0)return twilight*Math.max(0,1-height/night)
  return twilight+Math.sqrt(Math.min(1,height))*(lights-1-twilight)
}
export function molecularPhase(cosine:number){
  return (3/(16*Math.PI))*(1+cosine*cosine)
}
export const anisotropy=.807
export function aerosolPhase(cosine:number){
  const g=anisotropy
  return (1-g*g)/(4*Math.PI*(1+g*g-2*g*cosine)**1.5)
}
