import * as T from 'three'
import {clamp,hash,mix,smooth,TAU} from '../math.ts'
import type {Animal} from '../sim/animal.ts'
import {microstructure} from './microstructure.ts'

// Polar coordinates. Wrap across the first column with a continuous
// gradient to avoid a bright seam at the back of a turning eye.
function field(u:number,v:number,period:number,seed:number){
  const k=Math.floor(u),j=Math.floor(v)
  const x=(k%period+period)%period,y=(x+1)%period
  const p=smooth(0,1,u-k),q=smooth(0,1,v-j)
  return mix(mix(hash(x,j,seed),hash(y,j,seed),p),mix(hash(x,j+1,seed),hash(y,j+1,seed),p),q)
}

let fibers:T.DataTexture|undefined
export function irisTile(){
  if(fibers)return fibers
  const width=512,rows=128
  const pixels=new Uint8Array(width*rows*4)
  for(let x=0;x<width;x++)for(let y=0;y<rows;y++){
    const u=(x+.5)/width,v=(y+.5)/rows
    const wave=field(17*u,v*2.7,17,856)-.5
    const flow=u+.025*wave+.0021*Math.sin(TAU*(u*11+v*.78))
    const primary=field(flow*61,v*3.1,61,267)
    const twist=flow+.0049*primary+.0013*Math.sin(v*18+wave*31)
    const fine=field(twist*192,v*8.6,192,734)
    const braid=field(twist*125,v*4.8,125,772)
    const folds=field(u*31,v*6,31,799)
    const collarette=.336+.32*wave+.051*(braid-.5)
    const lace=Math.exp(-((v-collarette)**2)*762)
    const groove=field(flow*51,v*8.2,51,616)
    const pits=smooth(.47,.91,groove)*(.33+.67*smooth(.06,.439,v)*(1-smooth(.53,.87,v)))
    const speck=field(flow*69,v*21,69,67)
    const value=(.361*primary+.331*fine+.234*braid+.11*folds+.05*hash(x,y,62))*(1-.846*pits)
    const i=4*(x+y*width)
    pixels[i]=Math.round(255*clamp(value*1.04+.212*lace))
    pixels[i+1]=Math.round(255*clamp(.17+.319*braid+.48*folds+.184*wave))
    pixels[i+2]=Math.round(255*clamp(.78*lace+.71*smooth(.72,.975,speck)*primary))
    pixels[i+3]=Math.round(255*clamp(.153*primary+.47*groove+.414*speck))
  }
  fibers=new T.DataTexture(pixels,width,rows)
  fibers.name='Iris fibres and pigment'
  fibers.wrapS=T.RepeatWrapping
  fibers.generateMipmaps=true
  fibers.magFilter=T.LinearFilter
  fibers.minFilter=T.LinearMipmapLinearFilter
  fibers.needsUpdate=true
  return fibers
}

const varyings=`
  varying vec3 orbital;
  varying vec3 toViewer;
  uniform vec3 eyeCenter,eyeRadii;
`

