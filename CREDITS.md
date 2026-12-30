# Asset credits and design references

## Animal models

The optional preparation tool downloads original GLB files by [vinish.dev](https://vinish.dev/free-3d-models/) from the author's [Premium Dinosaurs collection](https://vinish.dev/free-3d-models/premium-dinosaurs). Each file credits vinish.dev under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). The tool leaves them unchanged in the local cache. No model binaries are tracked in this checkout.

| Model by vinish.dev | Set | Animation clips | Examples in the verified file |
| --- | --- | ---: | --- |
| [Tyrannosaurus Rex](https://vinish-characters.pages.dev/premium-dinosaurs/tyrannosaurus-rex.glb) | Core | 13 | Walk, Run, Bite, Eat |
| [Triceratops](https://vinish-characters.pages.dev/premium-dinosaurs/triceratops.glb) | Core | 13 | Charge, Horn Toss, Eat |
| [Velociraptor](https://vinish-characters.pages.dev/premium-dinosaurs/velociraptor.glb) | Core | 14 | Leap and Slash, Bite |
| [Brachiosaurus](https://vinish-characters.pages.dev/premium-dinosaurs/brachiosaurus.glb) | Core | 13 | Trot, Rear Up to Feed, Call |
| [Pteranodon](https://vinish-characters.pages.dev/premium-dinosaurs/pteranodon.glb) | Core | 16 | Take Off, Fly, Glide, Land |
| [Ankylosaurus](https://vinish-characters.pages.dev/premium-dinosaurs/ankylosaurus.glb) | Optional | 13 | Club Swing, Hunker Down |
| [Stegosaurus](https://vinish-characters.pages.dev/premium-dinosaurs/stegosaurus.glb) | Optional | 12 | Tail Spike Swing |
| [Parasaurolophus](https://vinish-characters.pages.dev/premium-dinosaurs/parasaurolophus.glb) | Optional | 12 | Trumpet Call |
| [Spinosaurus](https://vinish-characters.pages.dev/premium-dinosaurs/spinosaurus.glb) | Optional | 14 | Claw Swipes, Bite |

For distribution, include the title, author, source link, license link and actual modifications for every model used. Preserve credits in the packaged game and with any published footage. Add attribution here for any further assets. The links below are research leads.

## Notes for the first animation pass

The pinned GLBs each contain one scene. Enumerate the loaded meshes, joints and clips. Derive separate collision volumes and levels of detail. Keep every animal's pose independent. The original Walk clips store speed in their glTF animation extras. The rex uses 2.312 and the triceratops 1.4. Use these as initial animation calibration values and measure stance slip in engine. They are artistic parameters.

Refine the rex's jaw closure, teeth, skull volume and shoulder mass. Check the frill profile and the weight carried by the triceratops front legs. Add feathering to the raptor. Rework the sauropod's mouth, head carriage and browsing reach. Check membrane deformation from below, through takeoff and when landing. Assess silhouettes before adjusting textures.

## Natural history and environment

- Ground the river crossing in the [Hell Creek floodplain](https://www.earthexperience.org/hell-creek-formation) and the [University of North Dakota's Edmontosaurus account](https://engineering.und.edu/academics/geology-and-geological/edmontosaurus.html). The game's mixed fauna are a deliberate fiction.
- Check scale, diet and outline against the Natural History Museum's [Velociraptor](https://www.nhm.ac.uk/discover/velociraptor-facts.html) and [Brachiosaurus](https://www.nhm.ac.uk/discover/dino-directory/Brachiosaurus.html) references, and the American Museum of Natural History's [Pteranodon](https://www.amnh.org/explore/news-blogs/pteranodon-longiceps).
- Potential environment sources include Poly Haven's [Mud Forest](https://polyhaven.com/a/mud_forest), [Forest Ground 01](https://polyhaven.com/a/forrest_ground_01), [Rock Moss Set 01](https://polyhaven.com/a/rock_moss_set_01) and [Misty Dawn](https://polyhaven.com/a/misty_dawn). Check the [asset license](https://polyhaven.com/license) and keep any modern landscape imagery out of the visible sky.

## Production references

The brief is original. The following public projects informed its working methods.

- [Brucky's 3D production guide](https://x.com/danikkk_wqs/status/2136977256043905199) informed the grey geometry pass, shot direction and review of moving footage.
- From the [Astra Games weekly selection](https://astra-games.ycombinator.com/week/2026-53), [ECHOES](https://astra-games.ycombinator.com/g/echoes-the-last-signal-2ke) by Donny Built inspired the use of sound as evidence. [12 Nights of Light](https://astra-games.ycombinator.com/g/12-nights-of-light-canals-of-leiden-netherlands-2dh) by Artyom Tolmachev connected visible motion to the forces that drive play.
- [AGI Tennis](https://astra-games.ycombinator.com/g/agi-tennis-2ip) by Sankalp Singh informed contact tests. [The Museum Is Leaking](https://astra-games.ycombinator.com/g/the-museum-is-leaking-2gw) by Gary B informed visual review. [AZRA](https://astra-games.ycombinator.com/g/azra-a-universe-between-frames-2kc) by Gowtham Sarveswaran informed continuity through a camera transition.
- [git.gp](https://astra-games.ycombinator.com/g/git-gp-lz) by Han Wang informed the eight-hour structure. [3D Ravine](https://astra-games.ycombinator.com/g/3d-ravine-made-with-pure-math-2an) by @konstipaulus provided a landscape reference.
- OpenAI's [Abyss](https://developers.openai.com/showcase/abyss) and [Afterlight development notes](https://developers.openai.com/blog/building-afterlight-with-astra) offer examples of species-specific movement and repeatable browser camera tests.
