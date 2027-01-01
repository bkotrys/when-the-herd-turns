# Rebuilding the valley assets

The game uses prepared files from `public/valley`. These optional tools let you edit the terrain, plants and riverbank props.

Run `npm ci` in the project root first. Use Node.js 24 or 26 with type stripping, npm and curl. Run the following commands from the same directory.

```sh
npm ci --prefix tools/art
node --experimental-strip-types tools/art/prepare.mjs --check
node --experimental-strip-types tools/art/prepare.mjs --offline
```

The first asset pass downloads about 86 MB of original files from Poly Haven into `.cache/haven`. It checks the byte count and SHA-256 digest of each file against the [source manifest](sources.json). The second pass replaces prepared files in `public/valley`. Running the script with no flags does both. Use `--check` to skip processing and `--offline` to disable downloads.

- `floor.mjs` packs nine ground materials and the environment lighting. Each surface has its own height range. `heights.webp` preserves these values until the game combines them with normal and roughness data. The script calls `timber.mjs` for bark color and relief at 2048 × 2048. The diffuse texture preserves the measured ambient occlusion in alpha. The second texture holds normal XY, roughness and height. Run `node tools/art/timber.mjs` to repack just the bark.
- `leaves.mjs` builds an atlas from plant samples and procedural leaves. It rotates the relief to follow each fern leaflet. `understorey.mjs` fills unused space in the reed tile with separate samples of horsetail stems and cones, mushroom stems, gills and caps. The sample bounds and padding for both maps live in `src/render/understorey-maps.ts`.
- `relief.mjs` builds detail levels and surface maps for logs, rocks and roots.
- `stipes.mjs` generates original materials for tree fern stems, old frond bases and root mantles. Run `node tools/art/stipes.mjs` to rebuild both WebP files.

See [CREDITS.md](../../CREDITS.md) for the sources, authors and adaptations. The [opening artwork notes](ford.md) include the prompt for the T. rex and Triceratops illustration.

## Atmosphere

```sh
node --experimental-strip-types tools/art/atmosphere.mjs --check
```

The script estimates molecular and aerosol scattering, ozone absorption and the contribution from multiple scattering. For each of 96 sun elevations it samples 48 view elevations and 12 directions relative to the sun. The texture separates two light components so the game can preserve the sharp glow near the solar disc between samples. The alpha channels carry lighting data at ground level.

Use `--check` to compare calculated and prepared data. After changing `optics.mjs` or `src/render/scattering.ts`, omit the flag to write `public/valley/air.bin`. The current parameters aim for a humid river valley.

## Animals

The game and tests use the adapted models in `public/animals`. To rebuild those files, install the dependencies above and run these commands in order.

```sh
node tools/prepare-animals.mjs --all
node tools/art/animals.mjs
node --experimental-strip-types tools/art/tissue.mjs
node --experimental-strip-types tools/art/flanks.mjs
node --experimental-strip-types tools/art/soaring.mjs
```

The first script verifies the nine original models and downloads missing files to `.cache/animals`. The second verifies the local files, downsizes material maps and adds two lighter triangle index sets for distant views. The files in `public/animals` keep the source credits, full geometry, skeletons and keyframes. The game adds anatomy adjustments, limb loading and secondary motion in `src/render`.

The tissue script samples thickness and ambient visibility on the adjusted geometry with 13 inward and 36 outward rays. At the open wing membrane edge, paired vertices with matching UV coordinates provide the distance. Two bytes per vertex in `public/valley/tissue.bin` store thickness and visibility. Four additional bytes on the head and torso describe skin color and distance from the neck seam.

The `pigment.mjs` helper takes seven samples per triangle, weights them by surface area and averages the color at shared UV boundaries. Run the tissue step again after changing a mesh, body shape or animal texture. All detail levels use the same data. The `--check` flag compares the result without writing.

The flanks script cuts horizontal sections of the resting bodies at several heights. It stores points on the exposed surface in centimetres in `src/sim/flanks.json`. The simulation can then test reach even for animals outside the camera view. Rebuild the sections after changing the torso, the final pose of a fall or the ground contact adjustment. Use `--check` to verify the current game files.

The soaring script samples the Pteranodon rig at a neutral glide and through fourteen poses of the wingbeat. It stores simplified geometry with the original colors, octahedral normals and positions in `public/valley/soaring.bin`. Run it again after changing the flight animation, wings or source model. Pass `--check` to compare with the current file.

## Animal portraits

Start `npm run dev -- --port 5182 --strictPort` and leave it running. In another terminal at the project root, run

```sh
node tools/field-portraits.mjs
node tools/field-portraits.mjs --icons
```

The first command writes nine 480 × 320 portraits into `public/field`. The second renders each head from a closer camera and packs nine 140 × 140 views into `public/field/heads.webp` in number key order. Add a directory argument such as `.cache/portraits` to review the images before replacing the shipped files.

## Eroded ridges and coastal arch

```sh
node --experimental-strip-types tools/art/divide.mjs --check
node --experimental-strip-types tools/art/stacks.mjs --check
```

The first tool samples the same height function as the terrain worker at 75 cm spacing and simulates sediment transport. Its WebP stores slope and channel coverage. The second cuts a tunnel through tilted beds, removes disconnected material, builds a welded surface, reduces it with meshoptimizer and integrates sky visibility. Each vertex of `stacks.bin` uses three signed 16-bit coordinates at 1/256 metre followed by two bytes for exposure and rock colour. Omit `--check` to regenerate the files after editing the terrain or the sea arch. Both processes are deterministic and work offline after dependency installation.

## Offshore foam

Run `node --experimental-strip-types tools/art/tidelands.mjs --check` after rebuilding the stack or changing the tidal flats. Omit `--check` to rebuild `foam.webp`. Red and green hold distances to the mean waterline at the coast and rock pillars. Blue holds two scales of cellular film with a repeating bilinear border. The contact atlas has room for this page above the wake texture. Generation is local and uses no source photographs.
