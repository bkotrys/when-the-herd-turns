import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'

// Image-space passes and atmospheric lighting stay in the browser's cache
// as scenery and animal rigs change. Keep imports independent of those systems.
const optics=new Set([
  'atmosphere','bounce','caustics','clouds','cumulus','firmament','fullscreen','insolation',
  'interface','lighting','penumbra','photometry','radiance','rays','scattering',
  'reprojection','resolve','shutter','surfaces'
].map(name=>name+'.ts'))

export default defineConfig({
  build:{
    rollupOptions:{
      output:{
        onlyExplicitManualChunks:true,
        manualChunks(id){
          if(id.endsWith('/three/build/three.core.js'))return 'three-core'
          if(id.endsWith('/three/build/three.module.js'))return 'three-renderer'
          if(id.includes('/src/render/')){
            return optics.has(id.slice(id.lastIndexOf('/')+1))?'valley-optics':'valley-render'
          }
        }
      }
    }
  },
  plugins:[{
    name:'include-asset-credits',
    apply:'build',
    generateBundle(){
      for(const fileName of ['CREDITS.md','THIRD_PARTY.md']){
        this.emitFile({ type:'asset', fileName, source:readFileSync(fileName,'utf8') })
      }
    }
  }]
})
