// Triceratops. The scaly frill grows out from the skull. The hard
// sheaths above the eye and nose instead grow along a curved axis.
export const frill=`
  {
    float x=abs(p.x),y=p.y,z=p.z;
    float grit=.38*(cow.g-.49)+.23*(crest.g-.48)+.17*speck;
    float dapple=smoothstep(.23,.71,grain+.147*scute+.11*seam);
    natural*=mix(vec3(.79,.821,.768),vec3(1.38,1.08,.91),mark);
    natural*=1.-.276*patchwork*dorsal;
    if(zone<1.5){
      float fan=smoothstep(2.506,2.857,y+.07*grit)*smoothstep(3.994,4.173,z+.72*y)*
        (1.-smoothstep(2.537,2.8,z));
      float a=atan(.845*p.x,y-2.766+.0001);
      float theta=abs(a);
      float radius=length(vec2(.845*x,y-2.766));
      float border=1.046+.027*cos(theta*3.7)-.221*smoothstep(1.02,1.72,theta)
        -.277*smoothstep(1.57,1.937,theta);
      float span=radius/border;
      float edge=span+.124*grit-.037*seam+.024*scute;
      float view=smoothstep(.392,.831,span);
      float ray=a*16.42+.59*radius+2.72*grit+.327*sin(31.*a+z*2.7);
      float crease=band((sin(ray*.51)+.727)*6.)*view;
      float fold=smoothstep(.03,1.,cos(ray))*view;
      // A dark broken band just inside the epoccipitals. Scarring
      // follows the edge and changes from one individual to another.
      float bar=band((edge-.801+.054*cos(a*7.+mark*2.87)+.043*fold)*8.3);
      float brow=band((edge-.856+.041*cos(a*7.+mark*2.87))*19.);
      float stipple=smoothstep(.39,.714,cow.g+.34*scute+.14*seam);
      float ribs=smoothstep(-.6,.91,sin(7.21*a+1.86*mark+grit*6.));
      float midline=band((x+.05*grit)*8.);
      vec3 rust=mix(vec3(.069,.024,.021),vec3(.385,.11,.041),
        clamp(.06+.55*dapple+.32*ribs+.37*fold+.28*stipple,0.,1.));
      rust*=mix(vec3(.845,.791,.74),vec3(1.21,1.06,1.15),mark);
      rust+=vec3(.117,.052,.016)*brow*(.17+.87*stipple);
      rust*=1.-bar*(.709-.343*stipple)-.31*crease;
      rust*=.72+.57*grain+.256*fold+.327*grit;
      // Lower regions keep the colour of the heavy neck. The median
      // ridge and the flared ridges on either side shade their valleys.
      rust=mix(rust,natural*vec3(1.18,.924,.812),clamp(.26+.44*midline-.246*span,0.,.66));
      float wear=smoothstep(.893,1.043,edge+.017*ribs+.038*stipple);
      vec3 tip=mix(vec3(.101,.059,.046),vec3(.443,.261,.109),
        smoothstep(.838,1.013,span+.11*grit+.174*stipple));
      tip*=.57+.581*cow.g+.224*grain+.318*seam;
      rust=mix(rust,tip,wear*.968);
      natural=mix(natural,rust,fan);
      organic=max(organic,fan);
      height+=fan*(1.56*fold-.871*crease+.57*brow-.741*bar+.34*scute);
      friction+=fan*(.043*bar-.115*wear+.086*seam);
      keratin=fan*wear*.692;
      // The deep orbit sits behind the sheath. Follow the line of
      // the cheek down toward the beak, fading into the neck seam.
      float cheek=smoothstep(2.128,2.482,z)*(1.-fan);
      if(cheek>0.){
        float orbitZ=z-2.861;
        float tilted=y-2.447+.231*orbitZ+.046*grit;
        float orbit=length(vec2(tilted*1.14,orbitZ*.839));
        float socketMask=band((tilted+.021)*6.21)*band(orbitZ*3.124)*smoothstep(.188,.321,x);
        float ridgeY=tilted-.102+.817*orbitZ*orbitZ;
        float brow=band(19.14*ridgeY)*band(orbitZ*3.11)*smoothstep(.177,.34,x);
        float lid=band((orbit-.106)*68.)*socketMask;
        float groove=band((orbit-.169+.028*cow.g)*51.)*socketMask;
        float jowl=y-2.279+.334*orbitZ-.341*orbitZ*orbitZ-.077*grit;
        float snout=band((z-3.062)*1.965)*smoothstep(.114,.242,x)*(1.-smoothstep(2.38,2.57,y));
        float valley=band(35.1*jowl)*snout;
        float lip=band(16.8*(jowl+.047))*snout;
        float weather=smoothstep(.12,.79,grain+.25*speck+.24*seam);
        vec3 marl=natural*mix(vec3(.827,.91,1.),vec3(1.48,1.176,.862),weather);
        marl*=1.-.684*socketMask-.486*valley-.279*groove;
        marl+=vec3(.11,.081,.047)*(.68*brow+.41*lid+.42*lip)*(.67+dapple);
        float cap=smoothstep(3.233,3.54,z-.43*(y-2.)-.08*grit)*(1.-smoothstep(2.19,2.354,y));
        float pits=sin(y*186.+z*136.+cow.g*7.13);
        vec3 beak=mix(vec3(.036,.024,.016),vec3(.161,.123,.07),dapple*.627);
        beak*=.63+.29*grain+.193*crest.g+.074*pits;
        marl=mix(marl,beak,cap);
        natural=mix(natural,marl,cheek);
        height+=cheek*(.69*lid-1.42*groove-1.93*valley+1.93*lip+2.35*brow+.117*cap*pits);
        friction-=cheek*(.096*lid+.091*lip+.137*cap);
        keratin=max(keratin,.728*cap);
        if(zone>.5&&vMembrane.x< -1.5){
          float individual=-vMembrane.x-2.;
          float exposed=smoothstep(.04,.94,vMembrane.y);
          vec3 enamel=mix(vec3(.051,.035,.026),vec3(.236,.161,.094),individual);
          natural=mix(natural,enamel*(.417+.764*grain+.514*seam),.27+.38*exposed);
          friction-=.042+.084*exposed;
          height+=.61*seam;
        }
      }
      if(zone>.5){
        float horn=smoothstep(.161,.486,pigment.g)*smoothstep(2.255,2.408,y);
        float nasal=1.-smoothstep(.096,.179,x);
        float along=mix((z-2.982+.233*(y-2.678)+.143*(x-.273))*.848,
          (y-2.296)*2.09+(z-3.348)*1.47,nasal);
        float worn=smoothstep(.021,.916,along+.11*grit);
        // Striations wrap the cone. Fade individual rings when the
        // angular or axial pitch is narrower than a screen pixel.
        float angle=atan(vAxis.x*sign(p.x),mix(vAxis.y,-vAxis.z,nasal)+.0001);
        float axial=along*(51.94+6.6*mark)+1.4*grit+.391*cos(3.*angle)+.138*cos(6.*angle);
        axial+=.743*sin(12.38*along+.583+crest.g)+.091*sin(13.*angle)+.478*seam;
        float radial=angle*43.+12.721*along+grit*11.44+
          .88*sin(14.*angle+along*6.8)+2.08*cow.r+1.61*crest.g;
        float coverage=1.-smoothstep(.27,2.81,fwidth(radial));
        float line=(sin(radial)+.414*sin(1.837*radial+2.39*along))*coverage;
        line*=smoothstep(.143,.903,grain+.386*seam+.451*scute);
        float ring=band((sin(axial)+.871)*4.7)*(1.-smoothstep(.478,2.81,fwidth(axial)));
        float banding=sin(axial*1.013+1.63);
        float polish=smoothstep(.17,.976,along+.23*grit+.059*line);
        vec3 sheath=mix(vec3(.074,.042,.016),vec3(.587,.466,.304),worn);
        sheath+=vec3(.074,.05,.024)*dapple;
        sheath*=.78+.317*cow.g+.282*grit+.048*line+(.073*banding-.223*ring)*(1.-.57*polish);
        float stain=horn*smoothstep(.652,.94,along+.27*grit+.093*scute)*residue.x*(.72+.28*residue.y*sign(p.x));
        natural=mix(natural,sheath,horn);
        natural=mix(natural,vec3(.113,.012,.007)*(.49+crest.g),stain);
        height+=horn*((.396*banding-.739*ring)*(1.-.52*polish)+.087*line+.261*grit);
        friction-=horn*(.067+.197*polish-.081*ring)+.172*stain;
        organic=max(organic,horn);
        keratin=max(keratin,horn);
      }
    }
  }
`
