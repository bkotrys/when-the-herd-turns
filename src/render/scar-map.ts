import {clamp,hash,mix,smooth} from '../math.ts'

/** One four-way tile. Separate channels for bruising, exposed skin, depth
 * and raised edges. The cuts taper along a bent path and break up at the
 * edge of individual scales. Widths here are fractions of the impact radius. */
export function scarMap(data:Uint8Array,side:number){
  const half=side/2
  for(let style=0;style<4;style++){
    const origin=(style%2+(style>>1)*side)*half
    let stroke=0
    const gouge=(x:number,y:number,dx:number,dy:number,width:number,
      taper:number,bend:number,power:number)=>{
      const length=Math.hypot(dx,dy),seed=++stroke+style*71
      const u=dx/length,v=dy/length
      const margin=width*3.2+Math.abs(bend)+.031
      const startX=Math.max(0,Math.floor((1+Math.min(x,x+dx)-margin)*half*.5))
      const startY=Math.max(0,Math.floor((1+Math.min(y,y+dy)-margin)*half*.5))
      const endX=Math.min(half,(1+Math.max(x,x+dx)+margin)*half*.5)
      const endY=Math.min(half,(1+Math.max(y,y+dy)+margin)*half*.5)
      for(let j=startY;j<endY;j++)for(let i=startX;i<endX;i++){
        const s=(i+.5)*2/half-1-x,t=(j+.5)*2/half-1-y
        const reach=(s*u+t*v)/length
        const f=clamp(reach)
        const arc=Math.sin(f*Math.PI)
        const ripple=Math.sin(seed+f*7.3)*.116+Math.sin(seed*.53+f*33)*.036
        const across=s*v-t*u-arc*(bend+width*ripple)
        const grit=hash(i,j,95)
        const size=width*mix(1,taper,f)*(.84+.194*arc+.087*Math.sin(seed+f*24))
        const dist=Math.sqrt(across*across+((reach-f)*length)**2)
        const r=dist/size+.282*(grit-.5)
        if(r>=3.1)continue
        const k=4*(origin+i+j*side)
        const add=(channel:number,value:number)=>{
          data[k+channel]=Math.max(data[k+channel],Math.round(255*clamp(value)))
        }
        const broken=1-smooth(.39,1.56,r)
        const tear=power*mix(1,.64+grit*.31,f)
        add(0,power*(1-smooth(.59,3.09,r))*(.72+.28*grit))
        add(1,broken*tear)
        add(2,tear*(1-smooth(.08,.75,r)))
        add(3,tear*(1-smooth(.084,.55,Math.abs(r-1.11)))*(.452+.53*grit))
      }
    }
    if(style===0){
      // Only a few crowns break the surface before the prey pulls free.
      // Let the drag side tear farther and leave the other row bruised.
      gouge(-.317,-.111,.497,-.135,.103,.58,-.061,.33)
      gouge(-.291,-.136,-.092,.178,.044,.18,.009,.82)
      gouge(-.141,-.208,-.111,.347,.079,.13,-.032,1)
      gouge(-.132,-.197,-.041,.123,.057,.69,.01,.95)
      gouge(-.217,.019,-.134,.063,.029,.22,.006,.56)
      gouge(.021,-.251,-.119,.454,.058,.089,.019,.96)
      gouge(.063,-.233,-.06,.124,.047,.18,.009,.79)
      gouge(.192,-.158,-.047,.195,.053,.27,-.036,.72)
      gouge(.311,-.117,-.027,.073,.028,.14,-.011,.68)
      gouge(.385,.009,-.038,.052,.022,.28,-.017,.44)
      gouge(.132,.161,-.238,.073,.102,.41,-.037,.33)
      gouge(.167,.157,-.059,.063,.041,.19,.021,.71)
      gouge(-.017,.198,-.051,.095,.052,.28,.013,.88)
      gouge(-.187,.162,-.066,.054,.03,.19,.009,.68)
      // A few of the edges are rubbed against the neighbouring scales.
      for(let i=0;i<37;i++){
        const s=hash(i,18)-.5
        gouge(s*.74,-.191+s*s*.56+.271*(hash(i,5)-.5),-.037*hash(i,6),
          .051*hash(i,10)+.02,.007+.023*hash(i,28),.38,-.006,.24+.37*hash(i,67))
      }
    }else if(style===1){
      gouge(.083,-.43,-.126,.849,.129,.19,-.078,1)
      gouge(.124,-.371,-.043,.493,.043,.19,-.044,.84)
      gouge(-.02,-.207,-.21,.71,.051,.087,.014,.68)
      gouge(.045,-.384,-.244,.263,.049,.21,-.064,.7)
    }else if(style===2){
      gouge(-.38,-.625,.108,1.095,.083,.192,-.102,.878)
      gouge(-.094,-.658,.181,1.28,.095,.17,-.071,.978)
      gouge(.197,-.594,.171,.98,.061,.17,-.047,.782)
      gouge(.357,-.357,.146,.537,.027,.161,-.077,.59)
    }else{
      gouge(-.336,-.097,.534,.186,.266,.702,.068,.794)
      for(let i=0;i<11;i++)gouge(-.37+.66*hash(i,8),-.29+.472*hash(i,21),
        .082,.22*hash(i,35)+.12,.02+.031*hash(i,5),.23,-.017,.47+.41*hash(i,78))
    }
    for(let j=0;j<half;j++)for(let i=0;i<half;i++){
      const k=4*(origin+i+j*side)
      const edge=smooth(0,.14,1-Math.max(Math.abs(2*i/half-1),Math.abs(2*j/half-1)))
      for(let c=0;c<4;c++)data[k+c]=Math.round(data[k+c]*edge)
    }
  }
}

