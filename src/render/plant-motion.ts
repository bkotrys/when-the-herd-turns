// A single deformation law for both poses. Matching the previous point
// in world space preserves the speed of a branch hit by a neck, a shoot
// struck by a foot or a leaf pushed aside by the moving camera.
export const plantMotion=`
  attribute vec2 flex;
  attribute vec3 bladeArm;
  attribute vec4 treeBand;
  flat out vec3 crownBlend;
  #if defined(SURFACE_MOTION) && defined(CUTTINGS)
    attribute mat4 oldStem;
  #endif
  uniform vec4 eyeGuard;
  uniform vec4 aimGuard;
  uniform vec4 shoulderGuard;
  uniform vec4 movers[5];
  uniform int browsers;
  uniform vec4 neck[18];
  uniform vec3 footprintSpace;
  uniform sampler2D footprintMap;
  #ifdef SURFACE_MOTION
    uniform vec3 oldWind;
    uniform vec2 oldTravel;
    uniform vec4 oldEye;
    uniform vec4 oldAim;
    uniform vec4 oldShoulder;
    uniform vec4 oldMovers[5];
    uniform int oldBrowsers;
    uniform vec4 oldNeck[18];
    uniform vec3 oldPrintSpace;
    uniform sampler2D oldPrints;
    uniform float printChanged;
  #endif
  // A tree has a single wind history, sampled at the root on the slow
  // side of the gust. Its crown lags the gust front. Along a frond, rotate
  // the resting chord about its own attachment instead of translating the
  // two edges independently. The same field drives shadows and velocity.
  vec3 blowing(vec3 root,vec3 arm,vec3 joint,vec3 flux,vec2 travel,float t){
    vec2 breeze=flux.xy;
    vec2 crosswind=vec2(-breeze.y,breeze.x);
    float pressure=flux.z/(1.+.204*flux.z);
    #ifdef GROUND_LAYER
      const float response=1.061;
      const float drag=.69;
    #else
      const float response=.816;
      const float drag=.41;
    #endif
    vec2 uv=root.xz*.0117-travel*.0098;
    vec3 pulse=textureLod(worldNoise,uv,2.64).gab-.5;
    float seed=dot(root.xz,vec2(.831,-.497));
    float phase=seed+2.6*pulse.y;
    float recoil=sin(phase+t*1.196+1.24*pulse.x);
    float load=(.518+1.117*pulse.x+.316*pulse.y+.094*recoil)*pressure;
    vec2 sway=breeze*load+crosswind*pressure*(.37*pulse.y+.053*recoil);
    vec3 motion=vec3(sway.x,0.,sway.y)*flex.x;
    if(flex.y>.0){
      float fan=dot(joint,vec3(1.33,.717,2.14))+seed;
      float burst=smoothstep(-.212,.305,pulse.x+.327*pulse.y);
      // A detached twig keeps the same frequency as it travels.
      float rate=2.86+.84*sin(dot(joint,vec3(1.7,.6,3.8)));
      float oscillation=sin(t*rate+fan+2.78*pulse.z);
      float follow=sin(t*1.83-fan*.83+2.6*pulse.y);
      float trembling=(.123+.221*burst)*oscillation+.232*follow;
      vec2 gust=sway*drag+pressure*(breeze*trembling+crosswind*(.129*oscillation+.178*follow));
      vec2 a=gust*(response*flex.y);
      // Small-angle rotation about an axis normal to the wind. The
      // second-order term keeps the length stable in strong weather.
      float toward=dot(arm.xz,a);
      motion.xz+=a*(arm.y-.5*toward);
      motion.y-=toward+.5*arm.y*dot(a,a);
    }
    return motion;
  }
  #ifdef GROUND_LAYER
  float imprinted(vec3 world,vec2 root,float height,vec3 footprintSpace,highp sampler2D footprintMap){
    vec2 uvStep=(world.xz-footprintSpace.xy)*footprintSpace.z;
    float flattened=.0;
    if(max(abs(uvStep.x),abs(uvStep.y))<.485){
      // A fern can be crushed at its base even when its tips extend
      // past the footprint. Allow for the spread of the root ball.
      vec2 base=(root-footprintSpace.xy)*footprintSpace.z+.5;
      vec2 r=vec2(footprintSpace.z*min(.125,.184*height),.0);
      vec3 roots=textureLod(footprintMap,base,0.).rgb;
      vec3 a=max(textureLod(footprintMap,base+r.xy,0.).rgb,textureLod(footprintMap,base-r.xy,0.).rgb);
      vec3 b=max(textureLod(footprintMap,base+r.yx,0.).rgb,textureLod(footprintMap,base-r.yx,0.).rgb);
      vec3 trampled=max(textureLod(footprintMap,uvStep+.5,0.).rgb,max(roots,.852*max(a,b)));
      flattened=smoothstep(.103,.69,dot(trampled,vec3(.92,.51,.55)));
    }
    return flattened;
  }
  vec3 brushed(vec3 world,vec3 root,float y,float flattened,vec4 movers[5],vec4 eyeGuard,vec4 aimGuard,vec4 shoulderGuard){
    vec3 push=vec3(.0);
    float press=flattened;
    for(int i=0;i<5;i++){
      vec4 m=movers[i];
      vec3 delta=world-m.xyz;
      float hit=1.-smoothstep(.0,m.w+.46,length(delta));
      push.xz+=delta.xz*hit/(.15+length(delta.xz));
      press=max(press,hit);
    }
    // A low camera parts individual shoots as it moves through a clump.
    // Bend the tips away from the sightline in the colour and shadow passes.
    vec3 lens=world-eyeGuard.xyz;
    float ahead=dot(lens,aimGuard.xyz);
    float view=length(lens-ahead*aimGuard.xyz);
    float part=(1.-smoothstep(.028,.296+.102*ahead,view))*
      smoothstep(-.27,.051,ahead)*(1.-smoothstep(.1,aimGuard.w,ahead));
    press=max(press,.921*part);
    push.xz+=.818*part*(lens.xz-ahead*aimGuard.xz)/(.15+view);
    // With the camera off a small animal's hip, the animal and the
    // centre of the frame are on two different sight lines.
    if(shoulderGuard.w>.01){
      float progress=dot(lens,shoulderGuard.xyz);
      vec3 side=lens-progress*shoulderGuard.xyz;
      float width=length(side);
      float uncover=(1.-smoothstep(.117,.535,width))*
        smoothstep(-.19,.224,progress)*(1.-smoothstep(.76,1.13,progress/shoulderGuard.w));
      push.xz+=.91*uncover*side.xz/(.12+width);
      press=max(press,uncover);
    }
    float stem=smoothstep(-.01,.63,y);
    vec3 motion=stem*.458*push;
    motion.y-=max(stem*min(y*.82,.62)*press,max(.0,y)*.937*flattened);
    motion.xz+=flattened*max(.0,y)*vec2(.157,.261);
    // A small animal meets a tall shoot at its stem, below most
    // of the leaves. Bow the whole crown away from that contact,
    // tapering to zero at the root and on either side of the pass.
    vec4 chest=movers[0];
    if(chest.w<.46&&abs(chest.y-root.y)<1.53&&shoulderGuard.w>.0){
      vec2 away=root.xz-chest.xz;
      float touching=1.-smoothstep(.06,.594+chest.w,length(away));
      vec2 axis=away*inversesqrt(.026+dot(away,away));
      float lever=max(.0,y)*(1.-flattened)*touching;
      motion.xz+=axis*(lever*.693);
      motion.y-=lever*.357*(1.-press*.743);
    }
    return motion;
  }
  #else
  vec3 sapling(vec3 world,vec3 root,float scale,vec4 movers[5]){
    float h=world.y-root.y;
    if(scale>.163||h<.04)return vec3(.0);
    vec2 lean=vec2(.0);
    float contact=.0;
    for(int i=0;i<5;i++){
      vec4 body=movers[i];
      if(body.w<1.78||abs(body.y-root.y)>2.47)continue;
      vec2 side=root.xz-body.xz;
      float r=length(side);
      float brush=1.-smoothstep(.42*body.w,body.w+.64,r);
      lean+=side*(brush/max(.53,r));
      contact=max(contact,brush);
    }
    float blade=(1.-smoothstep(.126,.163,scale))*smoothstep(.02,.85,h);
    lean*=blade*min(1.09,.77*h)/max(1.,length(lean));
    return vec3(lean.x,-.74*h*contact*blade,lean.y);
  }
  vec3 browsed(vec3 world,vec3 root,int browsers,vec4 neck[18],vec4 eyeGuard){
    // Test each shoot from the axis of its own tree towards the tip.
    // The heavy trunk and the hand-animated feeding bough stay fixed.
    // Wood, foliage and both shadow materials share this displacement.
    // Each neck probe is within sqrt(63) metres of a deformed vertex
    // and the effect ends at 41 metres from the eye. Beyond their sum
    // neither the current nor previous pose needs the inner joint loop.
    vec3 eyeDelta=world-eyeGuard.xyz;
    if(world.y>root.y+3. && browsers>0 && dot(eyeDelta,eyeDelta)<2401.){
      vec2 radial=world.xz-root.xz;
      float reach=length(radial);
      float bend=.0;
      for(int i=0;i<3;i++){
        if(i>=browsers)break;
        vec3 joint=neck[i*6+2].xyz;
        vec3 delta=joint-world;
        if(dot(delta,delta)>63.||reach<.51)continue;
        float nearLens=1.-smoothstep(29.,41.,distance(eyeGuard.xyz,joint));
        vec2 dir=radial/reach;
        for(int k=0;k<6;k++){
          vec4 link=neck[i*6+k];
          vec2 off=link.xz-root.xz;
          float along=dot(off,dir);
          float height=(link.y-world.y)*.67;
          float lateral=dot(off,vec2(dir.y,-dir.x));
          float separation=length(vec2(lateral,height));
          float r=link.w+.327;
          float limit=along-sqrt(max(.053,r*r-.881*separation*separation));
          float weight=smoothstep(.06,.594,along)*(1.-smoothstep(.894*r,r+.716,separation));
          float excess=reach-limit;
          float push=smoothstep(-.86,.48,excess)*(.782+.614*excess);
          bend=max(bend,push*weight*nearLens);
        }
      }
      if(bend>.0){
        bend=min(bend,min(1.876,reach-.51))*smoothstep(.33,1.37,reach);
        return -vec3(radial.x,.16*reach,radial.y)*(bend/reach);
      }
    }
    return vec3(.0);
  }
  #endif
  vec3 bendOffset;
  vec3 bendPlant(vec3 local){
    mat4 plant=modelMatrix;
    #ifdef USE_INSTANCING
      plant*=instanceMatrix;
    #endif
    float edge=treeBand.y;
    crownBlend=vec3(-1.,edge,.0);
    if(edge!=.0||treeBand.w>.0){
      vec3 centre=plant[3].xyz+vec3(.0,treeBand.x,.0);
      float d=distance(eyeGuard.xyz,centre);
      if(edge!=.0)crownBlend.x=clamp(.5+(d-abs(edge))*.5*treeBand.z,.0,1.);
      if(treeBand.w>.0)crownBlend.z=smoothstep(.79*treeBand.w,treeBand.w,d);
    }
    mat3 basis=mat3(plant);
    vec3 scale2=vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2]));
    vec3 world=(plant*vec4(local,1.)).xyz;
    float height=sqrt(scale2.y);
    vec3 joint=local-bladeArm;
    vec3 chord=(basis*bladeArm)/max(.0001,height);
    vec3 offset=blowing(plant[3].xyz,chord,joint,windFlux.xyz,windTravel,airClock.x);
    #ifdef GROUND_LAYER
      float flatNow=imprinted(world,plant[3].xz,height,footprintSpace,footprintMap);
      offset+=brushed(world,plant[3].xyz,local.y,flatNow,movers,eyeGuard,aimGuard,shoulderGuard);
      offset*=height;
    #else
      offset=height*offset+browsed(world,plant[3].xyz,browsers,neck,eyeGuard);
      #ifndef CUTTINGS
        offset+=sapling(world,plant[3].xyz,height,movers);
      #endif
    #endif
    #ifdef SURFACE_MOTION
      vPreviousShift=vec3(.0);
      if(deltaFrame>.0){
        #ifdef CUTTINGS
          mat4 prior=modelMatrix*oldStem;
          vec3 point=(prior*vec4(local,1.)).xyz;
          vec3 origin=prior[3].xyz;
          float span=length(prior[1].xyz);
        #else
          vec3 point=world;
          vec3 origin=plant[3].xyz;
          float span=height;
        #endif
        #ifdef CUTTINGS
          vec3 oldChord=(mat3(prior)*bladeArm)/max(.0001,span);
        #else
          vec3 oldChord=chord;
        #endif
        vec3 before=blowing(origin,oldChord,joint,oldWind,oldTravel,airClock.x-deltaFrame);
        #ifdef GROUND_LAYER
          float imprint=flatNow;
          if(printChanged>.5)imprint=imprinted(point,origin.xz,span,oldPrintSpace,oldPrints);
          before+=brushed(point,origin,local.y,imprint,oldMovers,oldEye,oldAim,oldShoulder);
          before*=span;
        #else
          before=span*before+browsed(point,origin,oldBrowsers,oldNeck,oldEye);
          #ifndef CUTTINGS
            before+=sapling(point,origin,span,oldMovers);
          #endif
        #endif
        vPreviousShift=(point-world)+(before-offset);
      }
    #endif
    bendOffset=offset;
    return local+(offset*basis)/max(vec3(.00001),scale2);
  }
`
