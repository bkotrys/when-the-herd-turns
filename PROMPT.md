# When the Herd Turns

Build and deliver an original, fully playable, single-player 3D wildlife game for a desktop browser in this repository. You have **eight hours of autonomous development time** starting when you receive this request. Make the game, play it, record it, watch it, and improve it. Make routine decisions yourself. Keep working through implementation and verification without waiting for milestone approvals.

**The moment I want to remember**

I cross wet sand as a Tyrannosaurus. A Triceratops turns to face me. I take control of that exact animal. The predator I just left is still coming down the bank, following the path I chose. I can see my own three-toed tracks behind it. I lower my horns. The herd closes around a calf. A few seconds later I can be soaring above the river, watching the consequences of my decision.

Aim for **photorealism in live, freely controlled gameplay**, with the intimacy of a field camera in a wildlife documentary. Let me walk around a breathing animal, get close enough to see the skin fold against its shoulder, then follow it through water into backlight. Every view must hold up in motion. Use real 3D geometry and articulated bodies. Reject toy proportions, visible construction seams, glossy plastic skin and flat image cutouts on the animals.

Make the player feel the difference between a twelve-metre predator, a feathered hunter slipping under a fern, and a wing catching a gust. Let the valley be worth watching for a full minute with both hands off the controls.

## Direct the first 30 seconds

The first visible game frame is a live, controllable scene. Fill the viewport. No landing page, title card, menu, loading artwork, tutorial, character picker, countdown, forced camera move, logo or permanent HUD. Load a small, well-composed opening area first. Defer distant detail. Accept movement immediately. Use the first normal input to unlock audio and a click for mouse capture if required. Offer drag-to-look when capture is unavailable.

- **0–5 seconds.** Dawn after rain. Start just above and to one side of the rex's hip. Its flank occupies the lower left. An eye-level gap between wet fronds frames a shallow ford. Beyond it, a red-brown frill rises out of silver mist. Low amber light catches the edge of the horns. The ribs expand once. Water runs around a submerged log.
- **5–15 seconds.** A calf hesitates in the current. An adult turns back. A heavy step into the shallows sends ripples around its legs. A distant sauropod pulls down a branch, releasing a shower of droplets. A flying shadow crosses the shore. Keep the ford legible at a glance.
- **15–30 seconds.** If I advance noisily, the nearest adult braces and the others funnel the young toward the far bank. If I hang back, they keep crossing. If I turn away, let me disappear into the forest. Give me room to choose before anything attacks.

Achieve this through starting positions, motivations, light, sightlines and real simulation. These timings describe one likely encounter. Never take away control or teleport a performer to hit a cue. No humans, fences, buildings, roads, technology, narration or modern props anywhere.

## One encounter, many bodies

Use persistent animal identities. Transfer control to a living individual in place. Preserve pose, velocity, location, hunger, wounds, fear, attention, herd ties and the surrounding action. The released animal resumes its own decisions on the next simulation step, with its recent perceptions intact. A pursuing rex may continue, hesitate or lose the trail. Keep the player's past actions visible in the world.

- `1`–`5` select the nearest living representative of each species. Repeating a key cycles individuals. Aim at an animal and tap `Q` to inhabit that precise individual. Holding `Q` previews the target until release. Use a central selection cone, depth and occlusion checks. Give a brief focus cue only while targeting. Handle an empty selection gracefully.
- Move the camera across the actual space between bodies, typically in under a second. Avoid terrain, heads and tree trunks. Blend field of view, horizon and the sound perspective. Allow input through the transition. Handle fast repeated switches safely. Offer a short cut for reduced motion.
- Move with `WASD`, look with the mouse and adjust follow distance with the wheel. Hold `Shift` to exert effort or `X` to stalk. Primary click performs the species action. A click used to capture the mouse must never trigger an attack. Use `E` to feed or drink in reach, `R` to call and hold `F` to focus on tracks, scent and sounds. Convey wind direction with moving fronds and sound. Keep the screen free of glowing trails and markers.
- `V` toggles a close, stable third-person view and a view from the animal's eyes. Keep snout, horns or wing edges in frame where anatomically appropriate. `O` releases the animal to AI and enables a free wildlife camera. Fly with WASD, Space and C. Use `V` to follow or orbit the subject, `O` to return, or `Q` to take over another animal. Life continues while I watch.
- Start in **free exploration** with natural predation and no pressure from hunger. `M` toggles **survival**, with hunger, thirst, fatigue, injury, recovery and death. `P` independently toggles **peaceful observation** in either mode, suspending attacks, damage and lethal needs without reviving dead animals or resetting the valley. If my animal dies, smoothly follow a nearby survivor and let me take control again. Keep populations viable over time.
- Hide help by default. Holding `H` reveals a small, unobtrusive Polish control guide and current modes. A discreet first-use hint such as “Przytrzymaj H · sterowanie” may briefly appear after the opening if playtesting shows it is needed. Use posture, limp, panting, gaze and sound to communicate state. Put optional status only in the help view. Use `K` for mute and `Esc` to pause and release the pointer cleanly.

