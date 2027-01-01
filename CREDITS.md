# Asset credits and design references

## Animal models

The preparation tool downloads original GLB files by [vinish.dev](https://vinish.dev/free-3d-models/) from the author's [Premium Dinosaurs collection](https://vinish.dev/free-3d-models/premium-dinosaurs). Each file credits vinish.dev under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). The tool leaves them unchanged in the local cache. The build ships adapted copies in `public/animals` with smaller embedded JPEG textures and two extra triangle index sets per major mesh. The [packing tool](https://github.com/bkotrys/when-the-herd-turns/blob/main/tools/art/animals.mjs) preserves the source attribution, animation data and meshes. The game applies the further changes below in memory. All nine animals are playable. Run `node tools/prepare-animals.mjs --all` to obtain all the original files for the optional rebuild.

| Model by vinish.dev | Key | Animation clips | Examples in the verified file |
| --- | --- | ---: | --- |
| [Tyrannosaurus Rex](https://vinish-characters.pages.dev/premium-dinosaurs/tyrannosaurus-rex.glb) | 1 | 13 | Walk, Run, Bite, Eat |
| [Triceratops](https://vinish-characters.pages.dev/premium-dinosaurs/triceratops.glb) | 2 | 13 | Charge, Horn Toss, Eat |
| [Velociraptor](https://vinish-characters.pages.dev/premium-dinosaurs/velociraptor.glb) | 3 | 14 | Leap and Slash, Bite |
| [Brachiosaurus](https://vinish-characters.pages.dev/premium-dinosaurs/brachiosaurus.glb) | 4 | 13 | Trot, Rear Up to Feed, Call |
| [Pteranodon](https://vinish-characters.pages.dev/premium-dinosaurs/pteranodon.glb) | 5 | 16 | Take Off, Fly, Glide, Land |
| [Ankylosaurus](https://vinish-characters.pages.dev/premium-dinosaurs/ankylosaurus.glb) | 6 | 13 | Club Swing, Hunker Down |
| [Parasaurolophus](https://vinish-characters.pages.dev/premium-dinosaurs/parasaurolophus.glb) | 7 | 12 | Trumpet Call |
| [Stegosaurus](https://vinish-characters.pages.dev/premium-dinosaurs/stegosaurus.glb) | 8 | 12 | Tail Spike Swing |
| [Spinosaurus](https://vinish-characters.pages.dev/premium-dinosaurs/spinosaurus.glb) | 9 | 14 | Claw Swipes, Bite |

`tools/field-portraits.mjs` renders the nine guide portraits in `public/field/` from these animals with their in-game materials. The numbered buttons use separate close-ups of the same models, packed into `public/field/heads.webp`.

All of the playable rigs use independent skeletons, retimed and blended actions, additional contact and balance animation, individual pigmentation, wetness, eye and skin shading. See `src/render` for the adaptations.

The [surface preparation script](https://github.com/bkotrys/when-the-herd-turns/blob/main/tools/art/tissue.mjs) measures local thickness and ambient visibility on the modified meshes by vinish.dev listed above. The two measurements in `public/valley/tissue.bin` follow the original vertex order. For the torso and head, [pigment sampling](tools/art/pigment.mjs) adds a colour from the models' base maps and the surface distance to their join. The game layers procedural scales, water droplets and a network of fibres and vessels on the pterosaur wing. Light absorption and colours are artistic choices.

- **Tyrannosaurus.** Skull, reseated teeth, additional rear maxillary crowns, lips, shoulder profile and throat weights, breathing, extra jaw and eye animation.
- **Triceratops.** Frill and skull profile, shortened juvenile horns, planted forelimbs and loaded charge posture.
- **Velociraptor.** Small scale, individually modelled and rigged feather vanes, opening arm fans and a ballistic leap.
- **Brachiosaurus.** Throat weights, head and muzzle shape, neck solution for reaching into a moving crown and down to water.
- **Pteranodon.** Throat weights, membrane reshaping, banking, folding wrists and wingtip clearance during landing, adjusted leg carriage and a diving beak constraint. The [distant flight poses](tools/art/soaring.mjs) in `public/valley/soaring.bin` use simplified geometry, colors and wing animation from the same model.
- **Ankylosaurus.** Broader beak, club lobes, contact across both directions of the swing and a defensive crouch.
- **Parasaurolophus.** Crest profile and a shorter juvenile crest, mouth and foot corrections, forelimb placement and call timing.
- **Stegosaurus.** Sculpted plate profiles and tail spikes, paired contact traces and a low cropping motion.
- **Spinosaurus.** Snout, teeth, sail and tail sculpt, forelimb sweeps, paddling and a fishing pose tied to a moving fish.

The seven larger land animals have additional rib and shoulder or thigh deformation driven by breath and stance. The fish, small burrowing mammals, eggs and nest geometry were built here. The renderer generates the vegetation architecture from seed and places instanced shoots between moving jaws.

When sharing a build or footage, include these credits for the models and link to [this file](https://github.com/bkotrys/when-the-herd-turns/blob/main/CREDITS.md). The authors of the source assets do not endorse this production.

## Valley

The opening illustration at `public/valley/clash.webp` and the earlier study in `tools/art/ford.webp` were created for this game using OpenAI’s built-in image generation tool. [Original prompts and encoding notes](https://github.com/bkotrys/when-the-herd-turns/blob/main/tools/art/ford.md). The illustration appears only during loading. All gameplay footage and gameplay screenshots show the interactive WebGL scene.

The sky radiance table in `public/valley/air.bin` is generated from the project's [atmosphere model](tools/art/optics.mjs) using Rayleigh scattering, a Henyey–Greenstein aerosol phase function, ozone absorption and an approximation of higher orders of scattering. It contains no photographic sky imagery.

The following sources are published by [Poly Haven](https://polyhaven.com/license) under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Each title links to the original asset page.

- **Ground and bark.** Repacked and compressed surface maps. Ground combines baked occlusion, two channels of tangent-space normals, roughness and height profiles from nine displacement maps. The renderer traces these surfaces at close range and blends them using height, slope, soil and water. The 2K bark textures carry color with measured ambient occlusion in alpha and a second map containing normal XY, roughness and the measured displacement profile. The trunk shader traces the profile at close range and adds crevice shadows, lichen and layers of fine fibres.
- **Foliage.** Leaf, fern and twig textures only. Masked, recoloured and composed into an atlas alongside procedurally drawn fronds. A second atlas rotates the source OpenGL normals with each sprig, packs roughness from the green channel of each ARM texture, and supplies procedural folds on the drawn fronds. Original generated trees and undergrowth.
- **Ambient light.** The 1k HDR environment supplies image-based light through a prefiltered radiance map aligned with the solar heading. The visible sky, sun, clouds and weather are procedural.
- **Scenery.** Simplified static meshes at multiple resolutions with remapped textures. Baked occlusion, normal and roughness channels recombined. Transformed and placed by habitat rules.

| Source | Artists | Use |
| --- | --- | --- |
| [Brown Mud](https://polyhaven.com/a/brown_mud) | Rob Tuytel | Ground |
| [River Small Rocks](https://polyhaven.com/a/river_small_rocks) | Rob Tuytel, Rico Cilliers | Ground |
| [Mud Forest](https://polyhaven.com/a/mud_forest) | eye-candy.xyz | Ground |
| [Coast Sand Rocks 02](https://polyhaven.com/a/coast_sand_rocks_02) | Rob Tuytel | Ground |
| [Rock Face 03](https://polyhaven.com/a/rock_face_03) | Dario Barresi, Rico Cilliers | Ground |
| [Coast Sand 01](https://polyhaven.com/a/coast_sand_01) | Rob Tuytel | Ground |
| [Forest Ground 04](https://polyhaven.com/a/forest_ground_04) | Rob Tuytel, Rico Cilliers | Ground |
| [Forest Ground 01](https://polyhaven.com/a/forrest_ground_01) | Rob Tuytel | Ground |
| [Aerial Grass Rock](https://polyhaven.com/a/aerial_grass_rock) | Rob Tuytel | Ground |
| [Pine Bark](https://polyhaven.com/a/pine_bark) | Dimitrios Savva | Bark |
| [Fir Tree 01](https://polyhaven.com/a/fir_tree_01) | Rob Tuytel, Rico Cilliers | Foliage |
| [Island Tree 01](https://polyhaven.com/a/island_tree_01) | Rob Tuytel, Rico Cilliers | Foliage |
| [Fern 02](https://polyhaven.com/a/fern_02) | Rob Tuytel, Rico Cilliers | Foliage |
| [Misty Dawn](https://polyhaven.com/a/misty_dawn) | Greg Zaal | Ambient light |
| [Rock Moss Set 01](https://polyhaven.com/a/rock_moss_set_01) | Kless Gyzen | Scenery |
| [Tree Stump 01](https://polyhaven.com/a/tree_stump_01) | Rob Tuytel | Scenery |
| [Pine Roots](https://polyhaven.com/a/pine_roots) | Rob Tuytel | Scenery |
| [Dead Tree Trunk](https://polyhaven.com/a/dead_tree_trunk) | Rob Tuytel | Scenery |
| [Dead Tree Trunk 02](https://polyhaven.com/a/dead_tree_trunk_02) | Jenelle van Heerden, Rico Cilliers | Scenery |
| [Namaqualand Cliff 01](https://polyhaven.com/a/namaqualand_cliff_01) | Jenelle van Heerden, Rico Cilliers | Scenery |
| [Dry Branches Medium 01](https://polyhaven.com/a/dry_branches_medium_01) | Rico Cilliers | Scenery |
| [Bark Debris 01](https://polyhaven.com/a/bark_debris_01) | Greg Zaal, Jenelle van Heerden | Scenery |

The game includes the prepared files under `public/valley`. [The optional art tools](https://github.com/bkotrys/when-the-herd-turns/tree/main/tools/art) list and verify the source files and rebuild those assets.

## Sound

Six original sound assets were generated for this project with OpenAI Sound, then selected, edited, levelled, spatialised and encoded as Ogg Vorbis. They contain no music.

| Title | File | Treatment |
| --- | --- | --- |
| Calls of the valley | `calls.ogg` | Five individual calls, trimmed and pitched by species, size and context |
| Close encounters | `pressure.ogg` | Six isolated breaths, growls and distress calls, equalised and matched to the attack, grip, recoil and horn thrust |
| Teeth and horns | `jaws.ogg` | Seven short foley cues for the closing jaws, hide under tension, chewing and horn contact |
| Warnings and replies | `herd.ogg` | Three adult Triceratops displays, a snort, a grunt, two calf calls and an adult contact call |
| Forest canopy | `forest.ogg` | Filtered forest ambience, looped with blended edges |
| Shallows | `shallows.ogg` | Filtered bank and river ambience, looped with blended edges |

Additional sounds are original Web Audio synthesis in `src/audio`, including breath, insects, vegetation, footfalls, impact, wind, thunder and water displacement. No third-party sound library was used.

## Natural history and artistic choices

The [Hell Creek floodplain](https://www.earthexperience.org/hell-creek-formation) and the [University of North Dakota's Edmontosaurus account](https://engineering.und.edu/academics/geology-and-geological/edmontosaurus.html) informed the setting. The landscape, mixed fauna of different eras and continents, pigmentation, voices, social bonds, nest guardians, hunting tactics, flight performance and encounters are speculative. The clock, weather and needs are accelerated for play.

- Size, diet and outline draw on the Natural History Museum's [Velociraptor](https://www.nhm.ac.uk/discover/velociraptor-facts.html), [Brachiosaurus](https://www.nhm.ac.uk/discover/dino-directory/Brachiosaurus.html) and [Triceratops](https://www.nhm.ac.uk/discover/dino-directory/triceratops.html). [McGill's Redpath Museum](https://www.mcgill.ca/redpath/learning-services/resources/dinosaurs/triceratops) provided horn references. Protecting a calf together is a gameplay interpretation.
- See [Carnegie Museum of Natural History on T. rex](https://carnegiemnh.org/tyrannosaurus-rex/) and the [University of Portsmouth on the lip hypothesis](https://www.port.ac.uk/news-events-and-blogs/news/predatory-dinosaurs-such-as-t-rex-sported-lizard-like-lips). The visible soft tissue reflects one reconstruction.
- The Natural History Museum describes [ankylosaur armour](https://www.nhm.ac.uk/discover/ankylosaurs-the-dinosaurs-with-built-in-armour.html) and the [spiked tail of Stegosaurus](https://www.nhm.ac.uk/discover/dino-directory/Stegosaurus.html). The effective range, timing and damage in play are design choices.
- The [Parasaurolophus crest](https://www.nhm.ac.uk/discover/dino-directory/parasaurolophus.html) and [Sandia's model of its resonance](https://www.sandia.gov/labnews/1997/12/19/dinosaur-story/) informed the call. The game synthesises its own voice and invents the response of the herd.
- The [Field Museum on Spinosaurus](https://www.fieldmuseum.org/exhibition/halls-and-galleries/spinosaurus) informed the fish diet and tail. The swimming stroke and bank ambush are artistic interpretations.
- Pteranodon is a pterosaur. See the [American Museum of Natural History](https://www.amnh.org/explore/news-blogs/pteranodon-longiceps) and [Mark Witton's discussion of membrane shapes](https://assets.press.princeton.edu/birds/pterosaurs/fig5-14.pdf). The flight and feeding controls are a playable approximation.

## Software

[Three.js](https://threejs.org/) powers the renderer and GLB loading. [Meshoptimizer](https://github.com/zeux/meshoptimizer) simplifies scenery and animal silhouettes during optional asset preparation. See [third-party notices](THIRD_PARTY.md) for the corresponding MIT licenses.

## Production references

The brief is original. The following public projects informed its working methods.

- [Brucky's 3D production guide](https://x.com/danikkk_wqs/status/2136977256043905199) informed the grey geometry pass, shot direction and review of moving footage.
- From the [Astra Games weekly selection](https://astra-games.ycombinator.com/week/2026-53), [ECHOES](https://astra-games.ycombinator.com/g/echoes-the-last-signal-2ke) by Donny Built inspired the use of sound as evidence. [12 Nights of Light](https://astra-games.ycombinator.com/g/12-nights-of-light-canals-of-leiden-netherlands-2dh) by Artyom Tolmachev connected visible motion to the forces that drive play.
- [AGI Tennis](https://astra-games.ycombinator.com/g/agi-tennis-2ip) by Sankalp Singh informed contact tests. [The Museum Is Leaking](https://astra-games.ycombinator.com/g/the-museum-is-leaking-2gw) by Gary B informed visual review. [AZRA](https://astra-games.ycombinator.com/g/azra-a-universe-between-frames-2kc) by Gowtham Sarveswaran informed continuity through a camera transition.
- [git.gp](https://astra-games.ycombinator.com/g/git-gp-lz) by Han Wang informed the eight-hour structure. [3D Ravine](https://astra-games.ycombinator.com/g/3d-ravine-made-with-pure-math-2an) by @konstipaulus provided a landscape reference.
- OpenAI's [Abyss](https://developers.openai.com/showcase/abyss) and [Afterlight development notes](https://developers.openai.com/blog/building-afterlight-with-astra) offer examples of species-specific movement and repeatable browser camera tests.
