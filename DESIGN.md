# Castaway Isles design thesis

Castaway Isles is a survival game played on four small islands. Everything a player sees should
come from that world: sand, surf, palm wood, rope, sailcloth, the trader's boat. The interface is
**what a castaway could carve, tie or paint**, drawn as pixel art at one fixed scale.

## Decisions and their reasons

| Decision | Reason from the game |
|---|---|
| Pixel art at 16 px per tile, drawn at 2x to 4x with nearest-neighbour scaling | One scale keeps the world, the UI and the text on the same grid. |
| Colours are material ramps taken from the islands (sea from abyss to foam, sand, grass, jungle, leaf, bark and driftwood, rock, cloth and rope, fire, skin), defined once in `src/game/gfx/core.ts` | Every screen reads as the same place; shading always steps through a material's own ramp. |
| Light comes from the top left. Gradients are stepped or ordered-dithered (4x4 Bayer), never smooth | Keeps the hand-pixelled look while letting coasts, depth and foliage shade. |
| The world is painted per pixel from each island's height field; collision uses the same field at tile centres | Organic coastlines that still match where you can walk. |
| Realism comes from light, not from more colours: shallows show the sandy bottom, objects cast silhouette shadows away from the sun, the ground darkens where things stand on it, light changes colour through the day, and cloud shadows drift over the island | Reads as a real place while every surface stays on its material ramp. |
| UI panels are driftwood planks with rope lashing; buttons are painted boards | The player builds a boat from these materials, so the UI is made of them too. |
| Pixelify Sans (OFL) for titles, buttons and big numbers; Inter (OFL) for everything people read; numbers are tabular | The pixel face carries the look, but small pixel text is hard to read on phones and screen shares. |
| RLO amounts are always shown with a coin glyph and the word "devnet" near any wallet action | RLO is a devnet test token with no value; the player must never wonder whether it is real money. |
| Motion is the sea: waves loop, palms sway, the day turns to night. UI moves only when it reports a change (an item gained, a stat dropping) | Ambient loops belong to the world, not to the interface. |
| Every stat bar pairs colour with an icon and a number | Readable on a compressed screen share, and not reliant on colour alone. |

## Allowed patterns

- Looping water, foam and palm animations: they are the ocean and the trees, not decoration.
- The day/night tint, dusk tint and stepped light pools around fires, the beacon and the player at night: the survival clock is a game mechanic.
- Weather (rain, storm flashes), fireflies, gulls and their shadows, footprints in sand, harvest chips and pop-up gains: they report what the world is doing.
- On the landing page, the live island diorama: it is the game, not an illustration of it.
- Pixel drop shadows under panels: they belong to the pixel-art style named above.

## Not allowed

Smooth gradients, glass blur, glow, blobs, emoji, serif display
type, em dashes in copy, invented figures (every number comes from the game or the chain), and any
wording that suggests RLO has monetary value.
