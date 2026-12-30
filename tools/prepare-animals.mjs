// The model files belong to vinish.dev. See CREDITS.md for attribution.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const directory = fileURLToPath(new URL('../.cache/animals/', import.meta.url))
const source = 'https://vinish-characters.pages.dev/premium-dinosaurs/'
const animals = [
  ['tyrannosaurus-rex', 'Bite', '987458ebb784006b8ec6e5d2f6215bb3fe3fbfce730b3a58de670c0e33c106eb'],
  ['triceratops', 'Charge', 'c7fbbee93c6a20e35c26b8ae29e8e8541fab1508f285e1e2031ebe3bda91c118'],
  ['velociraptor', 'Leap and Slash', 'e7f6c12f968ae6d5eda47bdba07bbe8f93f3eb15fa189e0869d0fbd2e4089100'],
  ['brachiosaurus', 'Trot', 'e46063929e82d0b04b5d46a4ed5c009d101adf3d776bc416d616f8ed8d3c1c4f'],
  ['pteranodon', 'Glide', '8bac00a97d3c14ddb3511e18df8c0d5166ec5b7abebc7da4b4b8dea295d5af74'],
  ['ankylosaurus', 'Club Swing', 'e538feb813e5739a3e5fa75d98d7733898de513fa569f0c0ead62cfeff9b68c6'],
  ['stegosaurus', 'Tail Spike Swing', '2a81ef043652cd1462b962ee9f7a4c764c5d3cd9d0a90ee7289a9720404d99cc'],
  ['parasaurolophus', 'Trumpet Call', 'e46152c83f6b3827e9f01633ff2936c00071ac0245951b73712ad2cbdcd592fc'],
  ['spinosaurus', 'Claw Swipes', '93ea4ddf9319b1af73c675fccb5ed1cfeb843b962ff7befffb51cb0a889e3f49'],
]

const flags = process.argv.slice(2)
if (flags.includes('--help') || flags.some(flag => !['--offline', '--all'].includes(flag))) {
  console.log('Usage: node tools/prepare-animals.mjs [--offline] [--all]')
  console.log('Verify cached files and fetch missing models. --offline disables downloads. --all checks all nine playable animals.')
  process.exit(flags.length === 1 && flags[0] === '--help' ? 0 : 2)
}

const offline = flags.includes('--offline')
const selected = flags.includes('--all') ? animals : animals.slice(0, 5)
if (!offline) mkdirSync(directory, { recursive: true })

function inspect(bytes, signatureMove, sha256) {
  if (createHash('sha256').update(bytes).digest('hex') !== sha256) {
    throw new Error('File differs from the verified release. Review its source and license before changing the pinned digest.')
  }
  if (bytes.toString('ascii', 0, 4) !== 'glTF' || bytes.readUInt32LE(4) !== 2 ||
      bytes.readUInt32LE(8) !== bytes.length || bytes.toString('ascii', 16, 20) !== 'JSON') {
    throw new Error('Invalid GLB header')
  }
  const doc = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)))
  const credit = doc.asset.extras
  if (credit?.author !== 'vinish.dev' || credit.license !== 'CC BY 4.0') throw new Error('Check attribution')
  const joints = doc.skins?.[0]?.joints.length
  const clips = doc.animations.map(clip => clip.name)
  if (!joints || !['Idle', 'Walk', 'Eat', 'Death', signatureMove].every(name => clips.includes(name))) {
    throw new Error('Missing skeleton or expected animation')
  }
  return joints + ' joints, ' + clips.length + ' clips, ' + signatureMove
}

for (const [slug, move, digest] of selected) {
  const name = slug + '.glb'
  const path = join(directory, name)
  try {
    const cached = existsSync(path)
    if (!cached && offline) throw new Error('Missing from .cache/animals (offline)')
    const bytes = cached ? readFileSync(path) : execFileSync('curl', [
      '--fail', '--silent', '--show-error', '--connect-timeout', '8', '--max-time', '45',
      '--max-filesize', '12000000', source + name,
    ], { maxBuffer: 12000000 })
    const summary = inspect(bytes, move, digest)
    if (!cached) writeFileSync(path, bytes, { flag: 'wx' })
    console.log(cached ? 'Verified' : 'Fetched and verified', name, summary)
  } catch (error) {
    console.error(name, error.message)
    process.exitCode = 1
  }
}
