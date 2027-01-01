import * as T from 'three'
import { microstructure } from './microstructure.ts'
import { clamp, hash, mix, smooth } from '../math.ts'
import type { Animal } from '../sim/animal.ts'
import { species } from '../sim/species.ts'
import { film, folds } from './dermis.ts'
import { scaleRelief,skinTexels } from './grain.ts'
import { cavity, tissueVertex, transmitted } from './transmission.ts'
import {patagium} from './patagium.ts'
import {Impacts} from './impact.ts'

const space=`
varying vec3 vBind;
// Subpixel triangles at silhouettes need an interpolation point inside
// the triangle. An uncovered centre can extrapolate negative thickness.
centroid varying vec4 vPigment;
centroid varying vec2 vTissue;
varying vec2 vMembrane;
varying vec3 vAxis;
varying float vHeight;
varying float vFlex;
`

const prelude=space+`
uniform highp sampler2DArray hideMap;
uniform vec4 creature;
uniform vec4 jointFrame;
uniform vec4 skinTime;
uniform vec2 bankLight;
uniform vec4 wound[3];
uniform vec4 woundFacing[3];
uniform vec4 woundAxis[3];
uniform vec3 freshness;
uniform vec2 remains;
uniform float zone;
vec4 sampleHide(vec3 p,vec3 w){
  return texture(hideMap,vec3(p.yz,0.))*w.x+texture(hideMap,vec3(p.zx,0.))*w.y+texture(hideMap,vec3(p.xy,0.))*w.z;
}
// Convert three rest-space gradients into a height change across each
// screen axis. This Jacobian follows even non-rigid skin deformation.
vec4 reliefAt(vec3 p,vec3 dx,vec3 dy,vec3 w,float layer){
  vec4 a=textureGrad(hideMap,vec3(p.yz,layer),dx.yz,dy.yz);
  vec4 b=textureGrad(hideMap,vec3(p.zx,layer),dx.zx,dy.zx);
  vec4 c=textureGrad(hideMap,vec3(p.xy,layer),dx.xy,dy.xy);
  float offset=layer==1.?.5:128./255.;
  vec2 u=(a.xy-offset)*w.x,v=(b.xy-offset)*w.y,t=(c.xy-offset)*w.z;
  vec3 gradient=vec3(v.y+t.x,t.y+u.x,u.y+v.x);
  vec2 shape=a.ba*w.x+b.ba*w.y+c.ba*w.z;
  if(layer==1.){
    gradient*=1./1.69;
    shape.x=max(.0,shape.x/6.7-dot(gradient,gradient));
  }
  return vec4(vec2(dot(gradient,dx),dot(gradient,dy))*${skinTexels}.,shape);
}
float oval(vec3 v){return exp(-dot(v,v));}
float band(float v){return exp(-v*v);}
`

