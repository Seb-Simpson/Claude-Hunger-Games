# Quality: how we find errors, and the bar we hold

A scene isn't done when it runs. It's done when it holds up from where a player actually stands, up close, and every
object in it has a reason to be there. This file is the procedure. `docs/DESIGN.md` (section 2, the Logic Pass) is
the reasoning behind each scene; this is how we check it was carried out.

## 1. Before building anything: the set note

Every set gets a short note before it's built. Answer all four. If one can't be answered, the set isn't ready.

| Question | Example (Training Center, floor 12) |
|---|---|
| **What is it, and where is it in the world?** | The District 12 floor at the top of the Training Center tower, 45 m above the street; reached by lift. |
| **What does the player do here?** | Arrive by lift, look round, talk to Tam and the mentor, watch the parade on the recap, sit down to dinner, make two choices. |
| **What should it make them feel, and what does that?** | Overfed luxury and being watched: the glass wall over the lit city, too much food, a screen showing you to yourself. |
| **What bounds it, and what's on the other side of every opening?** | Glass wall (ledge, then the drop); side walls; back doorway → corridor with three closed bedroom doors; lift doors → lift car. Nothing opens onto nothing. |

Then build to the note, and check against it.

Current notes:

| Set | Where / reached by | Player does | Bounds and openings |
|---|---|---|---|
| Home (Seam) | end of the Seam road, door faces the road | wakes, talks to Wren, changes into the dress on the bed, leaves with family | four walls, one door (linings, stops, swings in, closes behind); the Seam beyond is closed in by the district fence |
| The square | centre of District 12, the Seam road enters from the south | signs in, stands in the pen, walks to the stage when called | shops and the Justice Building; Peacekeepers hold the stage steps until you're called |
| Goodbye room | inside the Justice Building, entered from its corridor | three minutes with each visitor | four walls; the door to the corridor is opened and shut by a Peacekeeper |
| Tribute train | three cars: sleeper, dining, observation | explore the suite, dinner, recaps, a night talk | car walls and end doors; vestibules between cars |
| Remake Centre | a private prep suite in the Remake Centre | sit in the chair while the prep team works; choose a costume with the stylist | walls, a door to a lit corridor |
| City Circle | the Capitol's parade avenue, ending at the President's mansion | ride the chariot; choose how to face the crowd | grandstands both sides with townhouses visible behind their arcades; the mansion closes the far end |
| Training Center floor 12 | see the example above | see above | see above |
| Training Center gym | the lowest floor of the tower, straight down in the lift | trains at ten stations; watches and is watched; the private session | concrete walls on four sides; the south opening → the lift lobby; the balcony stairs behind doors |
| Lift lobby | between the lifts and the gym | arrives each morning; waits to be called for the private session | the gym's wall in front; solid walls on three sides; two lifts, closed cars behind gold doors |
| Caesar's studio | only ever seen on the feed (on the floor 12 wall screen) | watches the scores read out | a backdrop and a desk, framed by the feed camera; nothing else is ever in shot |

## 2. While building: helpers that make the right thing the easy thing

Never position by hand what can be measured.

| Need | Use | Not |
|---|---|---|
| someone sitting | `sitNear(actor, scene, x, z)` / `sitOn(actor, chair)` (src/engine/furniture.js): reads the seat height, centre and facing from the model | setting a position and playing `sit` |
| a camera on someone | `d.shot({ ...d.on(actor, { dist, side, height }) })`: follows them wherever the scene put them | typed coordinates for a person who can move or sit |
| an ornament on furniture | `restOn(obj, root)`: drops it onto whatever surface is under it | `{ on: R.y + 0.82 }` |
| furniture you can't walk through | `solidFor(world, obj)`: collision from the model's own footprint | a guessed `S(x, z, 0.6, 0.6)` |
| a door | `game.door(leaf, { at, inside, width, height })`: swings the right way, eases, closes behind people, blocks while shut, registered for the audit | rotating a leaf by hand |
| cloth (bedding, a dress, a quilt) | Blender cloth simulation (`_sim` in tools/blender/d12_props.py) with `fabric:` materials; the build stops if a cloth slides off its support | a flat sheet with a texture |
| fire | `flameCape` / `flameMaterial` (src/engine/fire.js) | particles alone |

## 3. After building: three checks, every time

### 3a. The measured audit: `tools/qa/tour.cjs`

