/** Measured display intervals, never simulation time. Never reduce simulation
 * frequency, collision fidelity, or the player's skeleton and materials. */
// Use only the two framebuffer configurations already drawn at the
// ford. The main view includes diffuse exchange and the best available
// MSAA. The river mirror has motion and normals without multisampling.
// Some drivers specialise every material on first use of a new layout.
export const grades=[
  {range:1,   shadow:3072, mirror:.393, ratio:1,    samples:4},
  {range:.81, shadow:2304, mirror:.334, ratio:1,    samples:4},
  {range:.72, shadow:2048, mirror:.287, ratio:.881, samples:0},
  {range:.63, shadow:1792, mirror:.239, ratio:.763, samples:0},
  {range:.51, shadow:1536, mirror:.208, ratio:.623, samples:0}
]

export function pixelRatio(width:number,height:number,device:number,scale:number){
  const area=Math.max(1,width*height)
  return scale*Math.min(device,1.35,Math.sqrt(2764800/area))
}

export function supportsHDR(gl:WebGL2RenderingContext){
  return !!(gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float'))
}

// MAX_SAMPLES is a device ceiling. A mixed-format framebuffer needs an
// actual count supported by its HDR, material and depth renderbuffers.
// Retain the temporal reconstruction even on devices without float MSAA.
export function sampleModes(gl:WebGL2RenderingContext){
  if(!supportsHDR(gl))return []
  const support=[gl.RGBA16F,gl.RGBA8,gl.DEPTH_COMPONENT24].map(format=>
    gl.getInternalformatParameter(gl.RENDERBUFFER,format,gl.SAMPLES) as Int32Array|null)
  return [4,2].filter(n=>support.every(list=>list?.includes(n)))
}

export class Budget {
  level=0
  private samples:number[]=[]
  private duration=0
  private recovery=0
  private settle=.68

  sample(interval:number){
    if(interval<=0||interval>.27)return false
    if(this.settle>0){this.settle-=interval;return false}
    const list=this.samples
    this.duration+=interval
    list.push(interval)
    if(this.duration<1.37||list.length<12)return false
    list.sort((a,b)=>a-b)
    const median=list[Math.floor(.5*list.length)]
    const p72=list[Math.floor(.72*list.length)]
    const p94=list[Math.floor(.94*list.length)]
    const limit=[.0213,.026,.031,.035,1][this.level]
    // Ignore isolated compiles or slow frames on the trip between bodies.
    // Wait a long, stable interval before paying to rebuild render targets.
    const previous=this.level
    if(p72>limit){
      this.level=Math.min(grades.length-1,previous+1)
      this.recovery=0
    }else if(previous>0&&median<.0178&&p94<.0208){
      this.recovery+=this.duration
      if(this.recovery>=18){
        this.level--
        this.recovery=0
      }
    }else this.recovery=0
    this.duration=0
    list.length=0
    if(this.level===previous)return false
    this.settle=.51
    return true
  }
}
