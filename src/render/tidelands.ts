// The remaining 768 by 256 pixels in the contact atlas hold distances
// to the two shorelines, plus a periodic strip of cellular sea foam.
export const tideWidth=768,tideHeight=256,tideDepth=16
export const mainland={x:160,z:-216,dx:.625,dz:.5625}
export const stacks={x:328,z:-138,dx:.375,dz:.25}

function distance(name:string,field:typeof mainland,channel:string){
  const {x,z,dx,dz}=field
  return `
    float ${name}(vec2 p){
      vec2 uv=(p-vec2(${x}.,${z}.))/vec2(${dx*tideHeight}.,${dz*tideWidth}.);
      vec2 edge=min(uv,1.-uv);
      float rim=smoothstep(.0,.034,min(edge.x,edge.y));
      if(rim<=.0)return ${tideDepth}.;
      float lookup=textureLod(contactField,tideUV(uv.yx*vec2(${tideWidth}.,${tideHeight}.)),.0).${channel};
      return mix(1.,lookup,rim)*${tideDepth}.;
    }
  `
}

export function shoals(resolution:number,waves:number){
  return `
    vec2 tideUV(vec2 pixel){
      vec2 local=clamp(pixel,vec2(.5),vec2(${tideWidth-.5},${tideHeight-.5}));
      return (local+vec2(${resolution}.,${waves}.))/vec2(${resolution+waves}.,${resolution}.);
    }
    ${distance('coastRange',mainland,'r')}
    ${distance('stackRange',stacks,'g')}
    float reefLine(vec2 p){
      return p.x<325.?coastRange(p):stackRange(p);
    }
    // One pixel of repeating border on all sides for bilinear filtering.
    float membranes(vec2 p){
      return textureLod(contactField,tideUV(fract(p)*vec2(${tideWidth-2}.,${tideHeight-2}.)+1.),.0).b;
    }
  `
}
