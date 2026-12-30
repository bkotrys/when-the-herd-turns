import * as T from 'three'
import {depthSource} from './lighting.ts'
import {pass} from './fullscreen.ts'

// Resolve in display space so that a single tiny highlight on the river
// cannot pull a dark leaf or the edge of a wing into a long luminous trail.
const resolve=depthSource+`
  uniform sampler2D present;
  uniform sampler2D previous;
  uniform mat4 previousFromHere;
  uniform float enableHistory;
  vec3 colour(vec2 d){return texture2D(present,screen+d*texel).rgb;}
  // Bicubic reconstruction of history with the four tiny outer corners
  // omitted. Plain bilinear samples blur the scales on a turning shoulder.
  vec4 reconstruct(vec2 uv){
    vec2 samplePixel=uv/texel;
    vec2 p=floor(samplePixel-.5)+.5;
    vec2 t=samplePixel-p;
    vec2 a=-.5*t*(1.-t)*(1.-t);
    vec2 b=1.+t*t*(-2.5+1.5*t);
    vec2 c=t*(.5+t*(2.-1.5*t));
    vec2 d=-.5*t*t*(1.-t);
    vec2 middle=b+c;
    vec2 center=(p+c/middle)*texel;
    vec2 start=(p-1.)*texel;
    vec2 end=(p+2.)*texel;
    vec4 hit=texture2D(previous,center);
    vec3 row=a.x*texture2D(previous,vec2(start.x,center.y)).rgb+
      d.x*texture2D(previous,vec2(end.x,center.y)).rgb;
    vec3 column=a.y*texture2D(previous,vec2(center.x,start.y)).rgb+
      d.y*texture2D(previous,vec2(center.x,end.y)).rgb;
    float sum=1.-(a.x+d.x)*(a.y+d.y);
    vec3 rgb=(hit.rgb*(middle.x*middle.y)+row*middle.y+column*middle.x)/sum;
    return vec4(rgb,hit.a);
  }
  void main(){
    float d=texture2D(cameraDepth,screen).r;
    float z=perspectiveDepth(screen,d);
    vec3 c=colour(vec2(0.));
    vec4 old=previousFromHere*vec4(screen*2.-1.,d*2.-1.,1.);
    vec2 uv=old.xy/max(.0001,old.w)*.5+.5;
    vec2 edge=min(uv,1.-uv);
    if(enableHistory<.5||old.w<=.0||min(edge.x,edge.y)<.001){
      gl_FragColor=vec4(c,z);
      return;
    }
    vec4 history=reconstruct(uv);
    float velocity=length((uv-screen)/texel);
    float dz=abs(history.w-old.w*z)/max(.21,z);
    float depthOK=1.-smoothstep(.013,.113,dz);
    vec3 left=colour(vec2(-1,0)), right=colour(vec2(1,0));
    vec3 up=colour(vec2(0,1)), down=colour(vec2(0,-1));
    vec3 lo=min(c,min(min(left,right),min(up,down)));
    vec3 hi=max(c,max(max(left,right),max(up,down)));
    vec3 mean=(c+left+right+up+down)*.2;
    vec3 variance=(c*c+left*left+right*right+up*up+down*down)*.2-mean*mean;
    vec3 radius=1.36*sqrt(max(vec3(.000001),variance))+.004;
    lo=max(lo-.003,mean-radius);
    hi=min(hi+.003,mean+radius);
    vec3 carried=clamp(history.rgb,lo,hi);
    vec3 luma=vec3(.236,.686,.078);
    float difference=abs(dot(history.rgb-c,luma));
    float jump=difference/(.069+dot(hi-lo,luma));
    // The projected depth of the moving wing and the point formerly behind
    // it will disagree. Do not retain the old outline on newly exposed sky.
    float accept=mix(.28,1.,depthOK)*(1.-.86*smoothstep(.43,1.08,jump));
    float preserve=(1.-smoothstep(6.,16.,z))*(1.-smoothstep(.043,.185,dot(hi-lo,luma)));
    float weight=(.715-.242*smoothstep(2.,40.,velocity))*(1.-.52*preserve)*accept;
    gl_FragColor=vec4(mix(c,carried,weight),z);
  }
`
const display=`
  uniform sampler2D image;
  uniform vec2 texel;
  void main(){
    vec3 c=texture2D(image,screen).rgb;
    vec3 a=texture2D(image,screen+vec2(texel.x,0.)).rgb;
    vec3 b=texture2D(image,screen-vec2(texel.x,0.)).rgb;
    vec3 e=texture2D(image,screen+vec2(0.,texel.y)).rgb;
    vec3 f=texture2D(image,screen-vec2(0.,texel.y)).rgb;
    vec3 detail=c-(a+b+e+f)*.25;
    float soft=1.-smoothstep(.056,.256,length(detail));
    gl_FragColor=vec4(c+.266*clamp(detail,vec3(-.044),vec3(.044))*soft,1.);
  }
`

const plane=()=>new T.WebGLRenderTarget(1,1,{depthBuffer:false,type:T.HalfFloatType})

/** Camera reprojection, local colour clipping and depth rejection. Keep the
 * projection still for close inspections and for input and camera tests. */
export class TemporalAA {
  frame=new T.WebGLRenderTarget(1,1,{depthBuffer:false})
  a=plane()
  b=plane()
  private index=0
  private previous=new T.Matrix4()
  private lastEye=new T.Vector3()
  private orientation=new T.Quaternion()
  private oldFromNew=new T.Matrix4()
  private history={value:this.a.texture}
  private current={value:this.b.texture}
  private blend={value:0}
  private resolve:ReturnType<typeof pass>
  private display:ReturnType<typeof pass>
  constructor(inputs:Record<string,T.IUniform>){
    this.resolve=pass(resolve,{texel:inputs.texel,worldFromClip:inputs.worldFromClip,
      cameraDepth:inputs.cameraDepth,previousFromHere:{value:this.oldFromNew},
      enableHistory:this.blend,previous:this.history,present:{value:this.frame.texture}})
    this.display=pass(display,{texel:inputs.texel,image:this.current})
  }
  begin(c:T.PerspectiveCamera,w:number,h:number){
    const resize=this.frame.width!==w||this.frame.height!==h
    this.frame.setSize(w,h)
    this.a.setSize(w,h)
    this.b.setSize(w,h)
    this.oldFromNew.multiplyMatrices(this.previous,c.matrixWorld).multiply(c.projectionMatrixInverse)
    const cut=resize||this.index===0||c.position.distanceToSquared(this.lastEye)>1.21||
      Math.abs(c.quaternion.dot(this.orientation))<.9926
    this.blend.value=cut?0:1
    this.previous.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse)
    this.lastEye.copy(c.position)
    this.orientation.copy(c.quaternion)
    this.index++
  }
  end(r:T.WebGLRenderer,c:T.PerspectiveCamera){
    this.history.value=this.a.texture
    this.current.value=this.b.texture
    r.setRenderTarget(this.b)
    r.render(this.resolve,c)
    r.setRenderTarget(null)
    r.render(this.display,c)
    const temp=this.a
    this.a=this.b
    this.b=temp
  }
}
