import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'

// Stable image-space passes can stay in a browser's cache while scenery
// and the animal rigs change. The group has no imports from those systems.
const optics=new Set([
  'bounce','fullscreen','lighting','penumbra','photometry','radiance','rays',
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
