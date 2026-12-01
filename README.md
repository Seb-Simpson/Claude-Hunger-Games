# The Hunger Games: a Panem survival story

A personal, non-commercial fan game built with three.js and played in the browser.

## Play

```bash
npm install
npm run dev        # then open http://localhost:5173
```

- `?q=low` runs at lower quality (fewer people, no ambient occlusion) for weaker machines.
- `?scene=signin` (or `road`, `pen`, `reaping`, `walk`, `partner`, `hall`) jumps straight to a Chapter I scene, for testing.
- `?chapter=2` starts at Chapter II; add `&scene=compartment` (or `dinner`, `recaps`, `nightTalk`, `arrival`) to jump within it.

**Controls:** WASD to move · Shift to jog · mouse to look (click to lock the pointer) · E to interact · Space or click to advance dialogue · 1–3 to pick choices · Esc to pause (music and sound volume are there) · F frame counter · **B to note anything that looks wrong** (Esc → Download playtest notes to send them).

- `?chapter=3` starts at Chapter III (`&scene=parade` or `apartment` to jump within it); `?chapter=4` starts at Chapter IV (`&scene=hall`, `evening`, `day2`, `session` or `scores`); `?sandbox` opens the combat test room (T for its test panel, including *Fill the hall*).

**In training (Chapter IV):** E at a station to take its test · right mouse to aim, left to throw or shoot · Space to climb onto the next ledge or branch · C to crouch · A/D in rhythm for the bow drill · H for the full controls card.

## What's here

- **Chapter I: The Reaping** (vertical slice). Morning at home in the Seam, the walk to the square with your family, sign-in, the age pens, the televised drawing, the forced walk to the stage, your district partner's reaping, and the goodbyes in the Justice Building.
- **Chapter III: The Capitol.** The Remake Centre, the Tribute Parade down the City Circle, and the twelfth floor of the Training Center.
- **Chapter IV: Training.** Breakfast and the mentor's rules; two days in the training hall with twenty-two other tributes really training around you and ten playable stations; an evening on floor 12; the private session with the Gamemakers; your score on Caesar Flickerman's broadcast.
- **Chapter II: The Journey.** The District 12 station and its camera crews, the tribute train (sleeper, dining and observation cars, with the landscape rushing past), dinner with your mentor, the reaping recaps on the screen (your first look at the other tributes), a night conversation with Tam, the tunnel, and the arrival in the Capitol.
- `docs/DESIGN.md`: the design bible (feel, scene logic checklist, campaign, arena, build order).
- `src/engine`: renderer and post-processing, people assembled from body, outfit and hair, the cutscene director, audio, collision, and the player controller.
- `src/world/district12.js`: District 12, laid out by the Logic Pass.
- `src/world/train.js`, `src/world/capitol.js`: the tribute train and the Capitol.
- `src/story/chapter1.js`, `src/story/chapter2.js`: the chapter scripts.
- `src/story/chapter3.js`, `src/story/chapter4.js`: Chapter III (Remake Centre, Tribute Parade, Training Center) and Chapter IV (Training).
- `src/world/gym.js`, `src/story/tributes.js`, `src/story/stations.js`: the training hall (shared with the combat test room, `src/story/sandbox.js`), the twenty-four and what they do there, and the station tests.
- `src/engine/audit.js`, `src/engine/qa.js`, `tools/qa/`: the quality checks, photo tour and labs (see `docs/QUALITY.md`).
- `src/engine/furniture.js`: sitting people on real seats, collision from a prop's own shape, resting props on surfaces.
- `tools/blender/`: every modelled asset, rebuilt from source with `blender-venv/bin/python tools/blender/<file>.py [name]`.
- `tools/`: asset download scripts (Poly Haven, Quaternius, the soundfont).

## Asset credits

- Characters, outfits, hair and animations (CC0): Quaternius (Universal Base Characters, Modular Character Outfits, Universal Animation Library 1 and 2).
- Textures, sky lighting and props (CC0): Poly Haven.
- Instrument samples for the score: the FluidR3 General MIDI SoundFont by Frank Wen (CC BY 3.0), as rendered by Benjamin Gleitzman (midi-js-soundfonts). The music itself is original.
