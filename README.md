# When the Herd Turns

A tyrannosaur steps into a river crossing. Across the shallows, a Triceratops turns to protect a calf. Switch sides and the hunter you just controlled keeps coming. Take to the air and you can still pick out your tracks in the mud.

**Project stage** — Design and production brief. The browser game has yet to be built.

[Read the eight-hour build prompt](PROMPT.md) · [Copy the raw prompt](https://raw.githubusercontent.com/bkotrys/when-the-herd-turns/main/PROMPT.md) · [Model credits and references](CREDITS.md)

## Start a build session

Open this checkout in Codex, enable [Persistent mode](https://learn.chatgpt.com/docs/long-running-work) for GPT-6.3 Astra and send the following instruction.

> Read PROMPT.md in full and execute it in this checkout. Your eight-hour budget starts now. Begin by checking the five locally cached animals. Respond to me in Polish.

The intended result is a playable desktop browser game, a reproducible build and uncut gameplay footage. The central playtest is whether a player can live through the same encounter from both sides.

## Prepare the five animals

From the repository root, use Node.js 20+ and curl. No npm dependencies are required for this step.

```sh
node tools/prepare-animals.mjs
node tools/prepare-animals.mjs --offline
```

The first command downloads missing GLB files from the artist into `.cache/animals/` (about 39 MB). The second verifies them without a network connection. Add `--all` for the four optional animals. The helper checks file digests, attribution, skeletons and key animation names. It preserves any unexpected local file for manual review.

The animal models have their own [CC BY 4.0 attribution](CREDITS.md). Git ignores the cache. Use an asset preparation step when building a playable distribution.
