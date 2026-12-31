// The only blade sampled from the reed cell uses u = .208 ... .398.
// The rest holds five small, opaque, independently padded PBR surfaces.
// Bounds are in pixels of the 1024-square cell in the colour atlas.
export const panels={
  culm:[448,0,736,1024],
  cone:[736,0,1024,304],
  stem:[736,304,1024,496],
  gills:[736,496,1024,708],
  cap:[736,708,1024,1024]
} as const
export type Panel=keyof typeof panels
export const gutter=28

export function plantUV(panel:Panel,u:number,v:number){
  const [x0,y0,x1,y1]=panels[panel]
  const x=x0+gutter+u*(x1-x0-2*gutter)
  const y=y1-gutter-v*(y1-y0-2*gutter)
  return [(1024+x)/3072,1-(2048+y)/3072] as const
}