const colour=`
  vec3 p=vBind;
  float mark=creature.x;
  int kind=int(creature.y+.5);
  float unit=creature.z;
  float bodyY=creature.w;
  vec3 tri=abs(normalize(vAxis));
  tri*=tri;
  tri*=tri;
  tri/=max(.0001,dot(tri,vec3(1)));
  vec3 largePos=vec3(p.x,p.y*.82,p.z)*(.21*unit)+vec3(mark*.52,0.,mark);
  vec4 broad=sampleHide(largePos,tri);
  vec4 cow=sampleHide(p*(.88*unit)+.26*broad.g,tri);
  float grain=broad.g*.69+cow.g*.31;
  vec3 folio=p*(2.08*unit)*vec3(1.,1.24,.92);
  folio+=vec3(.136*cow.g+.133*broad.g);
  vec4 crest=sampleHide(folio,tri);
  vec4 scales=reliefAt(folio,dFdx(folio),dFdy(folio),tri,1.);
  float reliefMix=1.;
  float fill=clamp(broad.g*.76+.23*crest.g,0.,1.);
  float seam=crest.r-.68;
  float scute=crest.a-.5;
  float speck=crest.b-.5;
  float height=0.;
  float friction=0.;
  float densityFactor=1.;
  float organic=1.;
  float stripe=sin(5.*p.z*unit+1.62*p.y*unit+grain*5.7+mark*17.2+cow.g*2.7);
  float patchwork=smoothstep(.06,.97,stripe)*smoothstep(.2,.76,grain);
  float dorsal=smoothstep(.639,1.17,p.y/bodyY);
  float collar=1.-smoothstep(.0,.941,vPigment.w);
  vec3 pelt=vPigment.rgb*vPigment.rgb;
  vec3 pigment=mix(diffuseColor.rgb,pelt,collar);
  float pale=smoothstep(.19,.62,dot(pigment,vec3(.38,.47,.15)));
  float redMouth=(1.-smoothstep(.1,.18,pigment.g))*smoothstep(.042,.22,pigment.r-pigment.g*2.8);
  float neck=zone<.5?1.:collar;
  pale*=1.-neck*smoothstep(.11,.23,p.y/bodyY);
  redMouth*=1.-neck;
  if(zone<1.5){
    organic=1.-clamp(pale+redMouth*.95,0.,1.);
  }
  float luma=dot(pigment,vec3(.32,.54,.14));
  vec3 natural=mix(pigment,vec3(luma),.34);
  // Match large pigments on the actual surface. Large texture mip
  // levels would instead include padding or neighbouring UV islands.
  float printed=(zone<.5?.636:.271)*organic*(1.-collar);
  vec3 base=mix(pelt,vec3(dot(pelt,vec3(.32,.54,.14))),.34);
  natural=mix(natural,base,printed);
  // Break up the graphic contrast of the painted ridges at close range.
  natural=mix(natural,sqrt(natural)*vec3(.277,.263,.236),.474);
  if(kind==0){
    // Broken bars and pale flank spots belong to each individual.
    natural*=mix(vec3(.84,.9,.82),vec3(1.3,1.08,.82),mark);
    natural*=1.-dorsal*patchwork*.39;
    float saddle=band((p.z+.43+1.43*mark+.33*p.y+grain*.42)*2.1)*dorsal;
    natural*=1.-.39*saddle;
    float broken=.62*broad.a+.23*cow.g+.15*crest.g;
    natural*=1.+.43*band(8.7*(p.y/bodyY-.93)-1.44*cow.g)*smoothstep(.529,.751,broken);
    // Mottle the mantle behind the eye.
    float mask=oval((vec3(abs(p.x),p.y,p.z)-vec3(.367,5.25,3.713))/vec3(.34,.176,.51));
    natural*=1.-mask*.59;
    float lip=band(3.04*(p.y-4.56+(p.z-3.8)*.259))*smoothstep(2.991,3.35,p.z);
    natural=mix(natural,vec3(.092,.048,.025)*(.64+.62*cow.g+.21*broad.a),lip*.71);
    height+=lip*(cow.r-.64)*.57;
    float nose=oval((vec3(abs(p.x),p.y,p.z)-vec3(.216,4.963,4.68))/vec3(.16,.167,.158));
    friction-=.156*nose;
    natural*=1.-.38*nose;
    float neck=smoothstep(.4,2.,p.z)*(1.-smoothstep(2.4,3.41,p.z));
    float flex=sin((p.z-p.y*.42)*36.+grain*3.1+sin(p.y*8.)*.61);
    float wrinkle=neck*pow(smoothstep(-.25,1.,flex),3.);
    natural*=1.-wrinkle*.163;
    height-=wrinkle*.56;
    // Small healed scratch. Width rather than hue makes it read under backlight.
    float scar=band(87.*(p.y-3.74+.28*p.z-.13*cow.g-mark*.23))*band((p.z-1.11)*2.8);
    natural=mix(natural,vec3(.214,.142,.094),scar*.49);
    height-=scar*.49;
  }else if(kind==1){
    natural*=mix(vec3(.84,.83,.76),vec3(1.36,1.08,.92),mark);
    natural*=1.-.26*patchwork*dorsal;
    float headSide=abs(p.x);
    if(zone<1.5){
      float fan=smoothstep(2.513,2.931,p.y+.13*(cow.g-.5))*smoothstep(1.893,2.11,p.z+.64*(p.y-3.))*
        (1.-smoothstep(2.486,2.85,p.z));
      float dist=length(vec2(p.x*.9,p.y-2.85));
      float angle=atan(p.x,p.y-2.465);
      float vein=sin(angle*33.+1.8*cow.g+grain*1.72+p.z*2.7);
      float tip=band((dist-.832-.049*vein+grain*.14)*15.);
      vec3 rust=mix(vec3(.069,.037,.023),vec3(.319,.082,.029),clamp(grain*1.45-.17+vein*.133,0.,1.));
      rust*=mix(vec3(1.,.79,.65),vec3(.73,.97,.86),mark);
      float rim=smoothstep(.71,.96,dist+.056*vein-.051*cow.a);
      rust+=vec3(.089,.043,.022)*tip;
      rust=mix(rust,vec3(.051,.024,.016),.48*rim);
      rust*=.781+.34*grain+.21*broad.a;
      rust=mix(rust,vec3(.343,.194,.082),.39*rim*smoothstep(.56,.71,cow.g));
      rust*=1.-.35*smoothstep(.42,.91,cos(angle*13.+mark*22.+cow.g*2.))*smoothstep(.28,.85,dist);
      float bone=smoothstep(.49,.72,pigment.g)*smoothstep(.797,.931,dist);
      rust=mix(rust,vec3(.29,.198,.117)*(.85+grain*.66),bone);
      natural=mix(natural,rust,fan);
      organic=max(organic,fan);
      height+=fan*(.32*vein-.31*tip);
    }
    if(zone>.5&&zone<1.5){
      // Keratin with growth striations and lighter worn tips.
      float horn=smoothstep(.19,.49,pigment.g)*smoothstep(2.27,2.44,p.y);
      float age=sin(p.z*71.+4.8*grain+headSide*9.);
      vec3 bone=mix(vec3(.128,.085,.044),vec3(.493,.364,.194),smoothstep(2.72,4.,p.z));
      bone*=.93+age*.056+cow.g*.37;
      natural=mix(natural,bone,horn);
      organic=max(organic,horn);
      height+=horn*age*.19;
      friction-=horn*.079;
    }
  }else if(kind==2){
    vec3 belly=vec3(.47,.308,.162);
    natural=mix(vec3(.056,.035,.021),vec3(.208,.107,.041),clamp(luma*2.71+grain*.59,0.,1.));
    natural=mix(natural,belly,.68*smoothstep(.53,1.,-vAxis.y));
    natural*=1.-.51*patchwork;
    natural*=.71+.53*mark;
    if(zone>.5)natural=mix(natural,pigment*.74,.27*(1.-collar));
    float canthus=band((p.y-.948+.028*(p.z-.555)+.003*scute)*105.)*band((p.z-.527)*14.);
    float brow=band((p.y-.965+.046*(p.z-.555)+.002*scute)*168.)*band((p.z-.526)*15.);
    natural=mix(natural,vec3(.303,.18,.082),brow*.76);
    natural=mix(natural,vec3(.012,.009,.006),canthus*.872);
  }else if(kind==3){
    natural=mix(natural,vec3(luma*1.04,luma*.83,luma*.63),.36);
    natural*=mix(vec3(.781,.929,.96),vec3(1.19,1.02,.91),mark);
    natural*=1.-.43*smoothstep(.47,.69,broad.g)*smoothstep(.6,.81,cow.r);
    float cheek=smoothstep(5.506,5.958,p.z)*(1.-smoothstep(11.029,11.51,p.y));
    natural=mix(natural,vec3(.096,.071,.047)*(.61+grain),.396*cheek);
    float nare=oval((vec3(abs(p.x),p.y,p.z)-vec3(.205,11.193,6.746))/vec3(.065,.049,.092));
    natural*=1.-.862*nare;
    friction-=.223*nare;
    float neck=smoothstep(5.15,7.23,p.y)*(1.-smoothstep(10.24,11.31,p.y));
    float fold=band((sin(p.y*19.4+p.x*2.69-p.z*4.+grain*3.7)-.9)*4.)*neck;
    natural*=1.-.137*fold;
    height-=.51*fold;
  }else if(kind==4){
    natural*=vec3(.951,.813,.708)*(.81+.43*mark);
    float bill=smoothstep(.71,.93,p.z);
    natural=mix(natural,vec3(.087,.049,.025),bill*smoothstep(1.09,1.48,p.z)*.67);
    natural*=1.-.37*oval((p-vec3(0.,1.293,.623))/vec3(.21,.036,.113));
    float crestBase=smoothstep(1.337,1.421,p.y)*(1.-smoothstep(.41,.648,p.z));
    float streak=band(87.*(p.y+.19*p.z-1.534+.027*cow.g));
    vec3 cap=mix(vec3(.067,.029,.012),vec3(.263,.065,.016),.71*grain+.39*mark);
    cap=mix(cap,vec3(.453,.221,.067),streak*.67+smoothstep(.05,.219,-p.z)*.35);
    natural=mix(natural,cap,crestBase*.89);
    organic=max(organic,crestBase);
    #ifdef WING_LAYER
    {
      // Reinforced trailing border, radial fibres and branched blood vessels.
      float rear=1.-step(.5,vMembrane.x);
      float along=(vMembrane.y-.01)/.98;
      float chord=((rear>.5?vMembrane.x:1.-vMembrane.x)-.01)/.48;
      vec2 threads=texture2D(wingMap,vec2(mix(.36*along+.57,along,rear),chord)).rg;
      float fibre=threads.g-.103;
      float veins=threads.r;
      float rim=smoothstep(.83,.988,chord)+.34*smoothstep(.52,.96,chord);
      float bands=band((along-.367-mark*.11)*28.)+.61*band((along-.249-mark*.113)*39.);
      natural=mix(natural,vec3(.242,.114,.064)*(.76+.4*grain),.51);
      natural*=.93+fibre*.089+.12*grain-.313*rim-.33*veins-.34*bands*rear;
      natural*=.48+.55*smoothstep(.05,.31,along);
      height=fibre*.161+.206*height+.23*veins+.12*rim;
      reliefMix=.206;
      friction+=.067*fibre-.063;
      densityFactor=1.+1.14*veins+.24*fibre+.84*rim+.37*bands*rear+.31*(grain-.5);
    }
    #endif
  }else if(kind==5){
    float carapace=smoothstep(.991,1.32,p.y+.13*grain+.22*abs(p.x));
    float stone=smoothstep(.216,.527,pigment.r-.21*pigment.b);
    float club=1.-smoothstep(-3.84,-3.26,p.z);
    float weathered=max(max(stone,club),.52*carapace);
    natural=mix(natural,vec3(.111,.087,.059)*(.56+.87*grain),.29);
    natural*=mix(vec3(.71,.698,.661),vec3(1.193,1.174,.974),mark);
    float seamLine=sin(21.*p.z+1.793*p.x+4.3*grain)*sin(19.*p.x+2.8*cow.g);
    float seamBand=band((seamLine-.286)*9.);
    vec3 armor=mix(vec3(.046,.044,.032),vec3(.277,.218,.153),clamp(.24*grain+.38*stone+.214*broad.a+.281*mark,.0,1.));
    armor*=.86+.44*cow.r-.17*patchwork-.19*seamBand;
    natural=mix(natural,armor,.68*weathered);
    natural*=1.-carapace*.33*patchwork;
    natural*=1.-.382*oval((vec3(abs(p.x),p.y,p.z)-vec3(.292,1.047,2.446))/vec3(.21,.103,.25));
    natural=mix(natural,vec3(.081,.059,.034),smoothstep(2.65,2.85,p.z)*.74);
    friction-=.063*stone+.1*club;
    height+=weathered*(.28*speck-.41*seamBand);
    organic=max(organic,weathered*.74);
  }else if(kind==6){
    float cap=smoothstep(3.928,4.26,p.y)*(1.-smoothstep(3.12,3.52,p.z));
    float lip=smoothstep(3.712,3.993,p.z);
    float flax=band(4.7*(p.y-2.67-.136*p.z+.461*grain));
    float wave=.53+.47*sin(4.121*p.z-3.163*p.y+5.*grain+mark*8.);
    natural*=mix(vec3(.65,.787,.718),vec3(1.279,1.104,.783),mark);
    natural*=1.-.342*patchwork-.216*dorsal*wave;
    natural+=vec3(.106,.091,.065)*flax*(.41+grain);
    float mask=band(16.1*(p.y-3.787+.067*(p.z-3.372)+.114*(grain-.5)))*smoothstep(2.63,3.117,p.z);
    natural*=1.-.679*mask;
    float bars=.46+.47*sin(12.37*p.z-14.86*p.y+.91*grain+mark*7.7);
    vec3 pigmentCrest=mix(vec3(.101,.032,.019),vec3(.419,.153,.037),.316*bars+.401*mark+.33*grain);
    pigmentCrest*=.561+.517*smoothstep(4.074,4.448,p.y)+.17*speck;
    natural=mix(natural,pigmentCrest,cap*.836);
    natural=mix(natural,vec3(.092,.065,.041),lip*.91);
    organic=max(organic,cap);
    height+=cap*(.34*seam+.31*sin(46.*p.z+52.*p.y+2.4*grain));
    friction-=.109*lip;
  }else if(kind==7){
    float blade=smoothstep(3.21,3.632,p.y+.119*p.z*p.z-.17*abs(p.x))*
      (1.-smoothstep(2.82,3.22,p.z))*smoothstep(-4.02,-3.65,p.z);
    float tip=1.-smoothstep(-4.629,-4.183,p.z);
    natural*=mix(vec3(.61,.79,.777),vec3(1.19,1.016,.724),mark);
    natural*=1.-.267*patchwork-.181*band((grain-.211)*4.);
    float groove=band((sin(64.*p.z+8.*p.y+2.618*grain+17.1*cow.g)-.58)*5.);
    float edge=smoothstep(3.669,4.076,p.y+.146*p.z*p.z+.127*grain);
    vec3 plate=mix(vec3(.096,.038,.019),vec3(.341,.084,.026),grain*.52+mark*.44);
    plate=mix(plate,vec3(.431,.281,.146),edge*.41);
    natural=mix(natural,plate*(.616+.682*cow.g+.36*scute-.243*groove),.864*blade);
    height+=blade*(.27*speck-.81*groove);
    float keratin=tip*smoothstep(.161,.89,abs(p.x));
    natural=mix(natural,vec3(.392,.346,.261)*(.6+.65*grain),keratin);
    natural*=1.-.313*smoothstep(3.561,3.913,p.z);
    organic=max(organic,blade);
    friction-=.06*keratin;
  }else{
    float sail=smoothstep(4.184,4.864,p.y)*(1.-smoothstep(2.38,3.029,p.z));
    float ray=sin(p.z*13.4-.23*p.y+.86*grain);
    float edge=smoothstep(5.6,6.46,p.y+.14*p.z*p.z+.363*grain);
    float spots=.47+.51*sin(4.76*p.z+8.8*grain+mark*14.);
    float belly=smoothstep(.05,.926,-vAxis.y);
    natural*=mix(vec3(.732,.879,.897),vec3(1.115,1.048,.82),mark);
    natural*=1.-.33*patchwork-.31*spots*dorsal;
    natural+=vec3(.116,.097,.066)*belly;
    vec3 membrane=mix(vec3(.056,.067,.053),vec3(.273,.072,.036),grain*.62+.361*mark);
    membrane*=.747+.483*grain+.236*ray+.442*edge-.376*spots;
    natural=mix(natural,membrane,.813*sail);
    natural*=1.-.368*oval((vec3(abs(p.x),p.y,p.z)-vec3(.244,5.214,4.793))/vec3(.32,.204,.509));
    height+=sail*(.12*speck+.51*ray);
    organic=max(organic,sail);
    friction-=.096*smoothstep(5.08,5.764,p.z);
  }
  if(zone>1.5&&zone<2.5){
    natural=pigment*(.516+grain*.77);
    natural*=1.+(cow.r-.64)*1.32;
    height+=.54*(cow.r-.68);
    friction-=.088;
  }
  ${folds}
  ${film}
  // Soften the repeating source grain, retain fine directional detail.
  natural=mix(natural,vec3(dot(natural,vec3(.32,.54,.14))),.056);
  natural*=clamp(.82+.386*fill+.562*seam+.242*scute+.178*speck,.43,1.51);
  float wetLine=1.-smoothstep(-.08,.38,vHeight-skinTime.y+grain*.18);
  float stain=1.-smoothstep(.12,.49,(p.y/bodyY)+.18*(grain-.49));
  float wet=max(wetLine,skinTime.z*(stain+.16)+skinTime.x*.51);
  float dirt=stain*smoothstep(.02,.53,broad.g+.37*scute);
  natural=mix(natural,vec3(.112,.075,.045)*(.4+cow.g),.61*dirt);
  natural*=1.-.23*clamp(wet,0.,1.);
  natural*=.713+.287*smoothstep(.045,.65,p.y/bodyY);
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
      vec2 uv=vec2(dot(delta,u),dot(delta,v));
      uv+=vec2(cow.g-.5,crest.g-.5)*.064;
      float id=woundFacing[i].w;
      vec2 tile=vec2(mod(id,2.),floor(id*.5));
      vec2 du=vec2(dot(dpdx,u),dot(dpdx,v))*(.25*inv);
      vec2 dv=vec2(dot(dpdy,u),dot(dpdy,v))*(.25*inv);
      vec4 cut=textureGrad(hideMap,vec3(tile*.5+.25+.25*clamp(uv,-.96,.96),3.),du,dv);
      float fresh=freshness[i];
      float openScale=1.-step(2.5,id)*.84;
      float raw=clamp(cut.g*(1.71+.37*seam),0.,1.)*local*openScale;
      float bruise=cut.r*local;
      vec3 garnet=mix(vec3(.092,.029,.016),vec3(.397,.022,.009),fresh);
      natural=mix(natural,natural*vec3(.53,.19,.23)+.143*garnet,bruise);
      natural=mix(natural,garnet*(.8+.28*cow.g+.36*speck),raw);
      natural=mix(natural,vec3(.051,.004,.002),cut.b*local*openScale*.93);
      natural+=cut.a*local*vec3(.099,.034,.018);
      height+=local*(cut.a*1.78-cut.b*3.93-cut.g*.946);
      friction+=bruise*.055-raw*(.179+.239*fresh);
      reliefMix*=1.-.81*raw;
    }
  }
  if(remains.x>0.){
    float ribs=oval((p-vec3(.16,bodyY,.31))*unit*vec3(.45,1.08,.61));
    float exposure=smoothstep(.467,.82,ribs+grain*.23+remains.y*.36);
    float dry=clamp(remains.x*.67+remains.y*.26,0.,1.);
    natural=mix(natural,vec3(.253,.212,.161)*dot(natural,vec3(.93,1.35,.72)),dry);
    natural=mix(natural,vec3(.079,.029,.016)*(.38+cow.g),exposure*remains.y*.93);
    friction+=dry*.13;
  }
  diffuseColor.rgb=mix(pigment*vec3(.726,.627,.52),natural,organic);
  diffuseColor.rgb=mix(diffuseColor.rgb,pigment*vec3(.42,.65,.49),redMouth*.69);

  // The head atlas contains dark skin, a pale throat and the teeth.
  // Restrict ivory to the neutral enamel around the actual dental arc.
  if(kind==0&&zone>.5&&zone<2.5&&p.z>3.317&&p.y<5.04){
    float added=step(1.5,zone)*step(1.5,vMembrane.x);
    float calcium=smoothstep(.244,.43,pigment.g)*smoothstep(.162,.239,pigment.b);
    calcium*=smoothstep(.671,.777,pigment.g/max(.0001,pigment.r));
    float tooth=max(added,calcium*smoothstep(3.43,3.564,p.z)*(1.-smoothstep(1.1,1.9,zone)));
    float upper=step(4.47+max(0.,4.18-p.z)*.458,p.y);
    float socket=mix(4.596-.536*(p.z-3.59),4.772-.231*(p.z-4.04),upper);
    float depth=mix(smoothstep(-.018,.107+.064*upper,abs(p.y-socket)),vMembrane.y,added);
    // Fine fluting follows the curve of each crown. The sheltered neck
    // stays darker and rougher than the exposed, polished end.
    float flute=571.*(p.z+.029*depth*depth)+471.*abs(p.x)+5.17*crest.g;
    float sharp=1.-smoothstep(.72,3.14,fwidth(flute));
    float stria=sin(flute)*sharp;
    float edge=pow(.5+.5*stria,3.);
    float root=(1.-smoothstep(.04,.77,depth+.19*(grain-.5)))*(.61+.39*cow.a);
    float wear=smoothstep(.72,.99,depth)*(.76+.24*crest.a);
    vec3 ivory=mix(vec3(.188,.093,.039),vec3(.542,.474,.354),.127+.873*sqrt(depth));
    ivory*=(.734+.181*cow.g+.202*crest.g+.086*edge)*(1.-.26*root);
    ivory+=vec3(.042,.047,.051)*wear;
    float rear=1.-smoothstep(3.42,4.104,p.z);
    diffuseColor.rgb=mix(diffuseColor.rgb,ivory*(1.-.41*rear),tooth);
    float soft=redMouth*(1.-tooth);
    vec3 tongue=vec3(.184,.038,.037)*(.48+.48*grain+.169*crest.r+.14*speck);
    tongue*=1.-.6*rear;
    diffuseColor.rgb=mix(diffuseColor.rgb,tongue,.74*soft);
    organic=mix(organic,.28,tooth);
    height=mix(height,.121*edge+.059*speck,tooth);
    reliefMix*=1.-tooth;
    friction-=(.182+.062*wear-.085*root)*tooth+.266*soft;
  }
`
const tooth=`
  // The glTF green channel encodes perceptual roughness. Centre the
  // scanned values on dry skin and preserve the sign of their relief.
  float pores=.47-crest.g;
  float skinMap=(roughnessFactor-.67)*mix(.247,.624,organic)*(1.-collar);
  roughnessFactor=clamp(mix(.497,.706,organic)+skinMap+pores*.184+friction-
    .24*clamp(wet,0.,1.)-.242*beads,.166,.874);
`
const detail=`
  vec3 sx=dFdx(-vViewPosition);
  vec3 sy=dFdy(-vViewPosition);
  normal=normalize(mix(normal,nonPerturbedNormal,collar));
  vec3 bx=cross(sy,nonPerturbedNormal);
  vec3 by=cross(nonPerturbedNormal,sx);
  float det=dot(sx,bx);
  float definition=1.-smoothstep(.0037,.014,length(fwidth(p))*unit);
  float amplitude=mix(.00146,.00259,definition)*organic/max(unit,.3);
  vec2 flow=vec2(dFdx(height),dFdy(height))+scales.xy*reliefMix+beadFlow;
  vec3 gradient=sign(det)*(flow.x*bx+flow.y*by)*(amplitude/max(abs(det),.00000008));
  gradient*=inversesqrt(1.+1.13*dot(gradient,gradient));
  normal=normalize(normal-gradient);
  float detail=organic*reliefMix;
  float variance=detail*detail*scales.z*2.85;
  vec3 changeX=dFdx(normal),changeY=dFdy(normal);
  variance+=.084*(dot(changeX,changeX)+dot(changeY,changeY));
  float alpha=roughnessFactor*roughnessFactor;
  roughnessFactor=sqrt(sqrt(alpha*alpha+min(.081,variance)));
`

