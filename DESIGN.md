# Castaway Isles design thesis

Castaway Isles is a survival game played on four small islands. Everything a player sees should
come from that world: sand, surf, palm wood, rope, sailcloth, the trader's boat. The interface is
**what a castaway could carve, tie or paint**, drawn as pixel art at one fixed scale.

## Decisions and their reasons

| Decision | Reason from the game |
|---|---|
| Pixel art at 16 px per tile, drawn at 3x with nearest-neighbour scaling | One scale keeps the world, the UI and the text on the same grid. |
| Palette of 16 colours taken from the islands: deep sea, shallow sea, foam, sand, dry sand, palm green, jungle green, bark, driftwood, rope, sailcloth, rock, iron, sunset orange, coral, night ink | A small palette makes every screen read as the same place. Nothing outside it. |
| UI panels are driftwood planks with rope lashing; buttons are painted boards | The player builds a boat from these materials, so the UI is made of them too. |
| One pixel font, Pixelify Sans (OFL), for all text; numbers are tabular | Text sits on the same pixel grid as the art. |
| RLO amounts are always shown with a coin glyph and the word "devnet" near any wallet action | RLO is a devnet test token with no value; the player must never wonder whether it is real money. |
| Motion is the sea: waves loop, palms sway, the day turns to night. UI moves only when it reports a change (an item gained, a stat dropping) | Ambient loops belong to the world, not to the interface. |
| Every stat bar pairs colour with an icon and a number | Readable on a compressed screen share, and not reliant on colour alone. |

## Allowed patterns

- Looping water, foam and palm animations: they are the ocean and the trees, not decoration.
- The day/night tint and the sunset on the title screen: the survival clock is a game mechanic.
- Pixel drop shadows under panels: they belong to the pixel-art style named above.

## Not allowed

Gradients that are not part of the pixel palette, glass blur, glow, blobs, emoji, serif display
type, em dashes in copy, invented figures (every number comes from the game or the chain), and any
wording that suggests RLO has monetary value.
