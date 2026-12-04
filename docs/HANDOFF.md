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

## Playtest 2 (full play, 77 notes: `hunger-games-notes-2026-12-01-17-19.html`)

Fixed already (Claude): people vanishing indoors (notes 1, 16, 60, 63, 67, 76: interior culling no longer touches
people). Claude may run out of budget: **everything below is open to whoever picks it up**, the engine files
included. Group by group, highest impact first. Note numbers refer to that file (its pictures show each spot).

**A. Broken controls and feel (play-breaking)**
- 2, 71 Mouse lock still doesn't engage for the player (src/engine/input.js `lock()`, main.js `wantLock`; Chrome
  needs `requestPointerLock` inside a user gesture: check the capture-phase mousedown handler really runs on their
  machine; consider `{ unadjustedMovement: true }` fallback and a visible error).
- 70 The player drifts backwards with no key pressed (action mode): look for a stuck key in `input.down` (keyup
  lost on blur/pointer-lock change: clear `down` on `blur` and `pointerlockchange`), or residual `ctl.vel`.
- 74 Movement and fighting wait for each animation to finish: let a jump interrupt a run, a sprint into a ledge
  vault without stopping, attacks cancel into a roll/block (src/engine/combat.js `ActionController`, `Fighter`).
- 73, 77 Archery and throwing in the private session: one target doesn't register hits (check `gym.targets` keys
  `butt12`/`butt20`/`board0`/`board1` and that session scoring reads them); bullseyes weren't rewarded; it's far too
  easy: make the reticle not aim-compensated (arrows drop with distance and draw power: aim above at range, a max
  range), and make it obvious where each station is used (stand markers on the floor, the prompt at the rack itself).
- 75 Frozen on the scores screen replaying a clip; 74 a constant train sound in Chapter IV (an audio bed left on from
  Chapter II: `audio.setBeds` / `audio.music.train` must stop when leaving the train).
- 3 Big lag spike leaving the house (shader compile or the crowd spawning on first view: pre-compile, spread spawning).
- 47 The parade's TV feed is laggy (render the feed less often or smaller).

**B. Camera and staging**
- 8 something blocking the shot; 9 the escort isn't in shot when she reads Tam's name; 21, 22, 24 station camera
  angles (frame the train when the narration describes it); 32 a shot zoomed into a head; 26 camera through the
  train wall; 57 candles blocking the view (and too many candles).
- 10 the handshake doesn't touch (hand IK to each other's hand); 48 hands not holding the chariot rail.
- 12, 23 people walking in perfect unison (stagger starts, vary speed); 31 cut from the compartment straight to
  everyone seated (show the walk or a transition); 29, 54 people just standing: give them something to do (sit, look
  out, work); 56 Capitol servants (Avoxes: silent, in white) serving dinner; 62 the Gamemakers should eat, chat and
  only sometimes watch.
- 33, 64, 68, 69 necks and heads twisted (look-at limits in actor.js `#lookAt`; check crowd far bodies too); 20 legs
  twisted on a man at the station; 40 hair broken; 46 see-through gaps in a body (parade).

**C. Sound and music**
- 6, 11 no music during the walk to the stage; the partner reaping music feels jolly/mystical: should be sparse,
  tense, low (src/engine/music.js); 45 two music tracks overlapping at the parade.

**D. Sets that look poor (most of the list)**
- District 12: 4 odd assets and placement on the road; 5 a building blocking a street (a street must lead somewhere
  or be closed logically); 7 Peacekeeper uniforms render in different whites (one material); 13 the Justice
  Building floor too shiny and flat; 14 a painting that's just shapes; 15, 17 goodbye room textures plastic (fireplace,
  walls, carpet, lamps) and a poor lamp and walkway.
- Station and train: 18 black at the start; 19 the station scene; 25, 28 compartment clipping, panelling and
  curtains fake, couch clipping; 27 terrain from the train too basic; 29 the bed; 30 a hole in the ceiling; 34 a hand
  through the table, ugly tablecloth; 35 someone walking through the table; 36, 37 no district lights at night, a chair
  through the table, houses as plain boxes; 38 the observation car can't be walked and looks geometric; 39 a bright
  light at the back that lights nothing; 41 the tunnel doesn't read as a tunnel; 42 the Capitol reveal is
  underwhelming (needs scale, light, detail); 43 the water doesn't read as water.
- Capitol: 44 the Remake Centre's first shot; 45 the Capitol backdrop; 49 the stands feel empty and calm, the chariot
  looks poor; 50 the rail and buildings untextured; 51, 61 gaps round the lift doors; 52 the apartment TV only shows
  District 12 (show all districts' chariots); 53 the apartment isn't part of the city (more city around it, the street
  far below); 55, 60 doors untextured and geometric; 58 an empty seat at breakfast (whose?); 59 the TV shows the same
  thing every day (show the training coverage, the scores).
- Training: 65 the plants station's specimens spill outside its tray; 66 the fire isn't in the pit; 72 poorly made
  assets; 76 the city outside floor 12 at night needs lights and life.

## Earlier: Claude was doing (now open too)

- Notes 9, 10, 13, 16 (fps), 22, 25, 26: the crash and frame rate in District 12 (141 animated people and ~3,000 draw
  calls looking at the square), people walking about at random, family and Peacekeepers teleporting (8, 25),
  heads snapping (20), eyes following you on the walk to the stage (23), "random people not in the sections" (13).

## The five notes that needed their photos (extracted to `docs/playtest-2/`)

| Note | Photo | What it shows | Still open? |
|---|---|---|---|
| 8 | `note-08.jpg` | ch1:walk, the shot "You look into the lens until the operator looks away first": a dark camera/floodlight housing fills the top-left of the frame. Move that shot's camera clear of the camera platform (or hide the housing for that shot). | open |
| 20 | `note-20.jpg` | ch2:station: a man kneeling on the platform behind the escort with his legs twisted through each other (the kneeling clip on a crowd body). Give him a standing task or fix the pose. | open |
| 40 | `note-40.jpg` | ch2:nightTalk: Tam's hair has a hole at the crown (the back of the head shows through the hair mesh). | open |
| 46 | `note-46.jpg` | ch3:parade, on the chariot: see-through gaps where the male tribute's arms and outfit meet the body. | open |
| 72 | `note-72.jpg` | ch4:session at the climbing tower: plain blue blocks and dark wall (still worth dressing), and a "12" number patch showing through the wall: the patch was drawn with a depth offset. | patch fixed (Claude); dressing open |
