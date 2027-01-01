// Rest coordinates in metres. The mantle follows the curved vertebral line
// through the haunches to the nape, wrapping continuously over both flanks.
export const mantle=`
  {
    float x=abs(p.x),z=p.z;
    float tail=smoothstep(1.,6.9,-z);
    float back=4.344-.787*smoothstep(.09,6.51,-z)+
      1.18*smoothstep(-.19,3.376,z)-.128*band((z-1.6)*1.76);
    float drop=(back-p.y)/(1.-.827*tail);
    float side=1.-smoothstep(.97,1.43,drop);
    float high=1.-smoothstep(.012,.491,drop);
    float collarbone=1.-smoothstep(2.46,3.33,z);
    float grains=.51*(crest.g-.48)+.32*(cow.a-.48)+.17*speck;
    float mottling=(.7*cow.g+.3*broad.a-.5)+.57*grains;
    float grit=.38+1.23*grain+.39*grains+.24*seam;
    float pattern=z*5.68+mark*9.41+1.41*sin(z*1.486+.78*mark)+.397*sin(z*3.74-.48);
    pattern+=x*(1.3+1.123*cos(3.21*z))-.636*drop+3.33*(cow.g-.5);
    float run=sin(pattern)+.36*sin(1.84*pattern+drop*2.7+1.51)+2.58*mottling;
    float stripe=smoothstep(.061,.78,run)*(1.-smoothstep(.53,1.49,drop-1.31*mottling));
    float lichen=smoothstep(.203,.469,.824*broad.a+.654*cow.g+.132*scute-.412);
    float belly=smoothstep(.44,1.47,drop-.619*mottling)*smoothstep(-.71,.63,-vAxis.y);
    float shoulder=smoothstep(.172,.57,side)-.68*high;
    vec3 coal=mix(vec3(.051,.043,.039),vec3(.023,.026,.027),mark);
    vec3 clay=mix(vec3(.121,.108,.069),vec3(.192,.091,.042),mark);
    vec3 ochre=mix(vec3(.264,.21,.115),vec3(.334,.179,.077),mark);
    vec3 coat=mix(1.14*coal,clay,clamp(.24+.54*lichen+.19*shoulder,.0,1.));
    coat=mix(coat,ochre,smoothstep(.39,1.06,side)*smoothstep(.52,.96,lichen)*.282);
    coat=mix(coat,coal,min(.947,.14*high+.912*stripe));
    coat=mix(coat,vec3(.267,.193,.124),belly*.88);
    // Small pale scales punctuate the broken border of each saddle.
    float rim=band((run-.264)*3.1)*side;
    float flecks=smoothstep(.583,.872,.714*cow.a+.46*crest.g+.22*scute+.117*seam);
    coat=mix(coat,ochre,(.113*side+.68*rim)*flecks);
    float bound=smoothstep(.035,.49,p.y/bodyY);
    float preserve=clamp(.61+2.42*dot(natural,vec3(.32,.54,.14)),.61,1.42);
    natural=mix(natural,coat*grit*preserve,collarbone*bound*.78);
    friction+=.084*bound*(.56+.44*high);
    float pad=band((drop-.119-.118*(cow.g-.51))*6.13)*side;
    float hide=pad*(.73+.3*grains);
    height+=collarbone*((.36+.817*high)*(cow.r-.629)+.71*hide*scute);
    if(zone<.5&&vMembrane.x< -1.5){
      float individual=-vMembrane.x-2.;
      float edge=vMembrane.y;
      float rub=smoothstep(.24,.993,edge+.077*speck+.066*seam);
      vec3 shield=natural*(.897+.293*edge);
      vec3 oxide=mix(vec3(.054,.046,.039),vec3(.201,.142,.089),individual*individual);
      natural=mix(shield,oxide*(.586+.713*grain+.51*seam),.061+.589*rub);
      height+=1.373*seam+.248*speck;
      friction-=.042+.106*rub;
    }
    // Folds widen and fade into tendons along the throat. Keep the
    // midline clean instead of corrugating the silhouette of the neck.
    float nape=smoothstep(.39,1.9,z)*(1.-smoothstep(2.41,3.32,z))*(1.-high*.91);
    float flex=sin((z-p.y*.414)*31.5+grain*3.71+sin(p.y*8.)*.68);
    float wrinkle=nape*pow(smoothstep(-.19,1.,flex),3.);
    natural*=1.-wrinkle*.192;
    height-=wrinkle*.83;
    float scar=band(87.*(p.y-3.74+.28*z-.13*cow.g-mark*.23))*band((z-1.11)*2.8);
    natural=mix(natural,vec3(.261,.177,.104),scar*.49);
    height-=scar*.49;
    if(z>2.47&&zone<1.5){
      vec3 skull=vec3(x,p.y,z);
      float y=p.y;
      float slip=.127*mottling+.017*seam;
      float bandY=y-5.241+.139*(z-3.647)+slip;
      float temple=band(bandY*6.92)*smoothstep(.31,.398,x+.03*grain);
      float mask=oval((skull-vec3(.36,5.251,3.674))/vec3(.29,.169,.473));
      float brow=band((bandY-.162)*12.4)*band((z-3.648)*2.96);
      float eye=(1.-smoothstep(.052,.15,abs(bandY+.025)))*band((z-3.66)*2.79);
      float bone=oval((skull-vec3(.36,5.433,3.646))/vec3(.319,.144,.423));
      float cheek=band((y-5.007+.143*(z-3.48)+slip)*14.)*band((z-3.48)*2.97);
      float hollow=oval((skull-vec3(.299,5.125,4.041))/vec3(.194,.135,.221));
      float muzzle=band((z-4.462)*2.56);
      float nose=oval((skull-vec3(.191,4.946,4.684))/vec3(.139,.134,.139));
      float snout=band((y-5.396+.503*(z-4.1))*7.39)*smoothstep(3.81,4.06,z);
      float lip=band(4.35*(y-4.61+(z-3.8)*.271))*smoothstep(3.07,3.4,z);
      float stain=smoothstep(.26,.64,cow.g+.36*grains);
      vec3 scale=mix(coal,clay,.21+.73*stain);
      scale=mix(scale,ochre,(.123+.457*flecks)*clamp(brow+cheek+.31*snout,.0,1.));
      scale=mix(scale,coal,clamp(.72*mask+.58*eye+.24*temple+.543*hollow,.0,1.));
      scale=mix(scale,vec3(.088,.047,.03)*(.55+.61*grain),.82*lip);
      scale=mix(scale,vec3(.244,.182,.123),smoothstep(.24,.96,-vAxis.y)*.86);
      natural=mix(natural,scale*grit*preserve,(1.-collarbone)*.743);
      natural*=1.-.491*eye-.197*temple;
      natural*=1.-.586*nose-.225*hollow;
      natural*=1.+bone*(.034+.179*flecks);
      float bosses=clamp(brow+bone+.57*snout+.33*cheek,0.,1.);
      height+=(bosses*1.193+.365*lip)*(cow.r-.668)+.617*bosses*seam;
      friction-=.184*nose+.049*muzzle+.034*mask;
    }
  }
`

