import {mkdir,stat} from 'node:fs/promises'
import {createWriteStream} from 'node:fs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {pipeline} from 'node:stream/promises'
import assert from 'node:assert/strict'

// Record the live WebGL canvas and the game's own stereo mix. No microphone,
// desktop, DOM overlay, post effects, offline clock or game-state changes.
// Transfer in small blocks *after* recording to avoid disturbing timing.
export async function rolling(page,name){
  assert.match(name,/^[a-zA-Z0-9_-]+$/)
  await mkdir('captures',{recursive:true})
  const extend=process.argv.includes('--faststart')
  const fps=Number(process.env.FPS)||60
  const rate=(Number(process.env.MBPS)||24)*1e6
  const info=await page.evaluate(({fps,rate})=>{
    const canvas=document.querySelector('canvas')
    const audio=window.valleyMix
    const stream=canvas.captureStream(fps)
    const source=audio?.getAudioTracks()[0]
    if(!source)throw Error('The game sound mix is not ready')
    stream.addTrack(source.clone())
    const mimeType=[
      // The live quality budget may resize the canvas mid-take. AVC3
      // can carry a new sequence header in the affected key frame.
      'video/mp4;codecs=avc3.64002a,mp4a.40.2',
      'video/mp4;codecs=avc3.4d402a,mp4a.40.2',
      'video/mp4;codecs=avc1.64002a,mp4a.40.2',
      'video/mp4;codecs=avc1.4d402a,mp4a.40.2',
      'video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus'
    ].find(s=>MediaRecorder.isTypeSupported(s))
    if(!mimeType)throw Error('Browser does not offer a capture encoder')
    const rec=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:rate,audioBitsPerSecond:192000})
    const parts=[],sizes=[]
    let frames=0,w=0,h=0,stopped=false,err=''
    const start=performance.now()
    const sample=()=>{
      if(stopped)return
      if(canvas.width!==w||canvas.height!==h){
        w=canvas.width;h=canvas.height
        sizes.push([window.valleyTick,w,h])
      }
      frames++
      requestAnimationFrame(sample)
    }
    rec.onerror=e=>{err=String(e.error)}
    rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data)}
    rec.start(500)
    sample()
    window.stopRecording=()=>new Promise((resolve,reject)=>{
      if(err)return reject(new Error(err))
      stopped=true
      const seconds=(performance.now()-start)/1000
      rec.onstop=()=>{
        for(const track of stream.getTracks())track.stop()
        window.movieData=new Blob(parts,{type:mimeType})
        resolve({seconds,frames,sizes,bytes:window.movieData.size,tick:window.valleyTick})
      }
      rec.stop()
    })
    return {mimeType,tick:window.valleyTick,fps,rate}
  },{fps,rate})
  console.log('recording',info)
  return async()=>{
    const result=await page.evaluate(()=>window.stopRecording())
    const path='captures/'+name+(info.mimeType.startsWith('video/mp4')?'.mp4':'.webm')
    console.log(path,result)
    assert.ok(result.bytes>1024)
    async function* blocks(){
      const block=2*1024*1024
      for(let offset=0;offset<result.bytes;offset+=block){
        const encoded=await page.evaluate(([offset,length])=>new Promise((resolve,reject)=>{
          const reader=new FileReader()
          reader.onerror=()=>reject(reader.error)
          reader.onload=()=>resolve(reader.result.split(',')[1])
          reader.readAsDataURL(window.movieData.slice(offset,offset+length))
        }),[offset,block])
        yield Buffer.from(encoded,'base64')
      }
    }
    if(extend&&path.endsWith('.mp4')){
      // Repackage AVC/AAC without decoding, trimming or changing the
      // variable frame timing. Write a seekable MP4 directly to disk.
      const mux=spawn(process.env.FFMPEG_BIN||'ffmpeg',[
        '-v','error','-xerror','-n','-i','pipe:0','-map','0:v:0','-map','0:a:0',
        '-c','copy','-map_metadata','-1','-movflags','+faststart',path
      ],{stdio:['pipe','ignore','inherit']})
      const [[code]]=await Promise.all([once(mux,'close'),pipeline(blocks(),mux.stdin)])
      assert.equal(code,0,'FFmpeg could not finalise the recording')
      assert.ok((await stat(path)).size>result.bytes*.97)
    }else{
      await pipeline(blocks(),createWriteStream(path,{flags:'wx'}))
      assert.equal((await stat(path)).size,result.bytes)
    }
    return path
  }
}
