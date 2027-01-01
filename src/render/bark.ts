// The fourth channel of the bark normal map is the measured surface
// profile. Heights are centred about the nominal trunk so turning round
// a branch never makes the entire bark texture slide towards one end.
export const barkTrace=`
  float barkRise(float h){return clamp((h-.65)*2.46,-.5,.5);}
  float barkHeight(highp sampler2D profile,vec2 p,vec2 dx,vec2 dy){
    return barkRise(textureGrad(profile,p,dx,dy).a);
  }
  vec2 woodRay(vec3 v,vec3 n,vec3 u,vec3 w,float thickness){
    float slope=dot(n,v);
    vec2 shift=vec2(dot(u,v),dot(w,v))*thickness/max(.175,slope);
    return shift*(smoothstep(.067,.37,slope)*min(1.,.048/max(.0001,length(shift))));
  }
  vec2 traceBark(highp sampler2D profile,vec2 uv,vec2 dx,vec2 dy,vec3 eye,
                 vec3 upright,vec3 d1,vec3 d2,float detail,out float shade){
    shade=1.;
    if(detail<.005)return uv;
    // The reciprocal basis gives UV travel per metre, including the
    // different world scales of branches and buttresses in a batch.
    vec3 surface=cross(d1,d2);
    float area2=dot(surface,surface);
    if(area2<1.e-26)return uv;
    vec3 p=cross(d2,surface)/area2;
    vec3 q=cross(surface,d1)/area2;
    vec3 u=p*dx.x+q*dy.x;
    vec3 v=p*dx.y+q*dy.y;
    u-=upright*dot(u,upright);
    v-=upright*dot(v,upright);
    float thickness=.032*detail*min(1.,1.42/max(.01,max(length(u),length(v))));
    vec2 ray=woodRay(eye,upright,u,v,thickness);
    float stepSize=.1;
    float layer=.5;
    float previous=layer-barkHeight(profile,uv+layer*ray,dx,dy);
    for(int i=1;i<=10;i++){
      layer=.5-float(i)*stepSize;
      float gap=layer-barkHeight(profile,uv+layer*ray,dx,dy);
      if(gap<=.0){
        layer+=stepSize*clamp(-gap/max(.00001,previous-gap),0.,1.);
        break;
      }
      previous=gap;
    }
    vec2 hit=uv+layer*ray;
    // Sunlight grazing a scale of bark can be blocked by the next one.
    vec2 light=woodRay(sunDirection,upright,u,v,thickness);
    if(dot(light,light)>1.e-8){
      float block=.0;
      for(int i=1;i<=5;i++){
        float t=.026*float(i*i);
        float h=layer+t;
        if(h>.5)break;
        float obstruction=barkHeight(profile,hit+t*light,dx,dy)-h;
        block=max(block,smoothstep(.018,.161,obstruction)*(1.-t));
      }
      shade=1.-.681*block*detail;
    }
    return hit;
  }
`

export const barkSample=`
  vec2 bu=dFdx(vMapUv),bv=dFdy(vMapUv);
  vec3 dxWood=dFdx(barkWorld),dyWood=dFdy(barkWorld);
  vec3 observer=cameraPosition-barkWorld;
  float separation=length(observer);
  float reliefGain=stem.x<-.5?.0:reliefDetail*(1.-smoothstep(3.,11.,separation));
  float grooveShadow;
  vec3 surfaceUp=normalize(barkUp);
  vec2 barkUV=traceBark(normalMap,vMapUv,bu,bv,observer/max(.001,separation),
    surfaceUp,dxWood,dyWood,reliefGain,grooveShadow);
  vec4 woodRelief=textureGrad(normalMap,barkUV,bu,bv);
  vec4 surfaceColour=textureGrad(map,barkUV,bu,bv);
  diffuseColor.rgb*=surfaceColour.rgb;
  float crevice=stem.x<-.5?1.:surfaceColour.a;
`