## Five animals worth inhabiting

Each needs a recognizable silhouette, distinctive gait, mass, eye height, voice, feeding method, defense or hunting tactic, and autonomous behavior. The same rules apply to the player and wildlife. Assign the non-player animals distinct markings so I can recognize a particular individual after a switch.

| Key | Animal | What I can actually do |
| --- | --- | --- |
| 1 | Tyrannosaurus rex | Track a herd, approach quietly, commit to a short rush, miss if I turn too late, bite with the jaws, then tear food from a carcass. |
| 2 | Triceratops | Crop low vegetation, shield a calf, brace against a rush, hold and release a short horn charge. A missed charge carries momentum. |
| 3 | Velociraptor | Move low under cover, pause to listen, pounce on small prey or scavenge, and evade a larger animal through gaps it cannot fit through. Keep it small and feathered. |
| 4 | Brachiosaurus | See over the canopy, walk with a long load-bearing stride, select a reachable bough, strip leaves and displace smaller animals with a deliberate turn. |
| 5 | Pteranodon | Take off, bank, flap, glide on rising air, descend onto fish and land. Use Space to launch or climb and C to descend. Model a winged pterosaur with momentum and lift. |

Pursue a believable speculative Mesozoic ecosystem. Species from different times and places deliberately coexist. Keep anatomy grounded in museum references and distinguish artistic behavior from fossil evidence in the notes. After the five feel convincing, expand in order of gameplay value with Ankylosaurus, Parasaurolophus, Stegosaurus, Spinosaurus and Edmontosaurus. Give additions real ecological roles. Extend number keys only for complete playable animals. Never fill a roster with reskins.

## Make the valley behave like a place

Design one continuous watershed with an unmistakable bend in a river. A broken basalt ridge feeds a waterfall and fern gorge. The river braids across open grazing flats, floods a cypress-like swamp, then reaches a coastal lagoon under cliffs. A smoking volcanic peak and a forked conifer above the ford let me navigate without a map. Make the near bank, the opposite trail and the view back from the ridge equally rewarding. Scale the terrain to a few minutes of interesting travel. Give walkers navigable routes and flyers a convincing horizon. Hide boundaries in geography.

Build from large forms to small evidence. Use clustered, age-varied conifers, cycads, tree ferns, horsetails and low broadleaf cover placed by moisture, slope, shelter and light. Leave breathing room. Show exposed roots on undercut banks, flood debris at the high-water line, churned mud at crossings and broken stems along game trails. Turn over a leaf in the wind and let its underside catch the light. Avoid repeating tree rows, saturated greens, modern lawns, plastic surfaces and fog that hides an empty distance.

Use a soft moving key light, cool sky fill, contact shadows, depth-dependent haze and measured exposure changes. Wetness darkens porous soil and changes reflection roughness. Scale ripples, displacement, disturbed sediment, foam and wakes by depth, speed and body size. Use the same water surface and flow for visuals, wading, buoyancy and drift. Give appropriate animals swimming or diving behavior and a route back to shore. Keep the ford readable from above and below.

Give the valley a day/night cycle, shifting wind, mist, rain and passing storms. Aim for one weather event that changes a decision. A swollen ford makes the herd seek a gravel bar upstream, rain erases older tracks, or thunder masks an approach. Let distant ashfall or a volcanic event redirect migration only after the core experience works. No constant spectacle.

### Animate weight, contact and sound together

Start with silhouettes in flat grey from the side, front and normal camera. Correct the skeleton and proportions before polishing the skin. Look closely at the rex skull and shoulders, the angle of the frill, sauropod feet, feather outlines and tension along the wing membrane. Finish in natural colors with fine and broad variations in roughness, worn horn tips, small scars, wet nostrils, eyelids, soft tissue around the jaw, breathing and subtle weight shifts. Make individuals recognizable from either side.

