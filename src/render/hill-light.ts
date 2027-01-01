import {volcano} from '../terrain.ts'
import {drainage} from './divide.ts'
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

// Continuous rock coordinates run across joints. Layer thickness varies
// with settling and dip. Incisions and snow on steep shelves follow the
// finer erosion field from the same world positions as the mesh.
export const rockFace=`
  vec2 lip=vGround.xz-vec2(${volcano.x}.,${volcano.z}.);
  float range=length(lip);
  float cone=(1.-smoothstep(185.,285.,range))*smoothstep(21.,52.,level);
  float seaRock=smoothstep(294.,377.,vGround.x);
  float outcropWeight=max(smoothstep(21.,54.,level+variation*8.),seaRock*smoothstep(-.4,.86,level));
  outcropWeight*=1.-smoothstep(.0,.32,vField.w);
  vec2 stoneUV=vec2(dot(flatPosition,vec2(.0141,-.0118))+.0027*vGround.y,
    -.0191*vGround.y+.0045*vGround.z+.0031*vGround.x);
  vec2 dTdx=dFdx(stoneUV),dTdy=dFdy(stoneUV);
  vec2 scarUV=(flatPosition-vec2(${drainage.x}.,${drainage.z}.))/${drainage.side*drainage.spacing}.;
  vec2 dsx=dFdx(scarUV),dsy=dFdy(scarUV);
  // Salt spray reveals beds of hard stone on the outer cliffs. Trace a
  // tilted, folded bed and vertical drainage down it in world space so
  // the faces on opposite sides of a spur meet at the same seam.
  vec2 bedding=vec2(dot(vGround.xz,vec2(.047,-.043)),
    .081*vGround.y+.014*vGround.z-.007*vGround.x);
  vec2 bedDx=dFdx(bedding),bedDy=dFdy(bedding);
  float headland=smoothstep(164.,269.,vGround.x);
  if(outcropWeight>.001){
    vec3 split=textureGrad(worldNoise,stoneUV*.734,dTdx*.734,dTdy*.734).gba;
    vec4 face=textureGrad(relief,vec3(stoneUV,4.),dTdx,dTdy);
    vec3 debris=textureGrad(earth,vec3(stoneUV,4.),dTdx,dTdy).rgb;
    vec3 eroded=textureGrad(tributaries,scarUV,dsx,dsy).rgb;
    vec2 aspect=(eroded.rg*255.-128.)/126.;
    vec3 facet=normalize(vec3(aspect.x,max(.019,1.-dot(abs(aspect),vec2(1.))),aspect.y));
    vec2 border=min(scarUV,1.-scarUV);
    float span=smoothstep(.002,.047,min(border.x,border.y));
    float high=smoothstep(.0,68.,max(abs(vGround.z)-201.,max(-vGround.x-283.,vGround.x-287.)));
    float mask=span*max(high,seaRock)*smoothstep(9.6,18.3,vGround.y)*smoothstep(23.,111.,dst);
    // Keep the side of a silhouette facing away from the hidden slope.
    float weight=mask*(.56+.31*smoothstep(-.29,.29,dot(facet,worldN)));
    worldN=normalize(mix(worldN,facet,weight));
    float hollow=clamp(1.34*(.88-vRidge.g)+.37*vRidge.z,.0,1.);
    float catchment=mix(hollow,eroded.b,mask);
    float cracks=clamp(1.17*(face.a-.51)+.682*(split.b-.5)+.57*(split.g-.5),-.7,.7);
    float incline=smoothstep(.359,.879,worldN.y);
    float bed=clamp(.431+.94*cracks+.912*variation+.41*(split.x-.5),.0,1.);
    float basalt=mix(.73,1.31,bed)*(.91+.493*(face.b-.5));
    // Neutral volcanic stone, with warmer exposed beds beneath the
    // weathered skin and iron-rich debris below the older high peaks.
    vec3 stone=mix(.738*debris,granite.col,.314);
    float older=max(high,smoothstep(42.,86.,vGround.y))*(1.-cone);
    vec3 cliffColour=stone*mix(vec3(.478,.554,.634),vec3(.964,.931,.864),bed);
    cliffColour=mix(cliffColour,dot(cliffColour,vec3(.239,.612,.149))*vec3(.739,.888,1.024),.777*older);
    float dark=.72+.3*basalt+.439*cracks-.29*hollow-.248*catchment;
    cliffColour*=clamp(dark,.214,1.48);
    float volume=.74*incline+.716*variation+.68*(split.z-.5)-.31*cracks+.46*catchment+.16*seaRock;
    float shrub=smoothstep(.149,.619,volume);
    float forest=1.-smoothstep(72.,138.,vGround.y+variation*53.);
    vec3 heath=mix(vec3(.031,.058,.024),vec3(.102,.121,.046),bed)*(.58+.541*split.g);
    vec3 greenCliff=mix(cliffColour,heath,forest*shrub*.854);
    vec3 scree=stone*vec3(.167,.223,.268)*(.597+.464*vein.g+.46*face.b);
    vec3 pumice=stone*vec3(1.131,1.023,.986)+vec3(.078,.087,.096);
    float ash=smoothstep(.317,.888,.081+.693*catchment+.148*incline+.721*cracks+.258*bed+.249*variation);
    vec3 lava=mix(scree,pumice,ash)*(.837+.262*split.g-.162*hollow);
    vec3 mineral=mix(greenCliff,lava,cone*smoothstep(36.,103.,vGround.y+cracks*22.));
    // The highest old ridges retain pale snowfields. Wind scours ribs and
    // transports snow into gullies. The active caldera stays bare.
    float lee=smoothstep(-.47,.69,dot(worldN,vec3(-.72,.23,-.52)));
    float frost=vGround.y+91.*variation+51.*cracks+36.*(split.r-.5)+35.*lee;
    float drift=smoothstep(172.,273.,frost)*(1.-cone)*(1.-seaRock);
    float rest=.61*incline+.55*catchment+.14*lee+.184*split.b-.241*cracks;
    float firn=drift*smoothstep(.548,.99,rest+.293*drift);
    vec3 ice=mix(vec3(.335,.426,.524),vec3(.87,.884,.914),.596*incline+.441*split.b);
    mineral=mix(mineral,ice,firn);
    if(headland>.003){
      vec2 cut=bedding+vec2(.131*variation+.086*(split.z-.5),.173*variation+.051*(split.x-.5));
      vec2 stroke=vec2(1.106,2.733);
      vec3 cleft=textureGrad(worldNoise,cut*stroke,bedDx*stroke,bedDy*stroke).gab;
      vec2 rill=vec2(1.717,.292);
      vec2 seep=textureGrad(worldNoise,cut*rill,bedDx*rill,bedDy*rill).ag;
      float joint=1.-smoothstep(.262,.413,.63*cleft.x+.37*cleft.z+.077*variation);
      float drip=smoothstep(.382,.657,seep.x+.147*(seep.y-.5)+.19*variation);
      float fleck=smoothstep(.493,.792,.417*seep.y+.583*cleft.y-.263*variation);
      vec3 stripe=mix(vec3(.677,.693,.732),vec3(1.201,1.109,.986),smoothstep(.244,.685,cleft.g));
      stripe*=(1.-joint*.527)*(.761+.398*drip+.219*(cleft.b-.5));
      vec3 salt=stone*vec3(.811,.796,.733)*(.74+.398*seep.y);
      vec3 rock=mix(mineral*stripe,salt,fleck*.571*(1.-joint));
      float cliff=headland*(1.-.91*incline);
      mineral=mix(mineral,rock,cliff);
      worldN=normalize(worldN+cliff*vec3(.479*(seep.y-.5),.762*(cleft.g-.5),.397*(cleft.r-.5)));
    }
    mineral*=mix(.53,1.047,vField.z)*(.71+.31*vRidge.g);
    diffuseColor.rgb=mix(diffuseColor.rgb,mineral,outcropWeight);
    soil.friction=mix(soil.friction,.263+.49*face.b+.18*incline,outcropWeight);
    mudN=mix(mudN,(face.rg-.5)*vec2(.713,-.741)+.064*(split.xy-.5),outcropWeight);
  }
`
