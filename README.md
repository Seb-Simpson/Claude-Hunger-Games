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

**Controls:** WASD to move · Shift to jog · mouse to look (click to lock the pointer) · E to interact · Space or click to advance dialogue · 1–3 to pick choices · Esc to pause.

## What's here

- **Chapter I: The Reaping** (vertical slice). Morning at home in the Seam, the walk to the square with your family, sign-in, the age pens, the televised drawing, the forced walk to the stage, your district partner's reaping, and the goodbyes in the Justice Building.
- **Chapter II: The Journey.** The District 12 station and its camera crews, the tribute train (sleeper, dining and observation cars, with the landscape rushing past), dinner with your mentor, the reaping recaps on the screen (your first look at the other tributes), a night conversation with Tam, the tunnel, and the arrival in the Capitol.
- `docs/DESIGN.md`: the design bible (feel, scene logic checklist, campaign, arena, build order).
- `src/engine`: renderer and post-processing, people assembled from body, outfit and hair, the cutscene director, audio, collision, and the player controller.
- `src/world/district12.js`: District 12, laid out by the Logic Pass.
- `src/world/train.js`, `src/world/capitol.js`: the tribute train and the Capitol.
- `src/story/chapter1.js`, `src/story/chapter2.js`: the chapter scripts.
- `tools/`: asset download scripts.

## Asset credits (all CC0)

- Characters, outfits, hair and animations: Quaternius (Universal Base Characters, Modular Character Outfits, Universal Animation Library 1 and 2).
- Textures, sky lighting and props: Poly Haven.