export const barkColour=`
  #include <color_fragment>
  crownCoverage();
  // Two oblique projections break up the growth even where a long
  // root and a vertical trunk cross. The broad stain stays in world
  // space, with the finer colonies following bark pores and grooves.
  vec2 uvWood=vec2(dot(barkWorld,vec3(.113,.041,-.097)),dot(barkWorld,vec3(.046,.119,.084)));
  vec3 moss=texture2D(worldNoise,uvWood).gab;
  vec2 crossUV=vec2(dot(barkWorld,vec3(.172,-.127,.211)),dot(barkWorld,vec3(-.23,-.196,.052)));
  vec3 patchwork=texture2D(worldNoise,crossUV+.134*(moss.xy-.5)).gab;
  float facing=dot(surfaceUp,normalize(vec3(-.486,.64,.79)));
  float age=clamp(.751-.079*stem.y+.288*max(.0,surfaceUp.y)+.214*facing,.076,1.);
  // Pale sapwood in the small branches, silver-grey plates on old
  // exposed surfaces. Rain gathers below them in the darker fissures.
  float ashen=clamp(.294+.47*(moss.x-.5)+.392*(patchwork.y-.5)+.137*facing,.0,.852);
  float grey=dot(diffuseColor.rgb,vec3(.255,.647,.098));
  diffuseColor.rgb=mix(diffuseColor.rgb,grey*vec3(.969,1.,1.062),ashen);
  float maturity=dot(moss-.5,vec3(.497,.315,.174))+dot(patchwork-.5,vec3(.463,.361,.129));
  float cover=smoothstep(-.176,.192,maturity)*age;
  cover=clamp(cover+.193*(1.-crevice),0.,1.);
  float level=barkWorld.y-moisture.z-(barkWorld.x< -213.?29.:0.);
  float tide=level+.231*(moss.g-.5)+.117*(patchwork.x-.5);
  float bank=1.-smoothstep(.016,.873,tide);
  vec3 stain=mix(vec3(.481,.524,.436),vec3(1.),smoothstep(.059,.709,tide));
  diffuseColor.rgb*=stain;
  float wet=clamp(bank+.39*moisture.x,0.,1.);
  float height=barkRise(woodRelief.a);
  vec2 fibres=vec2(.0);
  float detail=1.-smoothstep(5.,17.,separation);
  if(detail>.002){
    vec2 scaleUV=vec2(4.,3.);
    vec4 flakes=textureGrad(normalMap,barkUV*scaleUV+.271,bu*scaleUV,bv*scaleUV);
    vec2 small=(flakes.xy-.5);
    float mottling=barkRise(flakes.a);
    // Fissures retain water and support darker growth. Dry plate edges
    // reveal the original reddish fibres, broken by pale crusts.
    float dew=clamp(.162-.54*height,.0,.58);
    wet=clamp(wet*(1.+detail*dew),.0,1.);
    float shade=clamp(.846*cover+.33*bank+.168*dew,.0,1.);
    vec3 colony=textureGrad(worldNoise,barkUV*1.72,bu*1.72,bv*1.72).gba;
    float growth=shade+.271*(moss.x-.5)+.573*(colony.x-.48)-.247*height+.379*mottling;
    growth+=.207*(colony.z-.5)+.314*(patchwork.y-.5)+.254*(colony.y-.5);
    float tuft=.691+.145*colony.y+.164*patchwork.z;
    cover=mix(cover,tuft*smoothstep(.187,.678,growth),detail);
    float lichen=smoothstep(.644,.74,colony.x+.288*mottling+.168*(colony.z-.5)+.229*(patchwork.y-.5));
    float exposure=clamp(.971+.419*height+.39*mottling,.517,1.31);
    diffuseColor.rgb*=mix(1.,exposure,detail);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.157,.173,.125)*exposure,detail*.537*lichen*(1.-cover));
    fibres=small*detail*(.716+cover*.874);
    woodRelief.b+=.198*detail*(flakes.b-.724);
  }
  vec3 velvet=diffuseColor.rgb*vec3(.451,.689,.389)+vec3(.043,.061,.023)*(.362*moss.x+.213*patchwork.x+.425*patchwork.z);
  velvet*=.67+.577*patchwork.g+.164*moss.z;
  diffuseColor.rgb=mix(diffuseColor.rgb,velvet,cover);
  float pores=clamp(.963+.736*height+.323*(crevice-.826),.512,1.269);
  diffuseColor.rgb*=(1.-wet*.342)*(.554+.526*moss.x+.218*patchwork.y)*pores;
  if(stem.x<-.5){
    // The broken face has its own UV disc and exposed end grain, not
    // the longitudinal ridges of the outer bark.
    vec2 p=(vMapUv-.5)*2.;
    vec3 split=textureGrad(worldNoise,p*.122,bu*.244,bv*.244).gba;
    float r=length(p)+.087*(split.y-.5)+.036*sin(p.x*11.+p.y);
    float ring=sin(63.*r+5.4*split.z);
    float line=smoothstep(.425,.987,ring);
    float width=length(bu)+length(bv);
    float grain=1.-smoothstep(.017,.062,width);
    vec3 wood=mix(vec3(.073,.037,.018),vec3(.193,.125,.061),smoothstep(.0,.891,r));
    float crack=barkRise(woodRelief.a);
    wood*=1.-.208*line*grain;
    wood*=clamp(.431+.98*split.y+.217*split.z+crack*2.43,.107,1.816);
    wood*=1.-.773*smoothstep(.633,.933,r);
    diffuseColor.rgb=wood*vColor.rgb*(1.-.418*wet);
    fibres=(p*ring*.066+(split.yz-.5)*.372+(woodRelief.xy-.5)*1.41)*grain;
    woodRelief=vec4(.5,.5,.843,.65);
  }
`

export const barkNormal=`
  vec2 grain=((woodRelief.xy*2.-1.)*normalScale+fibres)*(1.-.168*wet);
  normal=normalize(tbn*vec3(grain,sqrt(max(.012,1.-dot(grain,grain)))));
`
