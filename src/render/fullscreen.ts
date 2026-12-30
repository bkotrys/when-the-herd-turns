import * as T from 'three'

const flatVertex=`
  varying vec2 screen;
  void main(){
    screen=position.xy*.5+.5;
    gl_Position=vec4(position.xy,0.,1.);
  }
`
const triangle=new T.BufferGeometry()
triangle.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
export function pass(fragment:string,uniforms:Record<string,T.IUniform>,depth=false){
  const mesh=new T.Mesh(triangle,new T.ShaderMaterial({
    uniforms,vertexShader:flatVertex,fragmentShader:'varying vec2 screen;\n'+fragment,
    depthTest:depth,depthWrite:depth,depthFunc:T.AlwaysDepth
  }))
  mesh.frustumCulled=false
  return mesh
}
