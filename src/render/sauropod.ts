// Broken saddle markings turn up the nape, wrapping onto the broad side
// of the neck. Distances are measured from the unposed skeleton in metres.
export const sauropod=`
  if(zone<1.5){
    float x=abs(p.x),y=p.y,z=p.z;
    float grit=.36*(cow.g-.49)+.26*(broad.g-.52)+.21*scute+.114*seam;
    float field=smoothstep(.15,.83,grain+grit+.18*speck);
    float bridge=smoothstep(5.516,7.357,y);
    float tail=1.-smoothstep(-6.43,-2.62,z);
    float vertebra=5.153+.252*z-.041*tail;
    float drop=(y-vertebra)/(1.616-1.026*tail);
    // Negative under the throat, positive across the raised nuchal ridge.
    float apex=(4.021+.508*(y-8.61)-z)/(.623-.313*smoothstep(8.13,11.02,y));
    float high=mix(drop,apex,bridge);
    float along=mix(z,y-4.248,bridge);
    float lobe=high+.814*grit+.32*(field-.5);
    float dorsalBand=smoothstep(.06,.918,lobe);
    float neckBand=bridge*(1.-smoothstep(10.03,11.21,y));
    float under=1.-smoothstep(-.907,-.201,lobe);
    under*=mix(smoothstep(-.48,.47,-vAxis.y),1.,bridge);
    float side=smoothstep(-.918,.619,lobe);
    float row=4.048*along+.81*sin(1.812*along+mark*5.82)+
      1.24*sin(high*3.74+.473*along)+5.16*grit+mark*21.73;
    float slash=cos(row)+.336*cos(1.94*row+1.24*lobe)+3.71*grit;
    float tongue=side*smoothstep(.13,.74,slash);
    float collarSpots=smoothstep(.616,.84,cow.g*.67+crest.g*.434+.19*scute);
    vec3 graphite=mix(vec3(.032,.042,.049),vec3(.068,.056,.049),mark);
    vec3 stone=mix(vec3(.118,.107,.081),vec3(.186,.123,.082),mark);
    vec3 sienna=mix(vec3(.314,.129,.054),vec3(.346,.211,.085),mark);
    vec3 coat=mix(graphite,stone,.366+.587*field);
    coat=mix(coat,graphite,.577*dorsalBand+.386*side);
    coat=mix(coat,mix(vec3(.202,.142,.077),sienna,neckBand),.689*tongue);
    coat=mix(coat,vec3(.278,.207,.132),under*.824);
    coat=mix(coat,sienna,collarSpots*(.187+.373*side));
    // The ventral seam separates ochre dapples from the throat scales.
    float border=band((lobe+.394)*4.84)*neckBand;
    coat=mix(coat,graphite,.674*border);
    coat*=.707+.608*grain+.273*grit;
    float animal=smoothstep(.52,1.24,y)*(1.-smoothstep(10.21,11.226,y));
    natural=mix(natural,coat,.821*animal);

    // Folds continue around the shoulders and compress above the knee.
    float axial=y+.361*z-.056*x+.032*sin(3.11*z+.731*y);
    float wave=axial*17.27+.592*sin(4.871*axial)+.127*grit;
    float groove=band((sin(wave)+.942)*5.64);
    float pleat=band((sin(wave-.873)+.796)*4.83);
    float fold=neckBand*(.345+.634*under);
    float rear=1.-smoothstep(-.8,.489,z);
    float buckle=y-3.243+.472*rear+.167*(x-1.131)+.097*sin(3.2*z+.12*grain);
    float elbow=band(buckle*2.081)+.72*band((y-1.153)*3.27);
    elbow*=smoothstep(.451,1.,x);
    float furrow=elbow*band((sin(buckle*29.31+1.505*grain)+.72)*4.303);
    natural*=1.-.269*furrow+fold*(.077*pleat-.301*groove);
    height+=fold*(.476*pleat-1.638*groove-.643*abs(cos(wave)))-1.871*furrow;
    friction+=.067*(furrow+fold*groove);
    reliefMix*=.837+.215*field;
    // A charcoal eye stripe breaks around the raised brow, where a
    // narrower light ridge catches the sun. Follow the front of the dome.
    if(z>5.28&&y>10.23){
      float jaw=smoothstep(5.28,5.982,z)*smoothstep(10.23,11.02,y);
      float skull=smoothstep(11.329,11.747,y+.073*grit);
      float dome=band((z-6.21)*2.12)*skull;
      float streak=sin(21.3*y+9.47*z+x*8.46+grit*6.92+mark*9.41);
      float marklet=smoothstep(-.192,.76,streak+4.83*grit-.26*speck);
      vec3 rust=mix(vec3(.139,.052,.026),vec3(.303,.142,.051),.374+.28*mark+.327*marklet);
      float plane=y-11.413+.104*(z-6.091);
      float channel=plane+.024*grit+.011*speck;
      float shade=band(channel*11.)*band((z-5.984)*2.347);
      float lid=band((channel-.129)*26.)*band((z-6.106)*4.229);
      float socket=band(plane*6.33)*band((z-6.112)*3.87);
      float web=smoothstep(5.636,6.17,z)*smoothstep(.049,.138,x);
      float irradiance=.581+.761*field+.348*grit;
      vec3 brow=mix(graphite,stone,.42+.479*field);
      brow=mix(brow,rust,(.331+.52*marklet)*dome);
      brow=mix(brow,vec3(.024,.017,.013),.376*shade+.472*socket);
      brow=mix(brow,vec3(.279,.206,.109),.587*lid*web);
      float nare=length(vec2((y-11.64)*19.1,(z-6.355)*15.9));
      float burrow=(1.-smoothstep(.58,1.08,nare))*smoothstep(.045,.1,x);
      float roll=band((nare-1.11)*4.12)*web;
      brow*=1.-.881*burrow+.182*roll;
      float jawline=band((y-11.153+.216*(z-6.173))*9.27);
      brow=mix(brow,vec3(.083,.059,.042),jawline*.53);
      natural=mix(natural,brow*irradiance,.741*jaw);
      height+=jaw*(1.16*roll-1.48*burrow+.956*lid+.527*marklet*dome-.68*socket);
      friction+=jaw*(.033*marklet-.197*burrow-.102*roll-.087*lid);
    }
  }
`

export const grazing=`
  if(kind==3&&zone>1.5&&zone<2.5){
    float s=vMembrane.x,t=vMembrane.y;
    if(s>1.5){
      float bright=.816+.053*cos(32.*s+.314*grain)+.064*seam;
      natural=pigment*bright*mix(vec3(.559,.49,.42),vec3(.964,.931,.826),smoothstep(.172,.826,t));
      height=0.;
      keratin=1.;
      organic=.22;
      friction-=.162*smoothstep(.22,.91,t);
    }else if(s< -4.5){
      float wet=sin(72.*s+6.6*abs(t-.5)+3.04*grain);
      natural=pigment*(.78+.086*wet+.241*cow.g);
      keratin=.749;
      height=.228*wet+.216*speck;
      friction-=.313;
    }else if(s< -2.5){
      float folds=sin(.54*grain+57.*t+13.81*s+s*s);
      natural=mix(natural,vec3(.069,.058,.043)*(.94+.112*folds+.33*grain),.82);
      height+=.368*folds;
    }else if(s<-.5){
      float edge=band((t-.531)*7.42);
      float crease=band((sin(95.*s+1.184*grain+1.41*t)-.93)*3.94)*edge;
      natural*=.963-.381*crease-.17*edge;
      height-=.935*crease;
      friction-=.14*smoothstep(.538,.84,t);
    }
  }
`
