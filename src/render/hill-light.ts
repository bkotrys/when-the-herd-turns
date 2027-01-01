import {volcano} from '../terrain.ts'
import {catchment} from './watershed.ts'

export const mountainSource=`
  uniform sampler2D mountainMap;
  const vec2 fieldScale=1./vec2(${catchment.width*catchment.spacing}.,${catchment.height*catchment.spacing}.);
  vec2 mountainUV(vec2 p){
    return (p-vec2(${catchment.x}.,${catchment.z}.))*fieldScale;
  }
  float mountainHeight(vec2 uv){
    vec2 h=textureLod(mountainMap,uv,0.).rg;
    return dot(h,vec2(510.,1.9921875))-40.;
  }
`

// Self-shadow the slopes beyond the moving shadow maps. Trace towards
// the actual sun or moon at each terrain vertex. Each step covers a wider
// footprint so the margins of long shadows stay soft as the source moves.
export const hillLight=mountainSource+`
  uniform vec3 sunDirection;
  vec3 hillLight(vec3 p){
    vec3 clear=vec3(1.,1.,0.);
    if(p.y<18.)return clear;
    vec2 uv=mountainUV(p.xz);
    vec2 margin=min(uv,1.-uv);
    float amount=smoothstep(.0,.049,min(margin.x,margin.y))*smoothstep(18.,43.,p.y);
    if(amount<.001)return clear;
    vec2 basin=textureLod(mountainMap,uv,0.).ba;
    float slope=1./max(.02,length(sunDirection.xz));
    vec2 stepUV=sunDirection.xz*slope*fieldScale;
    float sunSlope=sunDirection.y*slope;
    float ray=5.1;
    float shadow=0.;
    for(int i=0;i<13;i++){
      float y=mountainHeight(uv+stepUV*ray);
      float gap=y-p.y-sunSlope*ray-1.339;
      float edge=1.073+.028*ray;
      shadow=max(shadow,smoothstep(-edge,edge,gap));
      ray*=1.412;
    }
    return mix(clear,vec3(1.-shadow,basin),amount);
  }
`

// Lighter ash collects between the harder lava ribs. On the valley rim
// steep, fractured beds shed scree into gullies and subhorizontal ledges.
// Use the same granite scans as the large stones at the foot of the mass.
export const rockFace=`
  vec2 lip=vGround.xz-vec2(${volcano.x}.,${volcano.z}.);
  float range=length(lip);
  float cone=(1.-smoothstep(153.,236.,range))*smoothstep(21.,52.,level);
  float outcropWeight=smoothstep(23.,56.,level+variation*9.)*(1.-smoothstep(.0,.32,vField.w));
  vec2 axisUV=cliff*vec2(.014,.025)+vec2(.003*vGround.y,.004*vGround.x);
  vec2 lavaUV=lip/(61.+.613*range)+.0047*lip;
  vec2 traceUV=mix(axisUV,lavaUV,cone);
  vec2 dTdx=dFdx(traceUV),dTdy=dFdy(traceUV);
  if(outcropWeight>.001){
    vec3 split=textureGrad(worldNoise,traceUV,dTdx,dTdy).gba;
    vec4 face=textureGrad(relief,vec3(traceUV,4.),dTdx,dTdy);
    vec3 debris=textureGrad(earth,vec3(traceUV,4.),dTdx,dTdy).rgb;
    float cracks=clamp(1.09*(face.a-.533)+.728*(split.b-.5)+.444*(split.g-.5),-.7,.7);
    float hollow=clamp(.65*vRidge.z+1.24*(.872-vRidge.g)+.2*variation,.0,1.);
    float incline=smoothstep(.329,.949,worldN.y);
    float height=vGround.y+vGround.x*.121+vGround.z*.086+3.46*variation+cracks*.87;
    float bed=sin(height*.78+vein.a)*.17+.19*sin(height*.293);
    float lens=1.-smoothstep(.14,.37,abs(fract(height*.073)-.44));
    float ledges=smoothstep(.116,.584,bed+.577*cracks+.213*lens);
    float silicate=smoothstep(.24,.56,cracks+.41*hollow+incline*.251);
    vec3 stone=mix(.713*debris,granite.col,.455);
    vec3 cliffColour=stone*mix(vec3(.519,.529,.543),vec3(1.503,1.281,1.099),ledges);
    cliffColour*=clamp(.973+.354*variation+.32*cracks-.29*hollow,.29,1.46);
    vec3 groundCover=vec3(.11,.139,.051)*(.812+.618*split.g-.347*hollow);
    float shrub=smoothstep(.464,.894,incline+.59*variation+split.b*.315-.364*cracks);
    cliffColour=mix(cliffColour,groundCover,shrub*(1.-smoothstep(42.,93.,level))*.597);
    float dryRidge=smoothstep(83.,142.,level+variation*18.);
    float fissure=.786*(.41-vRidge.g)+.69*vRidge.b+.483*cracks;
    float ash=smoothstep(.0,.536,fissure+.379*dryRidge+.084*incline+.67*(split.x-.5));
    vec3 basalt=stone*vec3(.31,.318,.347)*(.626+.424*vein.g+.53*face.b);
    vec3 pumice=stone*vec3(1.677,1.572,1.431)+vec3(.067,.061,.059);
    vec3 lava=mix(basalt,pumice,ash);
    float oxide=smoothstep(.376,.731,.521*split.g+.54*vein.g+.451*(face.a-.52));
    lava*=mix(vec3(.919,.946,1.),vec3(1.082,.941,.812),oxide);
    lava*=.884+.219*silicate+.335*cracks;
    vec3 mineral=mix(cliffColour,lava,cone);
    diffuseColor.rgb=mix(diffuseColor.rgb,mineral*(.638+.427*vField.z)*(.87+.16*vRidge.g),outcropWeight);
    soil.friction=mix(soil.friction,.263+.49*face.b+.18*incline,outcropWeight);
    mudN+=outcropWeight*(face.rg-.5)*vec2(.887,-.79);
  }
`
