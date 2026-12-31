import test from 'node:test'
import assert from 'node:assert/strict'
import {panels,gutter,plantUV,type Panel} from '../src/render/understorey-maps.ts'
import {Branches,atlasTile,V,pigment} from '../src/render/botany.ts'
import {tinyPlant} from '../src/render/duff.ts'

test('opaque panels fit the reed cell with gutters clear of the actual blade',()=>{
  const keys=Object.keys(panels) as Panel[]
  const reedEdge=atlasTile(7,1,1)[0]
  for(const [index,key] of keys.entries()){
    const [x,y,a,b]=panels[key]
    assert.ok(x>0&&y>=0&&a<=1024&&b<=1024)
    assert.ok(a-x>gutter*2&&b-y>gutter*2)
    assert.ok((x+1024-gutter)/3072>reedEdge)
    const [u0,v0]=plantUV(key,0,0),[u1,v1]=plantUV(key,1,1)
    assert.ok(.48<u0&&u0<u1&&u1<2/3)
    assert.ok(v0>0&&v0<v1&&v1<1/3)
    for(const other of keys.slice(index+1)){
      const [x0,y0,x1,y1]=panels[other]
      assert.ok(x1<=x||y1<=y||x0>=a||y0>=b)
    }
  }
})

test('the caps, gills, stalks and cones keep a non-degenerate texture frame',()=>{
  const stems=new Branches()
  for(const panel of ['cone','culm'] as const){
    stems.stalk(panel,[V(),V(0,.5,0),V(.2,1,0)],[.18,.163,.1],8,pigment(1),0)
  }
  for(const g of [stems.build(),tinyPlant('caps',0),tinyPlant('caps',1),tinyPlant('caps',2)]){
    const {position,normal,uv}=g.attributes
    for(let i=0;i<position.count;i++){
      const n=V().fromBufferAttribute(normal,i)
      assert.ok(Math.abs(n.length()-1)<1.e-5)
    }
    const idx=g.index!
    for(let i=0;i<idx.count;i+=3){
      const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2)
      const ab=V().fromBufferAttribute(position,b).sub(V().fromBufferAttribute(position,a))
      const ac=V().fromBufferAttribute(position,c).sub(V().fromBufferAttribute(position,a))
      assert.ok(ab.cross(ac).length()>1.e-10)
      const x=uv.getX(a),y=uv.getY(a)
      const det=(uv.getX(b)-x)*(uv.getY(c)-y)-(uv.getX(c)-x)*(uv.getY(b)-y)
      assert.ok(det>1.e-8)
    }
  }
})