export const injuries=`
  if(skinTime.w>0.&&zone<1.5){
    vec3 dpdx=dFdx(p),dpdy=dFdy(p);
    vec3 surfaceN=normalize(vAxis);
    for(int i=0;i<3;i++){
      float inv=wound[i].w;
      vec3 delta=(p-wound[i].xyz)*inv;
      if(inv==0.||dot(delta,delta)>1.18)continue;
      vec3 n=woundFacing[i].xyz;
      vec3 v=woundAxis[i].xyz;
      vec3 u=cross(v,n);
      float facing=smoothstep(-.17,.37,dot(surfaceN,n));
      float local=facing*(1.-smoothstep(.19,.51,abs(dot(n,delta))))*woundAxis[i].w;
      vec4 state=woundState[i];
      float fresh=state.x,seed=state.w;
      // The teeth drag in the tangent plane. Shear the punctures in that
      // direction and keep the much thinner runnels on the fall line.
      float flip=sign(seed-.5);
      float slant=state.z*.62+.137*(seed-.5);
      float spread=.891+.347*seed;
      vec2 uv=vec2(dot(delta,u),dot(delta,v));
      uv+=vec2(cow.g-.5,crest.g-.5)*.094+vec2(seam,scute)*.036;
      uv.x*=flip*spread;
      uv.y*=1.14-.227*seed;
      float id=woundFacing[i].w;
      vec2 tile=vec2(mod(id,2.),floor(id*.5));
      float skew=slant*flip;
      vec3 across=flip*spread*u-skew*v;
      vec2 du=vec2(dot(dpdx,across),dot(dpdx,v))*(.25*inv);
      vec2 dv=vec2(dot(dpdy,across),dot(dpdy,v))*(.25*inv);
      vec2 struck=uv-vec2(skew*uv.y,0.);
      vec4 cut=textureGrad(hideMap,vec3(tile*.5+.25+.25*clamp(struck,-.96,.96),3.),du,dv);
      float openScale=1.-step(2.5,id)*.84;
      float raw=clamp(cut.g*(1.46+.63*seam),0.,1.)*local*openScale;
      float bruise=cut.r*local;
      float film=0.;
      if(id<1.5){
        float width=.021+.015*state.y;
        float drift=.018*sin(19.*uv.y+seed*3.)+.026*(grain-.5);
        float start=mix(.237,.018,id);
        float x=uv.x+.037-start*skew+drift;
        float streak=band(x/width);
        float reach=start+state.y*.484;
        streak*=smoothstep(start-.079,start+.018,uv.y)*(1.-smoothstep(reach-.042,reach+.043,uv.y));
        if(id<.5){
          float tail=band((uv.x+.219+.6*drift-.041*skew)/(.68*width));
          streak+=tail*smoothstep(-.088,.04,uv.y)*(1.-smoothstep(.054+.24*state.y,.086+.24*state.y,uv.y));
        }
        film=clamp(streak,0.,1.)*local*smoothstep(.0,.21,state.y)*(.24+.67*fresh);
      }
      vec3 garnet=mix(vec3(.055,.016,.009),vec3(.149,.009,.005),fresh);
      natural=mix(natural,natural*vec3(.51,.21,.23)+.057*garnet,bruise);
      natural=mix(natural,garnet*(.72+.389*cow.g+.57*speck),max(raw,film));
      natural=mix(natural,vec3(.022,.002,.001),cut.b*local*openScale*.86);
      natural+=cut.a*local*vec3(.047,.021,.014)*(.55+.79*scute);
      height+=local*(cut.a*1.67-cut.b*3.93-cut.g*.898)+film*.31;
      friction+=bruise*.038-max(raw,film)*(.126+.23*fresh);
      reliefMix*=1.-.736*raw;
    }
  }
`