const scatter=`
  #if NUM_DIR_LIGHTS > 0
    vec3 toward=directionalLights[0].direction;
    vec3 keyColour=directionalLights[0].color*sunTransmittance;
    vec3 toEye=normalize(vViewPosition);
    // Both sides of a skin fold can be visible when the jaw opens.
    // Use the same oriented normal as the rest of the lighting path.
    vec3 bulk=nonPerturbedNormal;
    float rim=pow(max(0.,dot(-toEye,toward)),4.);
    float upSkin=dot(bulk,viewMatrix[1].xyz);
    float facing=clamp(dot(bulk,toEye),0.,1.);
    // Wet skin receives a broad sky reflection, with a tighter band where
    // the solar disc grazes the silhouette. Use the actual canopy shadow.
    float grazes=pow(1.-facing,3.8)*organic;
    float openSun=1.;
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0 && defined(SHADOWMAP_TYPE_PCF)
      vec3 q=vDirectionalShadowCoord[0].xyz/vDirectionalShadowCoord[0].w;
      if(all(greaterThan(q,vec3(.0)))&&all(lessThan(q,vec3(1.)))){
        openSun=texture(directionalShadowMap[0],q-vec3(0.,0.,.00058));
      }
    #endif
    float wrap=smoothstep(-.4,.15,dot(bulk,toward));
    outgoingLight+=grazes*(.33+.36*wet)*(
      keyColour*openSun*wrap*(.014+.103*rim)+
      vec3(.041,.065,.092)*bankLight.x*smoothstep(-.61,.71,upSkin));
    // A band of moving light reflected from the water onto the belly.
    // Sample the surface at the animal's world position, never screen UV.
    if(bankLight.y>.001){
      vec3 pos=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
      float above=pos.y-skinTime.y;
      float skyWindow=(1.-smoothstep(-.74,.61,upSkin))*bankLight.y*
        (1.-smoothstep(.0,4.35,above))*smoothstep(-.31,.074,above);
      vec2 uv=pos.xz+pos.y*vec2(.673,-.49);
      vec3 pulse=vec3(dot(uv,vec2(.88,.51)),dot(uv,vec2(.34,-.77)),dot(uv,vec2(2.07,-.12)))-
        jointFrame.w*vec3(1.9,1.44,3.1);
      float sheen=abs(dot(sin(pulse),vec3(.55,.36,.25)));
      float net=exp(-6.3*sheen);
      float banding=(.57+.43*grain)*(.41+.59*net);
      vec3 reflected=vec3(.066,.099,.168)*bankLight.x+keyColour*vec3(.017,.039,.096)*banding;
      outgoingLight+=skyWindow*reflected*(.011+diffuseColor.rgb*.87);
    }
    ${transmitted}
  #endif
`