Drive stride phase from distance actually covered after collisions. Plant feet during stance, conform limbs to the terrain with joint limits and inverse kinematics, move the pelvis over supporting legs, stabilize the head and let the tail counterbalance turns. Respect acceleration, braking and turn radius. Check reversing, slopes, stopping halfway through a stride and turning around a trunk. Never let a held key produce footsteps against a wall. Measure the horizontal drift of a planted contact point during the middle of stance on level ground. Aim for less than 5% of foot length and inspect the worst case in slow motion.

A planted foot drives its print, splash, nearby foliage, sound and the animal's reaction. A bite or horn strike deals damage once during true contact with a reachable target. Test a clean miss, a glancing blow and a hit. Let a well-timed defense stop a predator. Keep wounds and blood restrained, like a wildlife documentary. Feeding must visibly reach the food, reduce it, and satisfy the right diet. Leave browsed branches, tracks and carcasses long enough to revisit from another body.

Build an original spatial soundscape. Hear reeds ticking in a breeze, insects falling silent near a predator, loose gravel, different footfalls in silt and water, distant herd calls and breath after effort. Change the mix between a tiny animal under leaves and a flyer above the canopy. Use distance, direction, terrain occlusion and relative loudness. Reserve loud calls for a reason. Keep the default experience free of music.

### Let the ecosystem surprise me

Animals forage, drink, rest, look around, call, seek mates or shelter, travel in groups, protect young and react to other species while the player is elsewhere. Scatter active nests and eggs where a parent would have cover. Give predators imperfect sight, hearing, downwind scent and decaying memory. Model the time it takes alarm to spread. A herd can split around an obstacle and reunite. A predator that loses sight investigates the last evidence and eventually gives up.

Build three replayable situations without a quest log. Let me isolate prey at the ford, escort a stranded juvenile around a threat, and follow a flight corridor to fishing grounds. Let a Triceratops call draw a frightened calf toward the safer bank, even when I do it from across the current. Make at least two outcomes possible in each. Let me revisit the same encounter from another animal and recognize what changed. Keep meaningful distant activity through lower-frequency simulation. Never respawn the entire world on a switch.

## Build for a real browser

Work inside the existing `bkotrys/when-the-herd-turns` checkout. If starting elsewhere, locate it or clone the public repository into a new empty directory first. Inspect the checkout and preserve existing work. Prefer TypeScript, Vite, Three.js, glTF and Web Audio. Choose a proven rendering path on desktop Chrome with hardware acceleration, using WebGL 2 or WebGPU where suitable. Keep simulation independent of rendering, with a fixed time step, interpolation, bounded catch-up and a repeatable seed. Recover gracefully after tab blur, resize or pointer release. Avoid building a general-purpose engine.

1. Run `node tools/prepare-animals.mjs --offline` first. On a fresh checkout, use `node tools/prepare-animals.mjs` to fetch missing files if permitted. Start with the five rigs in `.cache/animals/`. Read `CREDITS.md`. Optional `--all` adds four candidates. These files contain one scene each. Inspect their actual bones, clips, movement speeds and contacts. Give every animal independent skeleton and animation state. Build lighter distant representations yourself where needed.
2. Treat the rigs as starting material. Refine the geometry, joints, skin, feathering and animation in Blender or code. Use Blender if available. If absent, keep building with the glTF data and procedural adjustments. If any resource is blocked, use an original or explicitly licensed equivalent and continue. Never ship disconnected primitive shapes as finished animals.
3. Bundle local, optimized assets. Provide a reproducible preparation step on a clean clone and include all required assets in the playable build. No runtime third-party network dependency. Use free, clearly licensed materials only. Record author, title, source, license and modifications for every imported model, texture and sound. No purchases, paid rendering, asset extraction from games, private uploads or publishing outside the designated GitHub repository.
4. Target 60 fps at 1920 × 1080 in Chrome on Apple Silicon. Record the actual renderer locally. Keep a stable 30 fps fallback for heavy scenes. Cap pixel ratio on Retina displays, instance vegetation, cull occluded detail, stagger distant updates and budget shadows and reflections. Lower distant detail before compromising nearby movement, controls or collisions. Keep the hero silhouette stable across detail changes.

## Use the eight hours deliberately

Record the starting time and deadline in local `PROGRESS.md`. Track real elapsed time. The windows are planning targets. Adapt as you learn and protect the final hour. Save a working checkpoint before risky changes. Keep the launch command, last verified revision, known flaws and next test up to date so an interrupted run can resume within the original budget.

