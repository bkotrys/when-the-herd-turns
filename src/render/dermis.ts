/** Relief stays in the animal's rest coordinates, so it travels with the skin.
 * jointFrame = half-width, hind socket, shoulder socket, time. */
export const folds=`
  if(zone<.5&&kind!=2&&kind!=4){
    vec3 smoothColour=natural;
    float smoothHeight=height,smoothFriction=friction;
    vec3 local=vec3(abs(p.x),p.y-bodyY,p.z)/jointFrame.x;
    float hip=(p.z-jointFrame.y)/jointFrame.x;
    float front=(p.z-jointFrame.z)/jointFrame.x;
    float side=smoothstep(.22,.72,local.x)*(1.-smoothstep(.59,.972,abs(vAxis.y)));
    float lap=clamp(vFlex*14./jointFrame.x,-.42,1.);
    float t=.124*(broad.g-.47)+.061*(cow.g-.49)+.034*(grain-.54)*scute;
    float hollow=hip+.53*local.y-.594+.41*local.y*local.y+.58*t;
    float extensor=side*band((hip-.21)*1.23)*band((local.y+.49)*1.092);
    float axilla=side*band((front+.331)*1.57)*band((local.y+.33)*1.43);
    float contour=front-.367*local.y+.62-.39*local.y*local.y+1.191*t;
    float seamLine=band((contour+.046*lap)*13.4);
    float crease=band((hollow-.037*lap)*14.1)*extensor+seamLine*axilla;
    float crumple=(.51+.46*cos(51.*contour+4.*grain+.46*cos(17.*p.y*unit)));
    float lines=axilla*crumple*crumple*crumple;
    float roll=extensor*band((hollow-.133)*12.6)+axilla*band((contour+.114)*14.);
    float contraction=1.-.25*lap;
    natural*=1.-(.424*crease+.169*lines-.096*roll)*contraction;
    natural*=1.+.052*lap;
    height+=(-2.01*crease-.713*lines+.83*roll)*contraction;
    friction+=.063*crease-.047*lap;
    float mantle=smoothstep(.34,1.04,p.y/bodyY);
    float lichen=smoothstep(.426,.671,.327*cow.g+.511*broad.g+.16*broad.a);
    float saddle=band((p.y-bodyY-.119*p.z+(.5-grain)*1.42*jointFrame.x)/jointFrame.x);
    vec3 marl=mix(vec3(.084,.069,.049),vec3(.236,.164,.092),mark);
    float pigmentPatch=lichen*side*saddle*(.11+.082*mark);
    natural=mix(natural,marl,pigmentPatch);
    natural*=1.-mantle*.136*(1.-lichen);
    natural=mix(natural,smoothColour,collar);
    height=mix(height,smoothHeight,collar);
    friction=mix(friction,smoothFriction,collar);
  }
`

// A glint should not appear at all on a dry flank. Use a single rain mask
// with three projections near the lens, relaxing it into roughness further out.
export const film=`
  float beads=0.;
  vec2 beadFlow=vec2(.0);
  float onSkin=organic*step(zone,1.5);
  float exposed=smoothstep(-.44,.36,vAxis.y+.379*(.6-cow.g));
  float coating=max(skinTime.x*exposed,skinTime.z*.67);
  float sheen=onSkin*coating;
  float resolvable=1.-smoothstep(.0022,.0087,length(fwidth(p))*unit);
  vec3 waterTile=p*unit*3.48+mark*.521+vec3(.042*cow.g);
  vec3 dropletX=dFdx(waterTile),dropletY=dFdy(waterTile);
  if(resolvable>.004&&sheen>.12){
    vec3 axis=tri*tri;
    axis/=max(.001,dot(axis,vec3(1.)));
    vec4 micro=reliefAt(waterTile,dropletX,dropletY,axis,2.);
    float retained=resolvable*sheen*smoothstep(.28,.67,crest.r);
    beads=retained*micro.z;
    beadFlow=.476*retained*micro.xy;
    natural*=1.-.162*retained*micro.w;
  }
  friction-=.074*sheen*smoothstep(.317,.627,grain+crest.b*.16);
`

// A second order of relief survives a shoulder view. At a distance the
// slopes disappear into their mip variance before even that scale is lost.
export const shields=`
  vec3 coarse=vec3(.0);
  vec3 tile=(p*vec3(1.063,1.22,.873))*unit+vec3(mark*.52,.034*cow.g,mark*.67);
  tile+=vec3(.098*broad.g+.031*cow.g);
  vec3 dxTile=dFdx(tile),dyTile=dFdy(tile);
  float nearSkin=1.-smoothstep(.032,.103,max(length(dxTile),length(dyTile)));
  if(zone<1.5&&kind!=2&&kind!=4&&nearSkin>.002){
    vec4 plates=reliefAt(tile,dxTile,dyTile,tri,4.);
    float flexing=smoothstep(.22,.99,p.y/bodyY-.154*grain);
    float exposed=mix(.18,1.,smoothstep(-.45,.95,vAxis.y+.28*scute));
    float load=(.24+.52*flexing+.34*exposed)*organic*nearSkin;
    float relief=kind==0?.968:kind==1?.811:.556;
    float tender=(1.-neck)*smoothstep(.837,1.22,p.y/bodyY);
    if(kind==0)tender=max(tender,smoothstep(2.61,3.517,p.z)*.916);
    float hard=smoothstep(.34,.634,cow.g*.67+crest.a*.152+broad.a*.173);
    float scale=load*relief*mix(.593,1.08,hard)*(1.-.812*tender);
    float outer=clamp(plates.w-.692,-.461,.327);
    natural*=1.+1.21*scale*outer;
    friction-=scale*(.116+.244*outer);
    coarse.xy=plates.xy*scale*3.958;
    coarse.z=plates.z*scale*scale*5.44;
  }
`
