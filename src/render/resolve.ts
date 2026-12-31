import * as T from 'three'
import {optics,shutter} from './shutter.ts'
import {pass} from './fullscreen.ts'

// Temporal reconstruction occurs in a reversible HDR working space.
const resolve=optics+`
  uniform sampler2D present;
  uniform sampler2D previous;
  uniform vec2 jitterShift;
  uniform float confidence;
  vec3 colour(vec2 d){return compressLight(texture2D(present,screen+d*texel).rgb);}
  // Pixels of the uncovered background can have zero velocity. Check
  // nearby motion in both axes. Along an oblique wing edge the nearest
  // moving sample can be across the contour from the projected motion.
  float motionDifference(vec2 at,vec4 here){
    vec4 nearFlow=texture2D(motionField,at);
    vec2 delta=(nearFlow.xy-here.xy)/texel;
    float travel=(nearFlow.w-here.w)*24.;
    return dot(delta,delta)+travel*travel;
  }
  float uncovering(vec4 here){
    vec2 x=vec2(texel.x,.0),y=vec2(.0,texel.y);
    float l=motionDifference(screen-x,here);
    float r=motionDifference(screen+x,here);
    float d=motionDifference(screen-y,here);
    float u=motionDifference(screen+y,here);
    return smoothstep(.0013,.0605,max(max(l,r),max(d,u)));
  }
  // Bicubic reconstruction of history with the four tiny outer corners
  // omitted. Plain bilinear samples blur the scales on a turning shoulder.
  vec4 reconstruct(vec2 uv){
    vec2 samplePixel=uv/texel;
    vec2 p=floor(samplePixel-.5)+.5;
    vec2 t=samplePixel-p;
    vec2 a=-.58*t*(1.-t)*(1.-t);
    vec2 b=1.+t*t*(-2.42+1.42*t);
    vec2 c=t*(.58+t*(1.84-1.42*t));
    vec2 d=-.58*t*t*(1.-t);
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
    vec4 sampleNow=texture2D(present,screen);
    vec3 c=compressLight(sampleNow.rgb);
    vec4 speed=texture2D(motionField,screen);
    vec2 uv=screen+speed.xy;
    vec2 edge=min(uv,1.-uv);
    if(enableHistory<.5||speed.z<=.0||min(edge.x,edge.y)<.001){
      gl_FragColor=vec4(c,z);
      return;
    }
    vec4 history=reconstruct(uv);
    float velocity=length(speed.xy/texel);
    float dz=abs(history.w-speed.z*z)/max(.21,z);
    float depthOK=1.-smoothstep(.013,.113,dz);
    vec3 left=colour(vec2(-1,0)), right=colour(vec2(1,0));
    vec3 up=colour(vec2(0,1)), down=colour(vec2(0,-1));
    vec3 lo=min(c,min(min(left,right),min(up,down)));
    vec3 hi=max(c,max(max(left,right),max(up,down)));
    // Narrow leaves and diagonal wing edges can pass between the cardinal
    // samples. Admit fractional coverage from the corners, keeping twice as
    // much weight on the centre and direct neighbours in the variance test.
    vec3 tl=colour(vec2(-1,1)),tr=colour(vec2(1,1));
    vec3 bl=colour(vec2(-1,-1)),br=colour(vec2(1,-1));
    vec3 cornersLo=min(min(tl,tr),min(bl,br)),cornersHi=max(max(tl,tr),max(bl,br));
    lo=mix(lo,min(lo,cornersLo),.36);
    hi=mix(hi,max(hi,cornersHi),.36);
    vec3 mean=(c+left+right+up+down+.5*(tl+tr+bl+br))/7.;
    vec3 variance=(c*c+left*left+right*right+up*up+down*down+.5*(tl*tl+tr*tr+bl*bl+br*br))/7.-mean*mean;
    float quiet=1.-smoothstep(.64,4.6,velocity);
    vec3 radius=(1.38+.813*quiet)*sqrt(max(vec3(.000001),variance))+.004;
    lo=max(lo-.003,mean-radius);
    hi=min(hi+.003,mean+radius);
    // Estimate the sample at pixel centre. Reprojection uses a stable
    // display grid, rather than following the subpixel camera offset.
    vec2 j=jitterShift;
    vec3 raw=c;
    vec3 centered=c+.5*(j.x*(left-right)+j.y*(down-up));
    centered+=.5*(j.x*j.x*(left+right-2.*c)+j.y*j.y*(up+down-2.*c));
    centered+=.25*j.x*j.y*(tr+bl-tl-br);
    c=clamp(centered,lo,hi);
    vec3 luma=vec3(.236,.686,.078);
    // Alternate coverage of a twig and the distant sky is expected near
    // a subpixel edge, even though their depths disagree completely.
    float edgeRange=dot(hi-lo,luma);
    float allowance=quiet*(.003+.147*edgeRange);
    vec3 carried=clamp(history.rgb,max(vec3(.0),lo-allowance),min(vec3(.996),hi+allowance));
    float difference=abs(dot(history.rgb-c,luma));
    float jump=difference/(.069+dot(hi-lo,luma));
    // The projected depth of the moving wing and the point formerly behind
    // it will disagree. Do not retain the old outline on newly exposed sky.
    float accept=mix(.274+.72*quiet,1.,depthOK)*(1.-.92*smoothstep(.43+.49*quiet,1.13+.39*quiet,jump));
    float behind=smoothstep(.037,.193,(speed.z*z-history.w)/max(.21,z));
    float stale=max(behind,smoothstep(.18,.487,jump));
    if(stale>.0&&edgeRange>.026){
      float freed=uncovering(speed)*stale;
      accept*=1.-freed;
      c=mix(c,raw,freed);
    }
    float preserve=(1.-smoothstep(6.,16.,z))*(1.-smoothstep(.043,.185,edgeRange));
    float weight=(.826+.116*quiet-.214*smoothstep(3.,40.,velocity))*(1.-.122*preserve);
    weight*=mix(.76+.217*quiet,1.,sampleNow.a);
    // Reject history at a cut, then grow it as a running mean. A stationary
    // pixel can integrate a complete cycle even if the camera is at rest.
    float still=1.-smoothstep(.017,.218,velocity);
    weight=mix(weight,.981,still);
    weight=min(weight,confidence)*accept;
    gl_FragColor=vec4(mix(c,carried,weight),z);
  }
`
const plane=()=>new T.WebGLRenderTarget(1,1,{depthBuffer:false,type:T.HalfFloatType})
// Two interleaved four-frame rotations. Each has a zero mean, so
// a slow pan can converge before the full eight-frame cycle completes.
const sequence=[[1,5],[-5,1],[-1,-5],[5,-1],[-3,7],[-7,-3],[3,-7],[7,3]]

