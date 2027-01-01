import test from 'node:test'
import assert from 'node:assert/strict'
import { Branches, pigment, V } from '../src/render/botany.ts'
import { crownLight } from '../src/render/crown-light.ts'
import { tree } from '../src/render/trees.ts'

test('overhead foliage shades lower growth while every detail level retains its pigment and light field',()=>{
  const pile=new Branches()
  for(let i=0;i<6;i++)for(let j=0;j<9;j++){
    const x=(j-4)*.277,y=.25*i
    pile.frond(1,V(x,y,-1.34),V(x,y,1.34),.783,0,0,pigment(.531+i*.041),8,.073,0)
  }
  const thick=pile.build()
  const original=thick.attributes.color
  const thin=new Branches()
  for(const y of [0,1.25])thin.frond(1,V(0,y,-1.34),V(0,y,1.34),.783,0,0,pigment(.941),8,.073,0)
  const low=thin.build()
  crownLight([thick,low])
  const precise=thick.attributes.color,simple=low.attributes.color
  for(let i=0;i<precise.count;i++){
    assert.equal(precise.getX(i),original.getX(i))
    assert.equal(precise.getY(i),original.getY(i))
    assert.equal(precise.getZ(i),original.getZ(i))
  }
  const centre=4*3+1,rows=9*3
  const below=simple.getW(centre),above=simple.getW(rows+centre)
  assert.ok(above>below+.36)
  assert.equal(precise.getW(4*rows+centre),below)
  assert.equal(precise.getW((5*9+4)*rows+centre),above)
})

test('all flood forest variants keep finite normals, rooted wood and consistent canopy extent in the distance',()=>{
  for(const form of ['swamp','drape'] as const)for(let variant=0;variant<2;variant++){
    const seed=variant*97+form.charCodeAt(1)*23
    const levels=([0,1,2] as const).map(t=>tree(form,seed,t))
    crownLight(levels.map(v=>v.green))
    const [high]=levels
    for(const [tier,{wood,green}] of levels.entries()){
      assert.ok(wood.index!.count+green.index!.count<[51000,6400,1150][tier]*3)
      wood.computeBoundingBox()
      assert.ok(wood.boundingBox!.min.y<0)
      green.computeBoundingBox()
      const a=green.boundingBox!,b=high.green.boundingBox!
      assert.ok(Math.abs(a.max.y-b.max.y)<1.17)
      for(const side of ['x','z'] as const){
        assert.ok(Math.abs(a.max[side]-b.max[side])<1.46)
        assert.ok(Math.abs(a.min[side]-b.min[side])<1.46)
      }
      const c=green.attributes.color
      let min=1,max=0
      for(let i=0;i<c.count;i++){
        const w=c.getW(i)
        min=Math.min(min,w)
        max=Math.max(max,w)
      }
      assert.ok(min>0&&max<=1&&max-min>.47)
      for(const g of [wood,green]){
        const {normal,position}=g.attributes
        for(let i=0;i<normal.count;i++){
          const length=normal.getX(i)**2+normal.getY(i)**2+normal.getZ(i)**2
          assert.ok(Math.abs(length-1)<.00001)
          assert.ok(Number.isFinite(position.getX(i)+position.getY(i)+position.getZ(i)))
        }
      }
    }
  }
})
