# Testing the game

Use Node.js 24 or 26, npm and Chrome with hardware acceleration, WebGL 2 and floating-point render targets. The browser scripts run an isolated Chrome profile through `playwright-core`. Install Google Chrome if the `chrome` channel is unavailable. Run these commands from the project root.

## Production build

```sh
npm ci
npm test
npm run build
npm run preview -- --port 4192 --strictPort
```

[Open the game](http://127.0.0.1:4192/) or run the checks below one at a time in a second terminal.

```sh
node tools/cold.mjs start
node tools/cold.mjs move --move
node tools/startup.mjs
node tools/startup.mjs release
node tools/startup.mjs watch
node tools/startup.mjs eyes
node tools/guidance.mjs guide
node tools/field-guide.mjs field
node tools/roster.mjs lineup
node tools/timing.mjs crossing 7
node tools/retry.mjs retry
node tools/recover.mjs reset
node tools/loading.mjs
node tools/release.mjs
node tools/sightline.mjs conifer
node tools/inputs.mjs keys --release
node tools/inputs.mjs keys --release --drag
node tools/wildlife.mjs wild
node tools/benchmark.mjs route
```

- **Cold start** — Open a fresh tab, hold W immediately and drag with the right mouse button. Repeat without touching the controls. The marks `valley.controls`, `valley.connected`, `valley.first-draw` and `valley.live` separate input capture, connection to the simulation, first draw and the live loop. `startup.mjs` delays the game module by 300 ms to test an early W press, a press and release, and O and V before the first frame.
- **Encounters** — `release.mjs` opens a fresh browser for each route. To run a subset, try `node tools/release.mjs quiet defend grip hunt`. The default world seed is 22193 and the simulation step is 1/60 s. The scripts use mouse and keyboard events and read snapshots from `?sample`. The game advances its own clock.
- **Switching** — `roster.mjs` clicks a portrait, cycles through two Triceratops and checks that the active portrait and name follow every number key, the keypad and observer mode. It checks the bounds of the controls at twelve viewport sizes.
- **Bite cues** — `timing.mjs` watches the live action key and presses B after the specified number of simulation steps. It checks the wound on a crossing calf and the grip on an adult. Use `node tools/timing.mjs crossing 3 7 10` to compare response times. A late bite can graze a second calf.
- **Visibility** — `sightline.mjs` moves the observer behind a tree, aims at the rex and releases Q. The player should remain in observer mode until moving sideways clears the line of sight. Compare `conifer-hidden.jpg` and `conifer-clear.jpg` in `.cache/review/`.
- **Controls** — Check first click, drag, rapid body switches, resizing, H, Esc, focus loss and recovery. In a visible browser, hold W, switch tabs, return and release W. Tab visibility events can differ in headless mode.
- **Hints and loading** — `guidance.mjs` delays the game module, captures the opening illustration and presses W before the first frame. It tests the shoreline prompt, charge, body switch, flight, tap and hold H, the Help button, pause, observation, peaceful mode, small windows and the saved I preference. `field-guide.mjs` compares live meters with the animals, then exercises the three pages, cursor release, mode toggles, species choice and ten viewport sizes. `retry.mjs` blocks one model and retries loading. `loading.mjs` measures main thread delays. Its optional `--trace` also tracks driver queries and affects timing.
- **Graphics recovery** — `recover.mjs` uses `WEBGL_lose_context` twice on an offline page. It checks the paused image, animals, tracks, flight after resize and a separate fallback message when HDR targets are unavailable.
- **Wildlife** — Leave the game alone for 60 seconds, then observe and follow with O and V for five minutes. The script records population, tracks, weather, heap use and renderer resource counts in `.cache/review/wild-watch.json`. Counts can rise on the first visit to a new area.
- **Frame pacing** — Close other GPU-intensive programs. The 60-second run travels through the ford, herd, canopy and undergrowth in a 1920 × 1080 viewport with recording off. The file `.cache/review/route-route.json` includes the WebGL renderer, buffer dimensions and intervals between `requestAnimationFrame` callbacks. Check the median, 95th percentile and longest interval. Display latency is outside this measurement.

### Scenarios on a fresh page

| Scenario | Expected result |
| --- | --- |
| `quiet`, `defend` | Stalking leaves the family watchful. A rush makes the calf flee. Q transfers control to the adult. The horns stop the bite and the wounded rex remains available after flight |
| `rally` | Hold B, sound the guard with R and keep the horns facing the hunter. Two adults and both calves answer. Check the physical formation, the hunter retreating and S to stand down without charging |
| `grip` | A held bite and a backward step move the prey. Switching releases the hold and the adult can land a horn counter |
| `aid`, `bluff` | A nearby defender warns the hunter. Holding on draws a horn strike. An early roar releases the bite and drives the guard back |
| `trail` | Let the guard strike and wait for the other adult to withdraw. The rex can pick up successive marks with F and W. Releasing F ends tracking |
| `leaves` | Turn the Brachiosaurus away from the crown. F should suggest a turn. Hold W with F to line up, then strip one serving from the reachable branch with E |
| `hunt` | Turning while pulling trips the shoulder. A second bite lands, the body displaces water, eating reduces the food supply and the next sprint clears the prone adult |
| `miss`, `meal` | A miss causes no injury. A successful flank attack provides a meal |
| `loss`, `peace` | Survival transfers control after death. Peaceful mode protects the prey during a chase |
| `drink`, `wrong`, `empty` | Water satisfies thirst, an unsuitable food is refused and a plant can be depleted |
| `pounce`, `browse` | A small hunter catches prey and the Brachiosaurus strips leaves |
| `dive`, `land` | A Pteranodon catches a fish, lands in a turn and takes off again |
| `club`, `plates`, `crest`, `shore` | A club strike, a tail spike strike, a reply to the Parasaurolophus and a Spinosaurus catch |
| `observer` | Free flight, empty Q selection, following and regaining control |

## Geometry checks

```sh
node --experimental-strip-types tools/gait.mjs
node --experimental-strip-types tools/ford-steps.mjs
node --experimental-strip-types tools/eye-clearance.mjs
node --experimental-strip-types tools/browse-mouth.mjs
node --experimental-strip-types tools/art/flanks.mjs --check
node --experimental-strip-types tools/carrion.mjs --sweep
node --experimental-strip-types tools/pivots.mjs --sweep
node --experimental-strip-types tools/framing.mjs --sweep
```

The first script follows a point on the skin of a planted foot from full weight bearing through the rest of the same stance on a flat surface. Compare `driftPct` with the target of 5% of foot length. The second script measures foot support during the river encounter. The third checks camera clearance against animated triangles during view changes. The pivot sweep checks 34 turn sequences for each animal on a level plane, including reversals at 29 different points, braking into a turn, and accelerating out. It measures the drift of a loaded pad, the distance from the ankle projection to the step event, and frames with every pad raised by more than 4.2% of its foot length. These measurements cover the sampled paths.

The browsing check follows a Brachiosaurus through 38 jaw poses. It projects the teeth, lips and tongue from both sides of the skull, two oblique views and below the chin. A closed lip should hide the rows and the tongue should remain inside the lower jaw.

The framing sweep replays ten camera paths while the Triceratops calls the herd, turns and backs away from the rex. It tests lines of sight to the player’s head and other joints against the moving camera collision shapes. `body` counts frames in which at least four landmarks are hidden. `near` counts frames in which the nearest other animal comes within 1.38 metres of the lens. Review close contact in the recording as well, since these shapes only approximate the skin.

The carrion sweep puts both scavengers at six distances and 16 angles around each fallen body at the ford and on two sloping banks. The collision solver runs before the reach test. At every reachable spot the jaws should follow a patch of skin as it deforms, both feet should remain planted during contact and exactly one serving should come away. The counts include stances that converge during collision handling.

The hunt regression in `tests/hunt.test.mts` checks the lower jaw against the wound on the posed animal. It also checks the distance to the nearest sampled rib vertex during three feeding strokes. The test verifies both the pressure and the release of the skin. It checks progressive loss of volume, depletion after ten bites on one adult, protection of the frill and persistence when switching or looking away.

To inspect the eye or horn sheath at full scale, use the turntable in a development build. The following views hold the framing on the head as the animal recoils or warns a predator.

```sh
node tools/field-portraits.mjs .cache/portraits
node tools/field-portraits.mjs .cache/portraits --icons
WIDTH=1440 node tools/portraits.mjs reaction rex,trike pupil,side recoil 0,0.04,0.09,0.13,0.21,0.275,0.37,0.49
WIDTH=1440 node tools/portraits.mjs warning trike head,grey-three,side display 0,0.21,0.33,0.55,0.76
```

In the close view, look for a stationary corneal highlight as the iris turns underneath it. Check the lid edges both fully closed and halfway open. The shaded silhouette should show the same frill and horn shape as the untextured version. The tests in `tests/forms.test.mts` measure the motion of the scales around the eye and on the cheek through the charge.

## Reproducing the footage

With the production server on port 4192, run each take separately.

```sh
MBPS=18 node tools/showcase.mjs ford --short
MBPS=18 node tools/showcase.mjs valley
MBPS=22 node tools/hunt.mjs counter --duel --record
MBPS=22 node tools/hunt.mjs journey --journey --record
MBPS=22 node tools/hunt.mjs rescue --aid --record
MBPS=22 node tools/hunt.mjs bellow --bluff --record
MBPS=22 node tools/hunt.mjs pursuit --scent --record
MBPS=22 node tools/stand.mjs family --record
MBPS=22 node tools/hunt.mjs pull --record
MBPS=22 node tools/hunt.mjs feeding --feast --record
MBPS=22 node tools/hunt.mjs pass --pass --record
MBPS=22 node tools/bank.mjs stand --record
MBPS=22 node tools/bank.mjs flee --escape --record
```

In the feeding take, check the change in the flank after each of four pulls. The opening should remain visible to the second animal and persist through the switch back to the hunter.

The recorder saves the live WebGL canvas and stereo game mix to `captures/` using the browser's MP4 or WebM encoder. It leaves the microphone off. The HTML controls, Q indicator and H guide appear in the game but are outside the canvas stream. Remove `--record` from a `hunt.mjs` command to inspect individual screenshots with the controls. The exact timing of the inputs can change the animals’ responses.

The longer `--journey` route begins like `--duel`. After the bite, pull, switch and horn counter, the route returns to the injured rex, looks through its eyes, then follows a Pteranodon, a feeding Brachiosaurus and a Spinosaurus before climbing into the hills. The script reads the visible branch hints while holding F. Check for the bend of the feeding branch and the missing leaves before the second flight.

Choose a new filename for each take. The optional `--faststart` flag uses local `ffmpeg` or `FFMPEG_BIN` to move the MP4 index to the start of the file without re-encoding either stream.

For individual frames and repeatable camera angles, start a separate development server.

```sh
npm run dev -- --port 5182 --strictPort
```

In a second terminal, repeat the encounter, investigate a track after changing sides, travel from the lagoon or compare camera angles. Frames go to `.cache/review/`. The `?fixed` clock and `?inspect` mode are available only in development.

```sh
node tools/encounter.mjs ford --live
node tools/encounter.mjs side --live --flank
node tools/trail.mjs tracks
node tools/passage.mjs coast --film --walk
node tools/follow.mjs sideview 123456789
```

## Rendering and audio checks

Run one test at a time on the development server at port 5182. Reading pixels stalls the GPU pipeline. Measure frame pacing separately with `benchmark.mjs` on a production build.

```sh
for test in surfaces reflectance dermis glints transmission rays bounce bark roots relief water surf photometry latitude penumbra contacts horizon highlands cloud-bank atmosphere clouds insolation skylight velocity fragments brush fronds dew shutter stability reconstruction disocclusion flyby afterlight scree treeline meadow visibility shoreline terraces terrain-stream quality acoustics
do
  node "tools/$test.mjs" optics || break
done
node tools/visibility.mjs --sweep
node tools/shoreline.mjs --sweep
node tools/quality.mjs optics2 --two-samples
node tools/quality.mjs optics0 --no-msaa
LEVEL=2 node tools/stability.mjs optics2
LEVEL=4 node tools/reconstruction.mjs optics4
```

| Test | What to check |
| --- | --- |
| `surfaces`, `rays` | Normals, roughness and material reflections. Toggle reflections and short contact shadows separately with a fixed camera. Identical settings should produce the same image |
| `reflectance` | Compare 768 samples from leaves, falling water and nearby surfaces under uniform radiance with the GGX lookup used by standard and custom shaders |
| `dermis` | Read roughness on all nine species. Change only the green map channel and check the response. Rain should leave the hide between dry and submerged roughness |
| `glints` | Move a quarter pixel per frame past dry and wet Triceratops skin. Compare local contrast and luminance jitter before and after temporal filtering |
| `transmission` | Change wing thickness in an identical skinned pose. Compare all three linear HDR channels in shade at 319 seconds and direct light at 352 seconds. The red response in direct light must exceed four times that in shade. Run `node tools/membrane.mjs flight` for four views at three wing phases and three sun positions |
| `bounce` | Keep the nest lighting and geometry fixed and vary red, green and blue diffuse bounce separately. Check the unaffected channels in linear HDR |
| `roots` | Terrain contact at tree and fern bases, including the shadow pass and normals |
| `bark` | Parallax on a known height field, a flat reference shadow and disabled relief |
| `relief` | All nine terrain layers after upload, displacement at an oblique angle and the lit and shaded sides of a footprint |
| `latitude` | Send brightness steps through the live display pipeline. Check shadow separation, full-range ordering, bloom and halos at hard edges |
| `surf` | Measure 49,152 GPU wave positions and normals across the estuary, open sea and plunge pool against the CPU swimming surface, check 512 spray sites against the arch and look for changes in the static region after a wake draw |
| `water`, `photometry` | Fresnel response on both sides of the waterline, total internal reflection, mirrored camera geometry, bloom distribution and exposure adaptation |
| `penumbra` | Depth comparisons against blocker distance. On land and water, inspect the 10–90% penumbra from 25 cm to 123 m and total light loss under a narrow blocker |
| `cloud-bank` | Check GPU transmission in two-metre slices along 160 rays, near occlusion, motion over a frame and wind advection. Repeat for rain columns from above and at water level |
| `highlands` | Sample the uploaded mountain heights, change the sun bearing, and check that mist grows smoothly with distance along 128 viewing rays. The river keeps its own fog within 51 metres |
| `contacts` | Compare the shared contact and ripple atlas with separate buffers at the same resolution after each write and adjacent clear |
| `clouds` | Compare clouds and their shadows in 12 weather and daylight conditions. Moving the observer along a ray should preserve transmittance. Inspect horizontal sky bands at 0 and 305 seconds |
| `insolation`, `skylight` | Measure direct light reaching the ford in the opening eight seconds and in a storm. Check cloud shadow motion and access to sky visibility in the 3D texture |
| `atmosphere` | Read 165,888 light components from the GPU across 96 sun elevations. Check energy, light direction and shadow transitions at dusk and dawn |
| `horizon` | Read both shadow maps in one atlas. Each refresh must preserve the previous map and corresponding light position |
| `dew` | Compare dew reflections, brightness and roughness on leaves at two quality settings and three moisture levels |
| `fronds` | Lighting on both sides of a frond at rest, in wind and under pressure. Highlights should stay on the lit side. The normals should return to rest after release |
| `velocity`, `fragments`, `brush` | Motion of bones, hide, shell fragments, stems and leaves under an animal. Stationary objects in still air should have near-zero velocity |
| `shutter`, `stability` | Camera and reflection motion, blur suppression after cuts and with reduced motion, and edge stability during subpixel movement |
| `reconstruction` | Compare foliage, skin and water to 16 jittered projections at rest and at 0.25 and 1.25 pixels per frame. Measure compressed HDR before blur |
| `disocclusion`, `flyby` | Check trails behind moving edges over bright and dark backgrounds. Follow a Pteranodon and compare newly exposed sky pixels before and after temporal filtering |
| `afterlight` | Lightning above the ford. The brightest frame should coincide with the flash. Brightness should return to the current frame once the flash fades |
| `shoreline` | Compare the HDR water layer against full reflections over ridges, on banks and during banked flight at three river levels. Skip reflections only outside the view or behind terrain. Use `--sweep` for more cameras and higher resolution |
| `scree` | Check the actual lowest transformed rock vertices against terrain at all three resolutions and verify the roots of hanging plants and stone ferns |
| `treeline`, `meadow`, `visibility` | Check tree silhouettes and 14 understory types across detail levels. Compare the HDR scene, reflection and shadow map to all groups in range. The visibility sweep covers 17 views across five conditions including night, heavy rain and high water. It checks both HDR buffers for invalid values |
| `terraces` | Compare 18 pairs of terrain detail settings using a fixed view, active reflections and the nearest shadow map |
| `terrain-stream` | Compare terrain buffers while a worker prepares meshes ahead of movement and after a camera jump with the worker stalled |
| `skin-stream` | Cross the ford, switch to the defender and visit all nine species. Check WebGL uploads for new muscle data when a herd enters view or detail changes |
| `quality` | Cycle all five levels, check the fixed display size, internal resolution, MSAA modes, texture counts and player detail. The `first` timing includes a pixel readback. Lower levels must reuse one of the two framebuffer configurations used on the opening frame. The `--two-samples` and `--no-msaa` flags constrain the WebGL modes exposed by the test browser |
| `acoustics` | Fill the 52-voice pool with water sounds. The impact, strain and distress calls should remain audible. The pull should change with load. Cancelling a meal should silence the remaining chewing sounds |

Use different prefixes in place of `optics` to compare builds. Run `node tools/benchmark.mjs profile --profile` for a separate CPU profile. `resolution` reports the number of scene pixels shaded before presentation. The display surface keeps its size across quality changes. The default route lasts 60 seconds. Set `SECONDS_TO_TEST` to extend it beyond the last movement command. Repeat without profiling before reporting frame times.
