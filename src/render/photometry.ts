import * as T from 'three'
import {pass} from './fullscreen.ts'

// A truncated point spread function in scene-linear light. Keep an estimate
// of log luminance in the fourth channel of the reduction pyramid, before the
// highlight knee. This avoids metering an already exposed display image.
const threshold=`
  uniform sampler2D source;
  uniform vec2 texel;
  void main(){
    vec2 d=texel;
    vec3 a=texture2D(source,screen-d).rgb;
    vec3 b=texture2D(source,screen+d).rgb;
    d.y=-d.y;
    vec3 c=texture2D(source,screen-d).rgb;
    vec3 e=texture2D(source,screen+d).rgb;
    vec3 colour=max(vec3(.0),(a+b+c+e)*.25);
    float y=dot(colour,vec3(.2126,.7152,.0722));
    // The soft knee operates on luminance. Clipping individual channels
    // turns a small golden highlight into a white square in the lens.
    float soft=clamp(y-.22,.0,.86);
    float excess=max(y-.65,soft*soft/1.72);
    float cap=excess/(1.+.118*excess);
    gl_FragColor=vec4(colour*(cap/max(.0001,y)),log2(clamp(y,.001,1.4)));
  }
`
const spread=`
  uniform sampler2D narrow;
  vec4 filterAt(vec2 uv,vec2 span){
    vec2 d=span*vec2(1.,-1.);
    vec4 c=texture2D(narrow,uv)*.25;
    c+=.125*(texture2D(narrow,uv+span)+texture2D(narrow,uv-span)+
      texture2D(narrow,uv+d)+texture2D(narrow,uv-d));
    vec2 dx=vec2(1.47*span.x,0.),dy=vec2(0.,1.47*span.y);
    return c+.0625*(texture2D(narrow,uv+dx)+texture2D(narrow,uv-dx)+
      texture2D(narrow,uv+dy)+texture2D(narrow,uv-dy));
  }
`
const down=spread+`
  void main(){
    gl_FragColor=filterAt(screen,.92/vec2(textureSize(narrow,0)));
  }
`
const up=spread+`
  uniform sampler2D broad;
  uniform float fraction;
  void main(){
    vec4 near=filterAt(screen,1.166/vec2(textureSize(narrow,0)));
    vec2 d=.681/vec2(textureSize(broad,0));
    vec2 u=d*vec2(1.,-1.);
    vec4 far=.25*(texture2D(broad,screen+d)+texture2D(broad,screen-d)+
      texture2D(broad,screen+u)+texture2D(broad,screen-u));
    // Reconstruct a base layer of log illumination in the unused alpha
    // channel. Stop a broad footprint crossing a bright sky or waterline.
    float delta=far.a-near.a;
    float ev=near.a+.825*delta/(1.+.282*delta*delta);
    gl_FragColor=vec4(mix(near.rgb,far.rgb,fraction),ev);
  }
`

const meter=`
  uniform sampler2D smallImage;
  uniform sampler2D lastMeter;
  uniform vec4 airClock;
  uniform float interval;
  void main(){
    // Centre-weighted, with a bias just below the horizon. A bright sky
    // must not turn a backlit subject into an unreadable silhouette.
    float sum=.0,total=.0;
    for(int y=0;y<8;y++)for(int x=0;x<12;x++){
      vec2 uv=(vec2(x,y)+.5)/vec2(12.,8.);
      vec2 q=(uv-vec2(.5,.464))*vec2(2.27,2.52);
      float weight=.154+exp(-dot(q,q)*1.47);
      sum+=texture2D(smallImage,uv).a*weight;
      total+=weight;
    }
    float ev=sum/total;
    // The sky already supplies the nominal day / night exposure. Let
    // slower eye adaptation make only a small local correction in stops.
    float middle=mix(-5.96,-3.36,airClock.y)-.721*airClock.z;
    float target=clamp((middle-ev)*.213,-.206,.42);
    float old=texture2D(lastMeter,vec2(.5)).x;
    float rate=target<old?2.16:1.04;
    float amount=1.-exp(-rate*max(.0,interval));
    amount*=1.-smoothstep(.0,.28,airClock.w);
    float correction=interval<.0?target:mix(old,target,amount);
    gl_FragColor=vec4(correction,ev,target,1.);
  }
`

const soft=()=>new T.WebGLRenderTarget(1,1,{depthBuffer:false,type:T.HalfFloatType})
const levels=4
/** Bloom and adaptation share one reduction chain. Even the one-pixel
 * exposure stays on the GPU. There is no synchronous readback in play. */
export class Photometry {
  private mip=Array.from({length:levels},soft)
  private coat=Array.from({length:levels-1},soft)
  private before=soft()
  private after=soft()
  private extract:ReturnType<typeof pass>
  private reduce:ReturnType<typeof pass>
  private combine:ReturnType<typeof pass>
  private adjust:ReturnType<typeof pass>
  private prior={value:this.before.texture}
  private narrow={value:this.mip[0].texture}
  private broad={value:this.mip[1].texture}
  private interval={value:0}
  private strength={value:0}
  private time=-1
  params={glow:{value:this.coat[0].texture},meter:{value:this.after.texture}}
  constructor(inputs:Record<string,T.IUniform>){
    this.extract=pass(threshold,inputs)
    this.reduce=pass(down,{narrow:this.narrow})
    this.combine=pass(up,{narrow:this.narrow,broad:this.broad,fraction:this.strength})
    this.adjust=pass(meter,{smallImage:{value:this.mip[levels-1].texture},
      lastMeter:this.prior,airClock:inputs.airClock,interval:this.interval})
  }
  get passes(){return [this.extract,this.reduce,this.combine,this.adjust]}
  get buffers(){return [...this.mip,...this.coat,this.before,this.after]}
  render(r:T.WebGLRenderer,c:T.PerspectiveCamera,time:number,cut:boolean,w=r.domElement.width,h=r.domElement.height){
    let x=Math.ceil(w/4),y=Math.ceil(h/4)
    for(let i=0;i<levels;i++){
      const target=this.mip[i]
      target.setSize(x,y)
      if(i<levels-1)this.coat[i].setSize(x,y)
      r.setRenderTarget(target)
      if(i===0)r.render(this.extract,c)
      else{
        this.narrow.value=this.mip[i-1].texture
        r.render(this.reduce,c)
      }
      x=Math.ceil(x*.5)
      y=Math.ceil(y*.5)
    }
    const dt=time-this.time
    this.interval.value=this.time<0||dt<0||dt>.27||(cut&&dt===0)?-1:dt
    this.time=time
    this.prior.value=this.before.texture
    this.params.meter.value=this.after.texture
    r.setRenderTarget(this.after)
    r.render(this.adjust,c)
    const tmp=this.before
    this.before=this.after
    this.after=tmp
    let broad=this.mip[levels-1]
    for(let i=levels-2;i>=0;i--){
      this.narrow.value=this.mip[i].texture
      this.broad.value=broad.texture
      this.strength.value=i===0?.728:i===1?.58:.423
      broad=this.coat[i]
      r.setRenderTarget(broad)
      r.render(this.combine,c)
    }
  }
}