export class Skin {
  info:T.Vector4
  gaze=new T.Vector4()
  profile=new T.Vector4()
  surface=new T.Vector4()
  bankLight=new T.Vector2()
  remains=new T.Vector2()
  readonly impacts=new Impacts()
  constructor(a:Animal,meshes:Map<string,T.SkinnedMesh>){
    const scale=({rex:1.04,trike:.81,raptor:4.7,brachio:.618,ptera:2.41,anky:.99,para:1.16,stego:.969,spino:.87})[a.kind]
    const s=meshes.get('Body')!.skeleton
    const z=(key:string)=>s.boneInverses[s.bones.findIndex(b=>b.name===key)].clone().invert().elements[14]
    this.profile.set(a.species.radius,z('Hips'),z('Chest'),0)
    this.info=new T.Vector4(a.hue,species.indexOf(a.kind),scale,a.species.chest)
    for(const [name,mesh] of meshes) {
      if(!(mesh.material instanceof T.MeshStandardMaterial))continue
      const m=mesh.material=mesh.material.clone()
      if(name.startsWith('Eye')){
        this.eye(a,m,mesh)
        continue
      }
      const zone=name==='Body'?0:name==='Head_1'?1:name==='Face tissue'?2:3
      // Cast from the sun-facing surface of the enclosing body. An
      // exit-depth shadow would let the far side of the skull light a lid.
      if(zone<2)m.shadowSide=T.FrontSide
      m.normalScale.multiplyScalar(zone===1?.325:.41)
      m.aoMapIntensity=.86
      m.customProgramCacheKey=()=>zone===2?'soft tissue':zone===3?'wing relief':'skin relief'
      m.onBeforeCompile=shader=>{
        shader.uniforms.hideMap={value:scaleRelief()}
        shader.uniforms.creature={value:this.info}
        shader.uniforms.jointFrame={value:this.profile}
        shader.uniforms.skinTime={value:this.surface}
        shader.uniforms.bankLight={value:this.bankLight}
        shader.uniforms.remains={value:this.remains}
        shader.uniforms.wound={value:this.impacts.center}
        shader.uniforms.woundFacing={value:this.impacts.normal}
        shader.uniforms.woundAxis={value:this.impacts.tangent}
        shader.uniforms.freshness={value:this.impacts.fresh}
        shader.uniforms.zone={value:zone}
        if(zone===3)shader.uniforms.wingMap={value:patagium()}
        const attribute=(zone===2?'':'attribute vec2 tissue;\n')+(zone<2?'attribute vec4 skinBase;\n':'')
        shader.vertexShader=attribute+space+shader.vertexShader.replace('#include <morphtarget_vertex>',`
          #include <morphtarget_vertex>
          vFlex=dot(transformed-position,normal);
        `).replace('#include <project_vertex>',`
          #include <project_vertex>
          vBind=position;
          vPigment=${zone<2?'skinBase':'vec4(0.,0.,0.,1.)'};
          vMembrane=uv;
          ${tissueVertex(zone===2)}
          vAxis=normal;
          vHeight=(modelMatrix*vec4(transformed,1.)).y;
        `)
        const layer=zone===3?'#define WING_LAYER\nuniform sampler2D wingMap;\n':''
        shader.fragmentShader=layer+prelude+shader.fragmentShader
          .replace('#include <metalnessmap_fragment>','float metalnessFactor=0.;')
          .replace('#include <color_fragment>','#include <color_fragment>\n'+colour)
          .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+tooth)
          .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+detail)
          .replace('#include <aomap_fragment>','#include <aomap_fragment>\n'+cavity)
          .replace('#include <opaque_fragment>',scatter+'\n#include <opaque_fragment>')
        if(zone===2)microstructure(shader,'shell','(vBind.zy+.53*vBind.x)*8.79','1.',.251,.226)
      }
    }
  }

  private eye(a:Animal,m:T.MeshStandardMaterial,mesh:T.SkinnedMesh){
    const g=mesh.geometry
    if(!g.boundingBox)g.computeBoundingBox()
    const mid=g.boundingBox!.getCenter(new T.Vector3())
    const radii=g.boundingBox!.getSize(new T.Vector3()).multiplyScalar(.5)
    const tone=new T.Color(({rex:'#a0662b',trike:'#716632',brachio:'#76402b',raptor:'#d5a656',ptera:'#897430',anky:'#a57a29',para:'#955333',stego:'#7c6134',spino:'#bc8437'})[a.kind])
      .lerp(new T.Color('#63432d'),hash(a.id,986))
    m.map=null
    m.roughness=.129
    m.customProgramCacheKey=()=> 'iris'
    m.onBeforeCompile=shader=>{
      shader.uniforms.eyeCenter={value:mid}
      shader.uniforms.eyeRadii={value:radii}
      shader.uniforms.eyeColour={value:tone}
      shader.uniforms.gaze={value:this.gaze}
      shader.vertexShader='uniform vec3 eyeCenter,eyeRadii; varying vec3 orbital;\n'+shader.vertexShader
        .replace('#include <project_vertex>',`#include <project_vertex>
          orbital=(position-eyeCenter)/eyeRadii;
          orbital.x*=sign(eyeCenter.x);
        `)
      shader.fragmentShader='uniform vec3 eyeColour,eyeCenter,eyeRadii; uniform vec4 gaze; varying vec3 orbital;\n'+shader.fragmentShader
        .replace('#include <map_fragment>',`
          vec3 coord=normalize(orbital);
          float yaw=gaze.x*sign(eyeCenter.x)+.31;
          float ratio=clamp(eyeRadii.y/eyeRadii.z,1.,1.93);
          vec2 uvEye=vec2(coord.z*cos(yaw)-coord.x*sin(yaw),coord.y*ratio-gaze.y);
          // A slight rotation of the slit follows the long axis of the rim.
          uvEye.y+=.083*uvEye.x;
          float angle=atan(uvEye.y,uvEye.x);
          float rad=length(uvEye);
          float grain=.14*sin(angle*63.+.5*sin(rad*45.))+.131*sin(angle*103.+rad*19.);
          float fibril=sin(angle*97.+.71*sin(rad*19.)+.827*sin(31.*angle));
          float fleck=.81+grain+.116*fibril+.14*sin(23.*angle+2.67*rad);
          float inner=.278+gaze.z;
          float margin=inner+.009*(grain+fibril);
          float rim=exp(-92.*abs(rad-margin-.037));
          float arch=1.-smoothstep(.0,.54,coord.y-.06*coord.z);
          vec3 iris=eyeColour*(fleck+.23*rim)*(.26+.78*arch);
          iris*=.74+.35*smoothstep(.12,.42,rad);
          vec3 edge=mix(vec3(.007,.005,.004),vec3(.098,.047,.021),smoothstep(.759,1.,rad));
          vec3 lens=mix(iris,edge,smoothstep(.48,.69,rad-grain*.056));
          lens=mix(vec3(.002,.0014,.001),lens,smoothstep(margin-.012,margin+.014,rad));
          diffuseColor.rgb=lens;
        `)
        .replace('#include <opaque_fragment>',`
          // Leave the reflection on the curved, wet cornea. Only the
          // underlying aperture and iris move as the animal changes gaze.
          float lid=.392*sqrt(max(.0,1.-orbital.z*orbital.z))-.037*orbital.z;
          float moisture=exp(-78.*abs(orbital.y+lid))*(1.-smoothstep(.0,.617,abs(orbital.z+.146)));
          outgoingLight=(.71+.28*arch)*outgoingLight+(.267+.655*moisture)*reflectedLight.indirectSpecular;
          #include <opaque_fragment>
        `)
      microstructure(shader,'tear','orbital.zy*.52','1.',.131,.166)
    }
  }
  update(a:Animal,time:number,daylight:number){
    // Eyes lead a turn and pause on a scent. Blink and gaze have different
    // clocks, and an individual keeps both on a change of player.
    const index=time/(1.717+1.251*a.hue)+a.hue*31
    const n=Math.floor(index),t=smooth(0,.067,index-n)
    const lateral=mix(hash(n-1,a.id,652),hash(n,a.id,652),t)-.5
    const tilt=mix(hash(n-1,a.id,47),hash(n,a.id,47),t)-.5
    const restless=(1-.93*Math.max(a.focus,a.alert,a.eating||a.fighting?1:0))*(a.alive?1:0)
    const yaw=clamp(.19*a.look+.071*a.yawRate+.282*restless*lateral,-.28,.28)
    const down=a.action==='fish'||a.eating?smooth(0,.23,a.progress)*(1-smooth(.64,.93,a.progress)):0
    const pitch=.115*tilt*restless-.146*down-.076*a.headDown-(a.kind==='spino'?.119:0)
    this.gaze.set(yaw,pitch,.136*(1-daylight)+.024*a.alert,daylight)
    this.profile.w=time
    this.surface.set(a.rain,a.waterLine,a.wet,a.wound)
    this.bankLight.set(daylight,1-smooth(-.32,.68,a.y-a.waterLine))
    if(!a.alive)this.remains.set(Math.min(1,a.elapsed/102),a.scavenged)
  }
}