// The folded margin has its own continuous coordinate across the corner
// of the mouth. The inner edge stays wet while the outer shields catch light.
export const lips=`
  if(kind==0&&zone>1.5&&zone<2.5&&vMembrane.x<-.5&&vMembrane.x> -4.5){
    float lower=step(2.5,-vMembrane.x);
    float s=-vMembrane.x-1.-2.*lower;
    float t=vMembrane.y;
    float roll=t+.039*(grain-.5)+.011*seam;
    float segment=s*(22.-4.*lower)+.314*sin(s*19.)+.21*t+sign(p.x)*.08;
    segment+=.102*(scute+seam)+.173*(cow.g-.5);
    float edge=abs(fract(segment)-.5);
    float groove=1.-smoothstep(.011,.084,edge);
    float inner=smoothstep(.57,.86,t);
    float skirt=smoothstep(.381,.556,roll)*(1.-smoothstep(.527,.72,roll));
    float whorl=.5+.5*sin(floor(segment+.5)*7.156+mark*13.4);
    vec3 plate=mix(vec3(.054,.028,.017),vec3(.124,.077,.037),.31+.47*whorl);
    vec3 rim=mix(vec3(.093,.049,.026),plate,skirt);
    rim=mix(rim,vec3(.151,.092,.057),.28*lower);
    rim*=.677+.62*cow.g+.57*seam+.114*scute;
    groove*=skirt*(.21+.53*whorl+.23*seam);
    rim*=1.-groove*.46;
    float pin=band((roll-.465-.073*whorl)*53.)*band((fract(segment)-.233-.114*whorl)*16.);
    pin*=smoothstep(.312,.882,whorl)*(1.-lower);
    rim*=1.-.73*pin;
    rim=mix(rim,vec3(.056,.013,.011)*(.397+.938*grain),inner);
    natural=mix(natural,rim,smoothstep(.119,.263,s)*smoothstep(.269,.547,t)*.78);
    height+=skirt*(.64*seam-.946*groove)-1.713*pin+.361*band((roll-.31)*19.);
    friction+=.093-.242*inner-.115*pin;
  }
`
