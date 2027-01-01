import { clamp, smooth, noise, mix, sq } from './math.ts'
import {surfHeight} from './swell.ts'

/** x runs east along the river, z runs south, y is height in metres. */
export const fallsX = -213
export const volcano = {x: 73, z:-597}
export const limits = {west:-273,east:312,north:-217,south:222}

export function riverZ(x:number) {
  return -1.5 + 6*Math.sin(x*0.04) + smooth(8,90,Math.abs(x)) *
    (29*Math.sin(x*0.026) - 9*Math.sin(x*0.048))
}
export function sideChannel(x:number) {
  return riverZ(x)-Math.sin(Math.PI*clamp((x-42)/137))*44
}
export function seaX(z:number) {
  return 236 + Math.sin(z*.036)*22 - Math.cos(z*.077)*6 + noise(33,z*.044)*4
}

const profile = (x:number, z:number, xc:number, zc:number, w:number, d:number) =>
  Math.sqrt(sq((x-xc)/w)+sq((z-zc)/d))
const shoal = (x:number) => (1-smooth(7,29,Math.abs(x)))+0.97*(1-smooth(4,17,Math.abs(x+74)))
export function steepness(x:number,z:number,span=1.5) {
  const dx=ground(x+span,z)-ground(x-span,z), dz=ground(x,z+span)-ground(x,z-span)
  return Math.sqrt(dx*dx+dz*dz)/(2*span)
}

/** The bank and the underwater shelf come from one continuous surface. */
function elevation(x:number,z:number) {
  const east=smooth(90,196,x)
  const gorge=smooth(-86,-173,x)
  const center=riverZ(x)
  const islet=noise(.055*x,.063*z)
  const grain=noise(x*.39,z*.39)*.049 + noise(x*.87,z*.87)*.012
  const broad=noise(x*.022,z*.024)
  const bar=noise(x*.137,z*.137)
  const dz=Math.abs(z-center)
  const width=10.4-2*gorge+east*8+2.6*broad
  const d=dz-width+1.4*islet
  const ankle=-.53+.15*bar
  const deep=mix(-3.2-.55*broad,ankle,shoal(x))
  const flat=.56+.59*bar+.77*islet
  const foot=mix(deep,ankle,smooth(-10,-3,d))
  let h=mix(foot,flat,smooth(-4.7,5.7,d))
  // Above the floodplain, ridges are cut by embayments and narrow saddles.
  const upland=smooth(4,58,d+3*islet)
  const forestFloor=(2.8+3*broad+1.1*islet+1.25*noise(x*.048,z*.037,119))
  h+=upland*forestFloor
  const near=1-smooth(12,47,Math.hypot(x,z-3))
  h=mix(h,mix(foot,.65+.16*bar+.08*islet,smooth(-5.3,5.8,d))+smooth(4,22,d)*1.05,near*.89)
  const ridge=smooth(35,120,d+29*broad)
  h+=ridge*(9.6+10.5*broad+2.6*islet+1.1*bar+6*noise(x*.012,z*.014,711))
  h+=14*(1-smooth(0,1.3,profile(x,z,-58,-77,28,33)))+.6*upland
  h+=gorge*(14+11*broad+3.1*islet+1.1*bar)*smooth(1,9,d+4*islet)
  // Deep braided channel and marsh at the eastern end.
  if (x>39 && x<185) {
    const split=Math.abs(z-sideChannel(x))-6-3*broad+1.7*islet
    h=mix(h,Math.min(h,-1.7+bar*.38+smooth(-3,6,split)*2.34),1-smooth(5,22,split))
  }
  if(x>56){
    const wet=profile(x,z,126,60,54,30)+.18*broad
    h=mix(h,.22 + .76*islet+.26*bar,1-smooth(.6,1.2,wet))
    const bay=profile(x,z,199,-11,52,47)+.08*islet+.05*broad
    h=mix(h,Math.min(h, -4.1 + 4.7*smooth(.51,1.08,bay)+.45*bar),1-smooth(.99,1.33,bay))
  }
  const coast=seaX(z)-x
  const headland=smooth(30,90,Math.abs(z)+broad*16)
  h+=headland*(13+10*broad+2.7*islet)*smooth(90,200,x)*smooth(-3,8,coast)
  h=mix(-7+1.2*islet,h,smooth(-29+21*headland,22-18*headland,coast))
  if (x<fallsX+35) {
    const lip=smooth(fallsX+1.8,fallsX-.8,x-.6*bar)
    h+=lip*(29+2*smooth(0,9,d))
    h+=smooth(8,15,d+2*islet)*(1-lip)*smooth(fallsX+35,fallsX+1,x)*(18+7*broad)
  }
  const rim=Math.max(smooth(162,301,Math.abs(z)+27*broad),smooth(246,360,-x+25*broad))
  // Broken escarpments catch side light. A long saddle to the north
  // opens a window towards the volcano and the morning sun.
  const skyline=rim*(59+29*noise(x/46,z/40,159)+16*broad+7*islet)
  h+=skyline
  const mantle=smooth(7,29,h)
  if(mantle>0){
    const kink=3.1*noise(x*.072,z*.071,52)
    const folds=1-Math.abs(noise(x*.075+kink*.031,z*.037+islet*.39,551))
    const plates=1-Math.abs(noise(x*.026,z*.053+folds*.21,43))
    const fractures=Math.pow(folds,2)*.73+plates*plates*.74-.6
    const amplitude=1.36+1.91*mantle+5.23*rim
    h+=mantle*(amplitude*fractures+.493*kink+.608*noise(x*.268,z*.281,67))
    const saddle=smooth(133,269,-z)*(1-smooth(88,238,Math.abs(x+z*.271)))
    h*=1-.628*saddle
  }
  return h+grain
}

