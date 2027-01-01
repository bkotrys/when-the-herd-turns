import {ground} from '../terrain.ts'
import type {Obstacle} from '../sim/habitat.ts'

// Only the neighbourhoods of rooted trees need full-resolution terrain.
// The grid has the same half-metre lattice and triangle diagonal as ground().
// Two bytes cover −32…224 m at 1 / 256 m precision. Zero marks unused space.
export const bedWidth=1280,bedHeight=1088
export type Root=Pick<Obstacle,'x'|'z'|'r'>
export function rootBed(roots:Root[]){
  const field=new Uint8Array(2*bedWidth*bedHeight)
  const lowest=new Float32Array(roots.length).fill(Infinity)
  for(const [index,{x,z,r}] of roots.entries()){
    const u=Math.round(x*2)+bedWidth/2,v=Math.round(z*2)+bedHeight/2
    const radius=Math.ceil(13.8*r)+3
    for(let i=-radius;i<=radius;i++){
      const b=i+v
      if(b<0||b>=bedHeight)continue
      const w=Math.floor(Math.sqrt(radius*radius-i*i))
      for(let a=Math.max(0,u-w);a<=Math.min(bedWidth-1,u+w);a++){
        const j=2*(a+b*bedWidth)
        if(!field[j]){
          const h=ground((a-bedWidth/2)*.5,(b-bedHeight/2)*.5)
          const bits=Math.max(1,Math.min(65535,Math.round((h+32)*256)))
          field[j]=bits>>>8
          field[j+1]=bits&255
        }
        lowest[index]=Math.min(lowest[index],field[j]+field[j+1]/256-32)
      }
    }
  }
  return {field,lowest}
}

// Inverse-transpose the surface normal with the vertical displacement.
// Called before wind, so static terrain never acquires an apparent velocity.
export const fitRoots=`
  uniform highp sampler2D rootBed;
  float floorSample(ivec2 cell){
    return dot(texelFetch(rootBed,cell,0).rg,vec2(255.,255./256.))-32.;
  }
  void rootJoint(inout vec3 local,inout vec3 n){
    #if defined(USE_INSTANCING) && !defined(CUTTINGS)
      if(treeBand.w>=0.||local.y>2.12)return;
      vec3 base=instanceMatrix[3].xyz;
      mat3 frame=mat3(instanceMatrix);
      vec2 world=base.xz+(frame*local).xz;
      ivec2 size=textureSize(rootBed,0);
      vec2 p=world*2.+vec2(size)*.5;
      ivec2 o=ivec2(floor(p));
      if(any(lessThan(o,ivec2(0)))||any(greaterThanEqual(o,size-1)))return;
      vec2 f=p-vec2(o);
      bool top=f.x+f.y>1.;
      float corner=floorSample(o+ivec2(top?1:0));
      float a=floorSample(o+ivec2(1,0)),b=floorSample(o+ivec2(0,1));
      if(min(min(a,b),corner)<=-31.)return;
      vec2 slope=top?corner-vec2(b,a):vec2(a,b)-corner;
      float h=corner+dot(slope,top?f-1.:f);
      float height=length(frame[1]);
      float rise=h-base.y-.063;
      float span=min(1.,.817*height);
      float t=clamp((local.y-.21)/1.91,.0,1.);
      float blend=1.-t*t*(3.-2.*t);
      // On a descending bank the roots may extend all the way to
      // the ground. On an uphill slope, limit compression so the
      // surface never folds back through the stem.
      float delta=min(rise,span)/height;
      local.y+=delta*blend;
      n.y/=1.-6.*delta*t*(1.-t)/1.91;
      if(rise<span)
        n.xz-=n.y*blend*(2./height)*vec2(dot(slope,frame[0].xz),dot(slope,frame[2].xz));
    #endif
  }
`