const colour=`
  vec3 coord=normalize(orbital);
  float yaw=gaze.x*sign(eyeCenter.x)+.31;
  float ratio=clamp(eyeRadii.y/eyeRadii.z,1.,1.93);
  float tilt=gaze.y/ratio;
  vec3 axis=vec3(cos(yaw),0.,sin(yaw));
  vec3 sideAxis=vec3(-axis.z,0.,axis.x);
  vec3 vertical=vec3(-sin(tilt)*axis.x,cos(tilt),-sin(tilt)*axis.z);
  axis=axis*cos(tilt)+vec3(0.,sin(tilt),0.);
  // Resolve a short path through a clear convex cornea to the moving
  // iris below. Keep the specular lobe on the physical outer surface.
  vec3 ray=refract(-normalize(toViewer),normalize(coord/eyeRadii),.734);
  ray=normalize(ray/eyeRadii);
  float travel=clamp((dot(coord,axis)-.843)/max(.264,-dot(axis,ray)),0.,.273);
  vec3 disk=coord+ray*travel;
  vec2 uvEye=vec2(dot(disk,sideAxis),dot(disk,vertical)*ratio);
  uvEye.y+=.061*uvEye.x;
  float rad=length(uvEye);
  float inner=.246+.859*gaze.z;
  float fraction=(rad-inner)/max(.11,.618-inner);
  float polar=atan(uvEye.y,uvEye.x+.00001)*.159154943+.5+irisTurn;
  vec2 dx=dFdx(uvEye),dy=dFdy(uvEye);
  vec2 tangent=.159154943*vec2(-uvEye.y,uvEye.x)/max(.031,dot(uvEye,uvEye));
  vec4 pigment=textureGrad(irisMap,vec2(polar,fraction),
    vec2(dot(dx,tangent),dFdx(fraction)),vec2(dot(dy,tangent),dFdy(fraction)));
  float margin=inner+.013*(pigment.a-.49);
  float penumbra=clamp(fwidth(rad)*.66,.004,.119);
  float ink=1.-smoothstep(margin-penumbra,margin+penumbra,rad);
  float arch=1.-smoothstep(-.07,.514,coord.y-.106*coord.z);
  float intensity=.223+1.79*pow(pigment.r,1.31);
  vec3 amber=eyeColour*mix(vec3(1.47,.828,.581),vec3(.69,1.084,1.213),pigment.g);
  vec3 iris=amber*intensity+vec3(.274,.157,.058)*pigment.b;
  iris*=.712+.303*smoothstep(.04,.331,fraction);
  iris*=(.279+.91*arch)*(.617+.486*smoothstep(.58,.982,dot(coord,axis)));
  float outer=smoothstep(.462,.615,rad+.032*(pigment.a-.47));
  vec3 edge=mix(vec3(.006,.004,.003),vec3(.097,.044,.022),smoothstep(.751,1.,rad));
  vec3 lens=mix(iris,edge,outer);
  diffuseColor.rgb=mix(lens,vec3(.0019,.0013,.0009),ink);
`

export function eye(a:Animal,m:T.MeshStandardMaterial,mesh:T.SkinnedMesh,gaze:T.Vector4){
  const g=mesh.geometry
  if(!g.boundingBox)g.computeBoundingBox()
  const mid=g.boundingBox!.getCenter(new T.Vector3())
  const radii=g.boundingBox!.getSize(new T.Vector3()).multiplyScalar(.5)
  const tone=new T.Color(({rex:'#ab692b',trike:'#907237',brachio:'#76402b',raptor:'#d5a656',ptera:'#897430',anky:'#a57a29',para:'#955333',stego:'#7c6134',spino:'#bc8437'})[a.kind])
    .lerp(new T.Color('#674733'),hash(a.id,986)*.82)
  m.map=null
  m.roughness=.107
  m.customProgramCacheKey=()=> 'iris'
  m.onBeforeCompile=shader=>{
    shader.uniforms.eyeCenter={value:mid}
    shader.uniforms.eyeRadii={value:radii}
    shader.uniforms.eyeColour={value:tone}
    shader.uniforms.gaze={value:gaze}
    shader.uniforms.irisTurn={value:hash(a.id,mid.x>0?383:527)}
    shader.uniforms.irisMap={value:irisTile()}
    shader.vertexShader=varyings+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      orbital=(position-eyeCenter)/eyeRadii;
      vec3 eyeRay=(-mvPosition.xyz)*mat3(modelViewMatrix);
      #ifdef USE_SKINNING
        eyeRay=eyeRay*mat3(skinMatrix);
      #endif
      toViewer=eyeRay;
      orbital.x*=sign(eyeCenter.x);
      toViewer.x*=sign(eyeCenter.x);
    `)
    shader.fragmentShader=varyings+`
      uniform vec3 eyeColour;
      uniform vec4 gaze;
      uniform float irisTurn;
      uniform sampler2D irisMap;
    `+shader.fragmentShader
      .replace('#include <map_fragment>',colour)
      .replace('#include <opaque_fragment>',`
        float lid=.392*sqrt(max(.0,1.-orbital.z*orbital.z))-.037*orbital.z;
        float moisture=exp(-78.*abs(orbital.y+lid))*(1.-smoothstep(.0,.617,abs(orbital.z+.146)));
        outgoingLight=(.71+.28*arch)*outgoingLight+(.294+.726*moisture)*reflectedLight.indirectSpecular;
        #include <opaque_fragment>
      `)
    microstructure(shader,'tear','orbital.zy*.52','1.',.104,.146)
  }
}