// Lazily filled, so the first frame doesn't need the entire mountain range.
// Collision, footprint and water queries interpolate on the actual terrain triangles.
const cols=1537,rows=1281
const data=new Float32Array(cols*rows)
const gridOriginX=768,gridOriginZ=640
function sample(i:number,j:number) {
  const k=j*cols+i
  // The value of an assignment expression is still the original double.
  // Always read back the stored height, including on the very first visit.
  if(!data[k])data[k]=elevation((i-gridOriginX)*.5,(j-gridOriginZ)*.5)
  return data[k]
}

export function ground(x:number,z:number) {
  const u=x*2+gridOriginX, v=z*2+gridOriginZ
  const i=Math.floor(u),j=Math.floor(v)
  if(i<0||i>=cols-1||j<0||j>=rows-1)return elevation(x,z)
  const fx=u-i, fz=v-j
  if(fx===0&&fz===0)return sample(i,j)
  if (fx+fz<=1) return sample(i,j)*(1-fx-fz)+sample(i+1,j)*fx+sample(i,j+1)*fz
  return sample(i+1,j+1)*(fx+fz-1)+sample(i+1,j)*(1-fz)+sample(i,j+1)*(1-fx)
}
export function waterLevel(x:number, flood=0) {
  return (x<fallsX ? 29:0)+flood*(1-smooth(125,244,x))
}
export function plunge(x:number,z:number){
  return (1-smooth(1.13,11.31,Math.abs(x+207.81)))*smooth(-6,-1.7,z)*(1-smooth(17,21,z))
}
export function surface(x:number,z:number,time:number,flood:number) {
  const turbulent=x>=fallsX&&x<-196?plunge(x,z):0
  const ripple=Math.sin(x*.88+z*.51-time*1.9)*.026+
    Math.sin(x*.34-z*.77-time*1.44)*.022 + Math.sin(2.07*x-.12*z-time*3.1)*.008
  const spray=turbulent?turbulent*(
    .078*Math.sin(2.07*x+1.73*z-6.31*time)+.041*Math.cos(z*4.68-.71*x-4.133*time)+
    .053*Math.sin(x*3.86-z*2.08-6.127*time)+.032*Math.sin(x*5.19+z*.91-7.673*time)):0
  return waterLevel(x,flood)+spray+surfHeight(x,z,time,flood,ripple)
}
export const channelSpeed = (x:number,z:number,flood=0) =>
  (.26+flood*1.1+smooth(-30,-165,x)*.5+(1-smooth(.2,12.41,Math.abs(x-fallsX)))*1.45)*(1-smooth(3,19,Math.abs(z-riverZ(x))))*(1-smooth(145,255,x))
