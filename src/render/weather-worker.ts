import {weatherMaps} from './weather-maps.ts'

const maps=weatherMaps()
self.postMessage(maps,{transfer:[maps.density.data.buffer,maps.noise.data.buffer,maps.cloud.data.buffer]})