```bash
npm run dev                                  # in one terminal
node tools/qa/tour.cjs out ch1:home ch3:apartment     # any scenes; --closeups=0 for checks only
```

The tour plays each scene unattended (an autopilot takes the first choice, walks to what can be used, steps into
triggers) and, whenever the player has control, runs every check in `src/engine/audit.js` and `src/engine/qa.js`:

| Check | Fails when |
|---|---|
| seated people | buttocks more than 3.5 cm above the seat, more than 8 cm into it, or no seat at all |
| feet | a standing or seated person's feet more than 4.5 cm above or 5 cm into the floor |
| inside / overlap | someone standing inside furniture, or two people inside each other |
| props | anything placed more than 2.5 cm above its support or 6 cm into it |
| walk: missing collision | the player can walk into visible scenery (a wall, a house, a table) |
| walk: void | there is walkable space with no floor under it |
| walk: leak | the walkable area runs past the check radius (a room that isn't closed) |
| screens | a screen that should show the live feed doesn't, or the feed is black |
| doors | a door leaf leaves more than 1 cm down its sides or 1.5 cm over its top |
| framing | someone speaks while off screen or hidden behind something (unless the line is marked `offscreen`) |
| shots, routes | a cutscene camera looking through a wall; someone sent where they can't walk |

Run tours against a frozen copy for long sessions so editing doesn't reload the test pages:
`tools/qa/snapshot.sh /tmp/snap && (cd /tmp/snap && npx vite --port 5174)`, then `BASE=http://localhost:5174/`.

### 3b. The photo tour (same command)

Each scene writes `out/<scene>/index.html`: every camera shot as the player sees it, and at every point of
player control a close-up of each face, each seated person side-on at hip height, each door from both sides,
each thing to use, and a look round at eye height. Read it against this list:

- contact: feet on floors, people on seats, props on surfaces, hands on what they hold
- gaps: light round doors, seams between walls, holes into nothing
- scale: chairs, doors, steps and tables the size a person needs
- emptiness: does the space look lived in and purposeful, or like a prototype?
- logic: does everything visible have a reason (set note), and does the narration match what's on screen?
- "would I show this to a friend?" If not, it isn't done.

### 3c. Focused labs for the hard parts

| Lab | Run | Shows |
|---|---|---|
| rig lab | `node tools/qa/riglab.cjs out` | arms and hands on any clip or gesture, with elbow bend and forearm twist measured (a twist over ~30° is a candy-wrapper elbow) |
| seat lab | `node tools/qa/seatlab.cjs out` | every library seat with a person on it, side-on, and the gap measured |
| music lab | tools/lab/musiclab.html (`__lab.measure('anthem', 12)`) | loudness per second, peak and clipping for each piece |
| asset lab | tools/lab/assetlab.html?a=name | one built asset under the game's lighting |
| probe | `node tools/qa/probe.cjs ch3:parade out steps.json` | any moment of any scene, scripted: advance, log values, shoot from any camera (Chapter IV's station tests can be played by script: put the player at a station, press interact, then drive the inputs) |
| combat test room | `?sandbox`, T → *Fill the hall* | all twenty-two tributes at their drills, for checking the hall at full load |

The tour's autopilot plays action scenes too (Chapter IV): it uses each station once before any twice, and with `?qa`
the station tests run on a short clock so a tour gets through a whole training day.

## 4. Playtesting: notes from the player

In the game, press **B** at anything that looks wrong: the game freezes on that frame, you type a few words, and the
note keeps a picture with the scene, objective, your position, the camera and the frame rate. **Esc → Download
playtest notes** saves them all as one PDF (a page per note: picture, words and every number; attach it anywhere,
including a chat) and an .html copy. `node tools/qa/notes.cjs notes.html out --reshoot` lists them and re-shoots each
from the same camera in the current build, so every note can be checked off with a before and after.

## 5. Rules learned the hard way

- A wide shot proves nothing. Judge from where the player stands.
- Measure, don't eyeball: if a number can say it (a gap, a twist, a height), the audit says it.
- Hand-typed coordinates rot: anything that depends on where a person or object is should be computed from it.
- Library assets need checking before use: a bed frame may come without a mattress, outfits may come with gloves.
- When a fix goes in, the check that would have caught it goes in too.
- An animation authored in place (a climb, a mantle) has no path of its own: measure the path from the clip (which hand
  or foot is on something, and keep it there) and drive the body along that, timed by the clip itself.
- A camera told to look at someone who is about to turn will be looking at their back: turn them first, then frame.
