# Handoff: working on this game alongside Claude

For another coding agent (e.g. Codex) picking up tasks while Claude works on others. Read this, then `docs/QUALITY.md`
(the quality bar and the tools) and `docs/DESIGN.md` §2 (the Logic Pass). Every task below comes from the player's
playtest notes (`B` key → PDF): the note number is given so the before/after can be checked.

## Ground rules

- **Branch:** start from `claude/serene-fermi-bfpxnz` and work on your own branch (e.g. `codex/d12-notes`). Small
  commits, one note per commit where possible. Don't force-push anything you didn't create.
- **Don't touch** (Claude is changing these for performance): `src/engine/merge.js`, `src/engine/people.js`,
  `src/engine/crowd.js`, `src/engine/renderer.js`, `src/engine/lightpool.js`, the `follow`/crowd-walking code in
  `src/game.js`, and how District 12's people are spawned in `src/world/district12.js` / `src/story/chapter1.js`.
  Lines of dialogue, props, signs and set dressing in those files are fine.
- **Names:** canon names only for Capitol figures (President Snow, Caesar Flickerman, Seneca Crane, Atala, Claudius
  Templesmith). Everyone from the districts, every tribute and the player's family are original (the sister is Wren,
  the partner is Tam). Never Katniss, Prim, Peeta, Haymitch, Effie, Rue, Cato…
- **The bar:** "if you can't do it properly, don't do it." Narration must match what's on screen. Every object needs a
  reason to be where it is. Judge from where the player stands, up close (`docs/QUALITY.md` §3b).
- **No model identifiers** in commits or code. Asset licences: only CC0 (Poly Haven, Quaternius) or self-made.

## How to run and check

```bash
npm install && npm run dev                              # http://localhost:5173 (?q=low for the player's machine)
node tools/qa/tour.cjs out ch1:home ch1:signin          # plays scenes unattended: audit + photo contact sheets
node tools/qa/probe.cjs ch1:signin out steps.json       # any moment, scripted; shoot from any camera
blender-venv/bin/python tools/blender/d12_buildings.py shop_a   # rebuild a modelled asset (writes public/assets/models/built)
```
URL jumps: `?scene=home|road|signin|pen|reaping|walk|partner|hall`, `?chapter=2..4&scene=…`. The tour writes
`out/<scene>/index.html` and `sheet.png`; read every frame against the note. A fix isn't done until the photo shows it.

## Tasks for you (self-contained)

| # | Note | Where | What "done" looks like |
|---|---|---|---|
| 1 | 11 | `tools/blender/d12_buildings.py` / `d12_extra.py` (shops), placement in `src/world/district12.js` | Shop signs on the square are proper hanging/fascia signs on brackets, nothing clipping a post; the shop fronts read as real coal-town shops (window, door, step, awning), each a little different. Check all shops on the perimeter. |
| 2 | 12, 14 | flags/bunting/pennants in `src/world/district12.js` (+ `pennant` in tools/blender) | No flag floats: every flag hangs from a pole, a line or a building fixing. Nothing passes through the screens. |
| 3 | 17 | the registration table sign (sign-in, `src/world/district12.js` / `chapter1.js`) | The sign stands on the table or a stand, doesn't float, and doesn't hide the asset behind it. |
| 4 | 5, 6 | the home interior (`tools/blender/seam_house.py` / `d12_props.py`, props in `chapter1.js`) | Curtain hangs from a real rod on brackets at the window head, cloth reaching the sill; no "geometric" rod. Shelf no longer clips the window frame (move the shelf or the window). |
| 5 | 16 | District 12 ground material (`src/world/district12.js` / `landscape.js`) | No visible tiling: break the pattern with a large-scale variation (macro noise, dirt/coal-dust blending, a second texture at a different scale, worn paths). |
| 6 | 15 | treeline/background trees (`landscape.js`) | Distant trees are lit and fogged like the rest of the world (match the sky/fog colour and the sun direction). |
| 7 | 18, 21 | `src/story/chapter1.js`, `src/engine/audio.js` | A cough is heard at "Someone coughs" (synthesised like the other sfx). No music under the drawing at "ladies first". |
| 8 | 19 | the stage (`chapter1.js`) | The mayor stands centred behind the microphone, mic at mouth height. |
| 9 | 4, 7 | `chapter1.js` home scene shots | Wren is in frame when she speaks (use `d.on(wren, {clear: true})`); the mother's hand reaches the ear in the "strand behind your ear" gesture (gesture target in `actor.js` `gesture()` — adjust the target, don't rewrite the IK). |
| 10 | 24 | footsteps (`src/engine/player.js` `onStep`) | Step sounds land when a foot plants (drive from the walk clip's phase, two steps per cycle), not on a timer. |

## Claude is doing (don't duplicate)

- Notes 9, 10, 13, 16 (fps), 22, 25, 26: the crash and frame rate in District 12 (141 animated people and ~3,000 draw
  calls looking at the square), people walking about at random, family and Peacekeepers teleporting (8, 25),
  heads snapping (20), eyes following you on the walk to the stage (23), "random people not in the sections" (13).
