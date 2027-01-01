// Optional rebuild of the CC0 environment kit. The playable files are
// already in public/valley. See CREDITS.md for the contributing artists.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('../../',import.meta.url)))
const base=resolve('.cache/haven')
const args=process.argv.slice(2)
if(args.some(a=>a!=='--offline'&&a!=='--check')){
  throw Error('Usage: node tools/art/prepare.mjs [--offline] [--check]')
}
const inputs=JSON.parse(readFileSync(new URL('./sources.json',import.meta.url),'utf8'))
const prefix='https://dl.polyhaven.org/file/ph-assets/'
for(const [file,source,size,digest] of inputs){
  const dest=resolve(base,file)
  const url=new URL(source,prefix)
  if(!dest.startsWith(base+sep)||!url.href.startsWith(prefix)||size>9_000_000)throw Error('Unexpected input '+file)
  const local=existsSync(dest)
  if(!local&&args.includes('--offline'))throw Error('Absent from cache: '+file)
  const data=local?readFileSync(dest):execFileSync('curl',[
    '--fail','--silent','--show-error','--connect-timeout','8','--max-time','38',
    '--retry','2','--max-filesize','9000000','--user-agent',
    'WhenTheHerdTurns/0.1 (https://github.com/bkotrys/when-the-herd-turns)',url.href
  ],{maxBuffer:9_000_000})
  if(data.length!==size||createHash('sha256').update(data).digest('hex')!==digest){
    throw Error('Content differs from the reviewed original: '+file)
  }
  if(!local){
    mkdirSync(dirname(dest),{recursive:true})
    writeFileSync(dest,data,{flag:'wx'})
  }
}
console.log('Verified %d environment inputs',inputs.length)
if(!args.includes('--check')){
  await import('./floor.mjs')
  await import('./leaves.mjs')
  await import('./stipes.mjs')
  await import('./relief.mjs')
  await import('./logs.mjs')
}
