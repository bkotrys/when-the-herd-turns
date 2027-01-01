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
      // Uneven upper and lower dental arcs. Only a few of the crowns
      // catch at full depth. Most leave a shorter, shallower trace.
      for(const row of [-1,1])for(let i=-3;i<=3;i++){
        const k=i+row*11,sideways=i/3
        const x=sideways*.53+.058*(hash(k,1)-.5)
        const y=row*(.336-.22*sideways*sideways)+.034*(hash(k,2)-.5)
        const depth=.593+.403*hash(k,7)
        const length=(row<0?.29:.196)*depth*(1-.37*Math.abs(sideways))
        const radius=(.057+.039*hash(k,6))*(row<0?1:.8)
        gouge(x,y,-.083*sideways-.05,length,radius,.34,.016,depth)
        gouge(x,y+.017,-.15*sideways-.046,length*1.72,radius*.37,.12,.031,depth*.8)
      }
      gouge(-.398,-.256,.72,-.029,.064,.75,-.088,.55)
      gouge(-.198,-.36,-.192,.21,.062,.36,.014,.84)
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