| Elapsed | Evidence to produce |
| --- | --- |
| 0:00–0:25 | Check the assets and scaffold a runnable app if needed. Block out the ford at real scale. Inspect a moving grey rex and triceratops from three angles. Identify the biggest visual risk. |
| 0:25–1:25 | Complete the first playable encounter. Walk into water, provoke a response, switch to the exact defender, escape or charge, return to the rex and feed. Record the first attempt. |
| 1:25–2:40 | Refine gait, turns, contacts, attack timing, camera collision, sound and the AI handoff. Compare the same sequence before and after the fixes. |
| 2:40–4:00 | Finish the river bend, dawn lighting, animal materials, vegetation and close-up water interactions. Inspect the shore from both sides in motion. |
| 4:00–5:20 | Make the raptor, sauropod and flyer genuinely different to control. Connect the forest, ridge and coast. Fly the route and walk back through it. |
| 5:20–6:15 | Complete survival, peaceful mode, observation, herd and nest behavior, weather and spatial audio. Test unattended wildlife and recovery after death. |
| 6:15–7:00 | Measure frame times and loading. Fix the worst visual and behavioral problems. Add optional species or events only if the five core roles already pass. |
| 7:00–8:00 | Freeze scope. Test a clean production build, repair regressions, repeat the critical encounter, capture evidence and prepare the final handoff. |

Do not stop at the first successful build. Spend spare time replaying and improving the biggest remaining weakness. If behind, cut optional animals, the eruption and distant terrain breadth first. Protect immediate control, the two-sided encounter, distinct bodies, feeding, believable close-range movement and a stable playable build. Never hide unfinished work behind an intro or staged footage.

## Prove it works

Use real browser inputs alongside small automated tests. Keep a reproducible route, seed, camera poses and input timings for comparisons. Run at least three capture → critique → repair → replay cycles during development.

- **Watch motion with audio muted.** Inspect the feet, jaw, shoulders, tail, wing beats and head stability at normal speed and in slow motion. Compare flat ground, a slope, a tight turn and a shoreline. Check for skating, snapping, clipping and floating.
- **Watch the background.** Repeat the same camera path through dense leaves, a herd and open water. Check shadow jumps, shimmering, missing geometry, exposure flicker and sudden detail changes.
- **Listen with the picture.** Match the loudest sounds to actual events, especially during a change of body. Check direction and distance. Keep the view and controls usable with sound off.

Log timecode, observed defect, change and retest result in local `REVIEW.md`. If video review is unavailable, inspect consecutive frames and event traces. State exactly what you could verify.

### Checks on the release build

1. On a cold open, immediately move and look. On a fresh start, idle for one minute. No blocking UI, involuntary camera sequence, forced attack on spawn or missing assets.
2. Repeat a quiet approach and a noisy rush from the same seed. Outcomes differ for observable reasons. Switch rex → defending adult → flyer → original rex. Check IDs, tracks, wounds, world time and AI continuity. Try 20 rapid switches and an occluded target. Confirm control belongs to exactly one animal, or zero in observer mode.
3. Prove a miss causes zero damage and one hit applies once. Test correct food, wrong food, depleted food, water, survival death, peaceful mode during a chase and leaving observer mode. Test the signature action of each playable animal.
4. Check camera clearance in every view, the smallest animal in ferns, the tallest under branches, a banked landing, resize, lost focus and a five-minute wildlife run. Check console, network failures and memory growth.
5. Measure a repeatable 60-second route through the ford, herd and canopy in a release build, separately from video recording. Report actual resolution, median fps, 95th-percentile frame time, worst visible stall and time to control. Distinguish software or headless results from real GPU measurements.

## Deliver before the deadline

Leave a working project, lockfile, one-command local startup after setup, tested production commands, editable sources, asset credits and concise Polish instructions. Update the README to match what actually shipped. Keep a clean local build, an uncut 45–90 second gameplay recording showing the two-sided encounter, a compelling 15–25 second clip and three full-resolution screenshots. Use footage from the actual game. Prefer MP4, accept WebM. If capture is blocked, supply the best verifiable evidence and disclose the gap.

Commit reviewed project files only. Verify the destination is exactly `github.com/bkotrys/when-the-herd-turns` before a normal, non-forced push to the intended project branch. Check that the remote contains the commit. Keep private details, credentials, machine paths, caches, captures and raw logs out of public history. Preserve unrelated work. If the remote has diverged or access is unavailable, leave a clean local commit and explain the blocker. Do not deploy a site or create another repository.

Finish in Polish. Lead with how to play and where to find the best clip. Include the control for switching sides, measured results, what is genuinely playable, any remaining limitations and the verified commit. Start now.
