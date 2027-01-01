// The clouds in the troposphere can reveal two much more distant
// layers. The first is a thin sheet of wind-sheared ice crystals.
// The second only moves with the day and has no camera parallax.
export const upperAir=`
float iceVeil(vec3 dir,float up){
  vec2 ground=(cameraPosition.xz-airClock.x*vec2(4.33,1.18))*.000139;
  vec2 uv=ground+.277*dir.xz/(up+.086);
  vec2 p=mat2(.938,-.347,.347,.938)*uv;
  vec4 bed=texture2D(worldNoise,p*vec2(.81,1.7)+.734);
  // Long fibrous fall streaks fan out smoothly in the crosswind. Shear
  // both octaves in the same space so that the fine fibres stay attached.
  float bend=.172*p.x+.053*sin(p.x*7.31+.841)+.041*(bed.g-.5);
  vec2 flow=vec2(p.x,p.y+bend);
  vec4 brush=texture2D(worldNoise,flow*vec2(1.087,4.96)+.081);
  vec2 fibre=texture2D(worldNoise,flow*vec2(2.281,10.12)+.046*brush.ga+.321).ga;
  float mass=bed.g+.261*(bed.a-.5)+.403*(brush.g-.5);
  float veil=smoothstep(.379,.825,mass);
  float comb=dot(vec4(brush.ab,fibre),vec4(.306,.204,.279,.211));
  float fall=veil*(.008+.292*smoothstep(.251,.757,comb));
  return fall*smoothstep(.057,.298,up);
}
vec3 starlight(vec3 dir,float up,float pixel){
  float hour=airClock.x*.0063466518;
  float s=sin(hour),c=cos(hour);
  vec2 bearing=mat2(c,s,-s,c)*dir.xz;
  vec3 axis=vec3(bearing.x,up,bearing.y);
  // Look up a dust lane along a great circle. The texture's turbulence
  // repeats in every direction, without a longitude seam at the poles.
  vec3 coarse=textureLod(cloudVolume,axis*.418+vec3(.367,.722,.019),.0).gba;
  vec3 knots=textureLod(cloudVolume,axis*1.413+coarse*.033,.0).gba;
  vec3 dust=textureLod(cloudVolume,axis*4.06+knots*.028,.0).gba;
  float plane=dot(axis,vec3(-.564,.373,.736))+.091*(coarse.x-.5);
  float centre=exp2(-plane*plane*92.);
  float halo=exp2(-plane*plane*20.);
  float arm=plane+.048*(knots.x-.5)+.083*(coarse.y-.5)+.041*(dust.y-.5);
  float lane=exp2(-arm*arm*758.);
  float cloud=.74*coarse.x+.45*knots.y+.48*dust.x-.213;
  float core=.65+.35*dot(axis,vec3(.733,.646,.206));
  float glow=core*cloud*(.369*halo+.759*centre)*(1.-lane*.794);
  vec3 field=mix(vec3(.021,.031,.053),vec3(.049,.043,.048),core*centre)*glow;
  // Stereographic charts keep stellar discs circular. Vary position,
  // brightness and temperature independently and conserve light as
  // a star becomes smaller than a pixel.
  float scale=212./(1.+up);
  vec2 sky=bearing*scale;
  vec3 seed=fract(floor(sky).xyx*vec3(.1031,.103,.0973));
  seed+=dot(seed,seed.yzx+33.33);
  vec3 star=fract((seed.xxy+seed.yxx)*seed.zyx);
  float density=.024+.046*glow;
  if(star.z<density){
    float size=1.-star.z/density;
    vec2 sep=fract(sky)-(.18+.64*star.xy);
    float rad=.00044+.00039*size;
    float sq=rad*rad+.0833*pixel*pixel;
    float centreLight=exp(-.5*dot(sep,sep)/(sq*scale*scale));
    float brightness=(.063+1.384*pow(size,7.))*centreLight*(rad*rad/sq);
    vec3 temp=mix(vec3(.589,.781,1.),vec3(1.,.693,.414),smoothstep(.651,.963,fract(seed.x*.61)));
    field+=brightness*temp;
  }
  return field*smoothstep(.051,.421,up);
}
`
