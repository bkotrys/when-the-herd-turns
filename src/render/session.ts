import * as T from 'three'
import type {WebGLRenderer} from 'three'
import {supportsHDR} from './budget.ts'

export function checkGraphics(r:WebGLRenderer){
  if(supportsHDR(r.getContext() as WebGL2RenderingContext))return
  const error=new Error('Ta gra wymaga WebGL 2 z buforami HDR. Włącz akcelerację sprzętową w przeglądarce.')
  error.name='GraphicsUnavailable'
  throw error
}

// Resource disposal is an event on each CPU object. If a listener from the
// old renderer state survives a context reset, a later window resize or LOD
// change tries to delete buffers that belong to a different context. Release
// them while the original device is still lost. Three keeps the source data.
export function releaseGraphics(r:WebGLRenderer,views:T.Object3D[],targets:T.RenderTarget[],decoded:Set<T.Texture>){
  const meshes=new Set<T.BufferGeometry>()
  const materials=new Set<T.Material>()
  const textures=new Set(decoded)
  const buffers=new Set(targets)
  for(const view of views)view.traverse(o=>{
    if(!(o instanceof T.Mesh||o instanceof T.Points||o instanceof T.Line))return
    meshes.add(o.geometry)
    if(Array.isArray(o.material))for(const m of o.material)materials.add(m)
    else materials.add(o.material)
    if(o.customDepthMaterial)materials.add(o.customDepthMaterial)
    if(o instanceof T.InstancedMesh)o.dispose()
    if(o instanceof T.SkinnedMesh&&o.skeleton.boneTexture)textures.add(o.skeleton.boneTexture)
  })
  for(const material of materials){
    // Include the maps added by onBeforeCompile to built-in materials.
    const state=r.properties.get(material) as {uniforms?:Record<string,T.IUniform>}
    for(const uniform of Object.values(state.uniforms??{})){
      const map=uniform.value
      if(map instanceof T.Texture)textures.add(map)
    }
    material.dispose()
  }
  for(const map of textures){
    if(map.renderTarget)buffers.add(map.renderTarget)
    else if(!map.isRenderTargetTexture)map.dispose()
  }
  for(const buffer of buffers)buffer.dispose()
  for(const geometry of meshes)geometry.dispose()
}

/** A reset of the graphics device discards every rendered texture, even
 * with the same WebGLRenderer and the same scene graph. Preserve the CPU
 * world and wait for an explicit input to leave the pause after recovery. */
export function protectSession(r:WebGLRenderer,freeze:()=>void,rebuild:(valid:()=>boolean)=>Promise<void>){
  const canvas=r.domElement
  const panel=document.createElement('aside')
  panel.className='recovery'
  panel.setAttribute('role','status')
  const label=document.createElement('span')
  const restart=document.createElement('button')
  restart.type='button'
  restart.textContent='Wczytaj grę od początku'
  restart.onclick=()=>location.reload()
  panel.append(label,restart)

  let revision=0,timeout=0
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault()
    revision++
    freeze()
    label.textContent='Przywracanie obrazu…'
    restart.hidden=true
    document.body.append(panel)
    clearTimeout(timeout)
    timeout=window.setTimeout(()=>{restart.hidden=false},12000)
  })
  // Registered after Three's listener, which recreates the WebGL state.
  canvas.addEventListener('webglcontextrestored',async()=>{
    const version=revision
    const valid=()=>revision===version&&!r.getContext().isContextLost()
    try{
      checkGraphics(r)
      await rebuild(valid)
      if(!valid())return
      clearTimeout(timeout)
      panel.remove()
      performance.mark('valley.restored')
    }catch(error){
      if(!valid())return
      clearTimeout(timeout)
      console.error(error)
      label.textContent='Nie udało się przywrócić obrazu.'
      restart.hidden=false
    }
  })
}