/** Subpixel sampling is confined to the scene pass. Input picking, shadow
 * stabilisation, audio and the next frame see the original camera. */
export class TemporalAA {
  frame=plane()
  a=plane()
  b=plane()
  private index=0
  private lastTime=-1
  private previous=new T.Matrix4()
  private lastEye=new T.Vector3()
  private orientation=new T.Quaternion()
  private oldFromNew=new T.Matrix4()
  private lastClip=new T.Matrix4()
  private projection=new T.Matrix4()
  private inverse=new T.Matrix4()
  private shift=new T.Vector2()
  private mass=0
  private lastFlash=0
  private confidence={value:0}
  private history={value:this.a.texture}
  private current={value:this.b.texture}
  private blend={value:0}
  private exposure={value:0}
  reprojection={
    previousStable:{value:this.lastClip},currentStable:{value:this.previous},
    previousFromHere:{value:this.oldFromNew},frameInterval:{value:0},enableHistory:this.blend
  }
  private resolve:ReturnType<typeof pass>
  private lens:ReturnType<typeof pass>
  reduced=false
  get cut(){return this.blend.value===0}
  invalidate(){this.index=0}
  constructor(inputs:Record<string,T.IUniform>){
    const uniforms={texel:inputs.texel,worldFromClip:inputs.worldFromClip,
      cameraDepth:inputs.cameraDepth,enableHistory:this.blend,motionField:inputs.motionField}
    this.resolve=pass(resolve,{...uniforms,previous:this.history,present:{value:this.frame.texture},
      jitterShift:{value:this.shift},confidence:this.confidence})
    this.lens=pass(shutter,{...uniforms,resolved:this.current,exposureFraction:this.exposure,
      glass:inputs.glass})
  }
  get passes(){return [this.resolve,this.lens]}
  begin(c:T.PerspectiveCamera,w:number,h:number,time:number,flash=0){
    const resize=this.frame.width!==w||this.frame.height!==h
    this.frame.setSize(w,h)
    this.a.setSize(w,h)
    this.b.setSize(w,h)
    const dt=time-this.lastTime
    this.lastTime=time
    this.lastClip.copy(this.previous)
    this.oldFromNew.multiplyMatrices(this.previous,c.matrixWorld).multiply(c.projectionMatrixInverse)
    const travel=c.position.distanceToSquared(this.lastEye)
    const turn=Math.min(1,Math.abs(c.quaternion.dot(this.orientation)))
    const cut=resize||this.index===0||dt<0||dt>.11||travel>1.21||turn<.9926
    this.blend.value=cut?0:1
    if(cut)this.index=0
    // A lightning pulse changes the whole scene in a single frame.
    // Keep motion intact but shorten the integration window as the
    // incident light changes, then rebuild it after the pulse.
    const change=Math.abs(flash-this.lastFlash)
    this.lastFlash=flash
    this.mass=cut?0:Math.min(64,this.mass+1,change>0?1/(27*change):64)
    this.confidence.value=this.mass/(this.mass+1)
    this.reprojection.frameInterval.value=cut?0:Math.max(0,dt)
    this.exposure.value=this.reduced||cut||dt<=0?0:Math.min(.71,1/(145*dt))
    this.previous.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse)
    this.lastEye.copy(c.position)
    this.orientation.copy(c.quaternion)
    this.projection.copy(c.projectionMatrix)
    this.inverse.copy(c.projectionMatrixInverse)
    const [dx,dy]=sequence[(this.index+sequence.length-1)%sequence.length]
    this.shift.set(dx,dy).multiplyScalar(cut?0:.836/16)
    c.projectionMatrix.elements[8]+=2*this.shift.x/w
    c.projectionMatrix.elements[9]+=2*this.shift.y/h
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert()
    this.index++
  }
  end(r:T.WebGLRenderer,c:T.PerspectiveCamera){
    c.projectionMatrix.copy(this.projection)
    c.projectionMatrixInverse.copy(this.inverse)
    this.history.value=this.a.texture
    this.current.value=this.b.texture
    r.setRenderTarget(this.b)
    r.render(this.resolve,c)
    r.setRenderTarget(this.frame)
    r.render(this.lens,c)
    const temp=this.a
    this.a=this.b
    this.b=temp
  }
}
