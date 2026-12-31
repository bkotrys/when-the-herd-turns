// Distances are measured in metres on the shaped body, before animation.
// The jaw patches and eyelids are open sheets without an opposite surface.
export const tissueVertex=(sheet:boolean)=>sheet?`
  float enamel=step(1.5,uv.x);
  float thickness=mix(.013+.006*uv.y,.008+.043*(1.-uv.y),enamel);
  vTissue=vec2(thickness*length(modelMatrix[1].xyz),1.);
`:`
  vTissue=vec2(.5*tissue.x*tissue.x*length(modelMatrix[1].xyz),tissue.y);
`

export const cavity=`
  // Apply local cavity loss only to ambient radiance. Direct sunlight
  // has its own moving blockers in the shadow map.
  float cavity=1.-vTissue.y;
  reflectedLight.indirectDiffuse*=1.-.53*cavity;
  reflectedLight.indirectSpecular*=1.-.39*cavity;
`

export const transmitted=`
  float cosine=dot(bulk,toward);
  float through=smoothstep(-.075,.66,-cosine);
  if((through>.0||zone>2.5)&&vTissue.x<.19){
    float exposure=openSun;
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0 && defined(SHADOWMAP_TYPE_PCF)
      // The diffuse boundary spreads across the membrane. Sample a
      // stable footprint in the lamp plane, including during wing beats.
      if(lightFootprint.w>.5&&through>.0&&all(greaterThan(q,vec3(.002)))&&all(lessThan(q,vec3(.998)))){
        float width=min(1.18*lightFootprint.x,.00046);
        float lit=.0;
        for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
          float w=float((2-abs(i))*(2-abs(j)));
          vec3 uvz=q+vec3(vec2(float(i),float(j))*width,-.00042);
          lit+=w*texture(directionalShadowMap[0],uvz);
        }
        exposure=lit*(1./16.);
      }
    #endif
    // Longer optical path at low incidence. The membrane transmits
    // longer wavelengths more readily. These are artistic extinction
    // coefficients, not measurements of living animal tissue.
    float wing=step(2.5,zone);
    float path=max(.0,vTissue.x*densityFactor)*inversesqrt(.22+.78*cosine*cosine);
    vec3 falloff=mix(vec3(69.,113.,157.),vec3(57.,129.,217.),wing);
    vec3 scatter=exp(-falloff*path)*(1.-smoothstep(.128,.19,vTissue.x));
    float dense=mix(.19+.81*organic,1.,wing);
    vec3 stain=sqrt(max(diffuseColor.rgb,vec3(.001)));
    vec3 flux=keyColour*exposure*through*(.51+.49*rim);
    #if NUM_HEMI_LIGHTS > 0
      // Scattered skylight also reaches the underside in the shade.
      flux+=hemisphereLights[0].skyColor*(.067-.051*upSkin)*gridLight.r*wing;
    #endif
    flux*=.42+.58*vTissue.y;
    outgoingLight+=flux*scatter*stain*vec3(.226,.172,.117)*dense;
  }
`
