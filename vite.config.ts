import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'

export default defineConfig({
  build:{
    rollupOptions:{
      output:{
        onlyExplicitManualChunks:true,
        manualChunks(id){
          if(id.endsWith('/three/build/three.core.js'))return 'three-core'
          if(id.endsWith('/three/build/three.module.js'))return 'three-renderer'
          if(id.includes('/src/render/'))return 'valley-render'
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
