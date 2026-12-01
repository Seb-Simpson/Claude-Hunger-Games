# The Hunger Games — Design Bible

Personal, non-commercial fan game. Built in three.js, played in the browser.
This document is the source of truth. Every scene and feature is checked against it before it is built.

---

## 1. The feeling

**A small, quiet life swallowed by something enormous.**

The emotional arc, in order:

| Act | Feeling | Sensory language |
|---|---|---|
| District 12 | Dread inside the familiar | Muted colour, coal haze, low sound, wood and brick, small spaces, analog |
| The Reaping | Powerlessness | Total silence, then one amplified voice; control taken away |
| The Train | Disorientation, unreal luxury | Velvet, food you've never seen, the world sliding past too fast |
| The Capitol | Spectacle, scale shock | Saturated colour, glass, impossible heights, crowds that cheer *at* you |
| Training / Scores / Interview | Performance anxiety | Being watched, judged, ranked on television |
| The Launch | The calm before | A narrow tube, rising light, then the arena and silence |
| The Arena | Survival, then horror, then grief | Nature that is beautiful and hostile; cannons; faces in the sky |

**Two camera languages** (this sits at the centre of the cutscene design):
- **Capitol Broadcast:** public moments are television. Staged wide shots, slow push-ins, lower-thirds, the seal, the anthem. Used for the reaping draw, the train arrival, the chariots, the scores, the interview and the nightly fallen.
- **Through Your Eyes:** private moments are intimate. Close, handheld, shallow focus, sound muffled when overwhelmed, heartbeat. Used for the queue, the stairs, the goodbye, the train window, the tube, the first night alone.

The contrast between "how Panem sees you" and "how you feel" is the Hunger Games.

The film's own sound team worked from one question: *"What would Katniss be experiencing?"* We use the same question.

---

## 2. The Logic Pass (mandatory for every scene)

Before building or changing any scene, answer all of these in the scene's spec. If any answer is "it doesn't", the scene isn't ready.

1. **Where am I, and how did I physically get here?** No teleport without an explaining transition (cutscene, fade with a sound bridge, or a walk).
2. **Why am I here, right now?** What is the in-world reason this person is doing this?
3. **Who else is here, and what would they realistically be doing?** Staff work. Guards guard. Crowds watch. Family waits. Nobody stands in empty space.
4. **What is the layout logic?** Where would the desk, stage, queue, doors and seats actually be? Paths, sightlines, barriers, signage that makes sense.
5. **How much control does the player have?** Free / guided (a narrow path, a hand on the shoulder) / taken (cutscene). Losing control is a tool; use it deliberately.
6. **What should the player feel, and what makes them feel it?** Name the sound, light, scale, camera and silence choices.
7. **What connects this scene to the next?** Every exit has a transition and an emotional handoff.
8. **What carries forward?** Which choices, items or relationships affect later scenes?
9. **Polish sweep:** no clipping, no floating props, closed walls, lit interiors, every object grounded with contact shadow or AO.
10. **Physical truth of objects:** props rest *on* real surfaces and inside their edges (measure the model, don't guess a height). Parts of one construction never overlap: walls, posts, trims, drapes each get their own space.
11. **Materials read as what they are:** glass must be visibly glass (tint, reflection, smudges) and still clear to look through; polished wood must look polished; nothing defaults to a flat colour.
12. **Scale of response matches the importance of the event:** the most-watched broadcast in Panem draws hundreds to a platform, a gallery, signs and noise, not a dozen people. Crowds, cameras and decoration scale with what is at stake.
13. **Contrast is the story:** every location after District 12 should be visibly richer, louder and more crowded than the one before, so the player feels the change without being told.

Examples are illustrative, not specs. Apply the *reasoning* everywhere.

---

## 3. Atmosphere without "everyone walking around"

Stillness is correct for District 12 on reaping day. It needs to be *alive* stillness:

- **Micro-life:** weight shifts, a mother re-tying a child's ribbon, a boy staring at his shoes, a hand on a shoulder, someone crying silently. Idle animations with variety, not motion paths.
- **Environmental motion:** chimney smoke, coal dust in sunbeams, laundry and bunting stirring, a flickering bulb, birds lifting off the Hall of Justice roof, a stray dog.
- **Sound layering:** a distant wind bed, gravel underfoot, the PA's electrical hum, Peacekeeper boots on cobbles, a mine whistle, a baby somewhere. Then **removal**: the draw happens in near-silence.
- **Light:** low dawn sun through haze, volumetric shafts, warm windows against cold shadow. Lighting carries the mood more than geometry does.
- **Framing:** low camera heights in the Capitol, so buildings loom. Tight spaces in 12, so the square opening up is a release.
- **Pacing:** tension needs quiet stretches. Not every moment needs an interaction.
- **Environmental storytelling:** a boarded-up house, a tessera ledger, a memorial board of past tributes, the Hob's shutters closed today.

---

## 4. Campaign structure (pre-arena)

Each scene goes through the Logic Pass. Cutscenes are **in-engine** (real characters, real animation, real camera work), never a camera pointed at a static NPC.

### Chapter I — The Reaping
1. **Morning in the Seam** (free). Wake, dress in your mother's old clothes. The house is small; your family is quiet. Optional: the fence to the woods, which is off-limits today. *Introduces movement and atmosphere, and plants home.*
2. **Walk to the square** (guided). Families stream the same way; Peacekeepers line the route.
3. **Sign-in** (guided). Blood-prick registration at a table. Then you're directed into your **age pen** (roped sections by age and sex, oldest at the front, families held back at the edges). You stand *with* the others.
4. **The broadcast** (cutscene, Broadcast language). The mayor's history of Panem, the escort, the glass balls. Silence. Your name.
5. **The walk** (control taken or narrowed). The crowd parts. A Peacekeeper's hand. You can only walk forward and up the stairs. Sound muffles.
6. **The partner** (cutscene). Mara's name is drawn; she climbs up. You shake hands for the cameras.
7. **The Hall of Justice goodbyes** (Your Eyes). A room with velvet chairs. Family, then a friend. Choices here: the token, a promise.
8. **To the station** (cutscene). Cameras, the train door closing.

### Chapter II — The Journey
1. **The train interior** (free, a real carriage layout): compartments, dining car, observation car. Speed outside: landscape, tunnels, other districts' lights.
2. **The mentor at dinner** (dialogue scene, with characters seated and animated).
3. **Night on the train**: watch the reaping recaps on TV and see your competitors for the first time. *This is the moment to show the other tributes.*
4. **Arrival in the Capitol** (cutscene, the scale shock): the mountain tunnel, then the city bursting into view, crowds on the platform pressed against the glass.

### Names (house rule)
- Capitol figures who appear at every Games keep their canon names: **Caesar Flickerman** (interviews), **President Snow**,
  **Claudius Templesmith** (announcer), **Seneca Crane** (Head Gamemaker), **Atala** (head trainer). Their looks follow the books in our art style
  (no actor likenesses) and every line is written for this game, never quoted from the films.
- The player's own district team and every tribute are original (Lia Hollis, Tam, Corwin Ashby, Livia Sheen, Orrin Vale,
  Varro of District 2...): this is a different year's Games, not Katniss's story.

### Chapter III — The Capitol
1. **The Remake Center** (short): the prep team, mirror, the stylist.
2. **The opening ceremonies** (cutscene and light interaction): the chariot ride down the avenue, the roar of the crowd, the president's address.
3. **The Training Center tower** (hub, free): your floor (12), the dining room, your room, the roof at night. This is where you live between days.

### Chapter IV — Training
- **Three training days.** Each day you have time for roughly 3–5 stations out of about 16.
- **Stations are real mini-games**, each teaching an arena skill that persists:

| Station | Mini-game | Arena unlock |
|---|---|---|
| Archery | Draw, hold, release; wind and distance | Bow accuracy, draw speed |
| Knives | Throwing arc and timing | Throwing knives |
| Swords | Attack, parry, and reading an opponent's wind-up | Melee combos, parry window |
| Spears | Thrust and throw | Spear reach |
| Axes / maces | Heavy timing | Heavy weapons |
| Hand-to-hand | Grapple and escape | Unarmed escapes, disarm |
| Edible plants | Identify safe and poisonous (nightlock-style) under a timer | Safe-food identification in the arena |
| Fire-starting | Friction or flint sequence, wind cover | Faster fires, less smoke |
| Shelter | Place frame, cover and insulation | Better shelters (warmth, concealment) |
| Snares | Set the trigger | Passive food traps |
| Knots and rope | Pattern tying | Rope crafting, traps |
| Camouflage | Match the paint to a backdrop | Hiding effectiveness |
| Climbing | Grip and stamina route | Tree climbing and sleeping in trees |
| Water | Find and purify | Fewer illness risks |
| First aid | Treat a wound sequence | Better healing |
| Swimming / weights | Stamina tests | Endurance |

- **Social layer:** other tributes watch you. The Careers notice skill. A younger tribute shadows you, a possible ally. Your mentor's advice: *hide your best skill until the private session.*
- **The private session** with the Gamemakers: 15 minutes in an empty gym, Gamemakers on a balcony, bored and eating. You choose what to show.
- **Scores on television** (Broadcast cutscene): everyone, 1–12, watched from the tower lounge with your team's reactions.

**As built (Update 6).** Three days compressed to two playable days and the private session:
- *Morning* on floor 12: the mentor's two rules (learn what you can't do; hide what you can) and a choice of where to start.
- *Day one*: down in the lift to the lobby, the twenty-four gathered, Atala's rules, then the hall. Ten stations, each a short
  playable test with a score out of 10 (`src/story/stations.js`): throwing knives, spears, archery (the real weapons), the
  training tree against the clock, the agility lane, a spring snare set step by step at the demo rig, the edible-plants
  counter (four trays, four questions, the answers on its screen), a bow drill sawn in rhythm until the pit catches,
  camouflage (lie up while the trainer walks the edge of the bed), and sparring with Atala. At the station matching your
  skill you choose to show it or hold it back. Cassia's three knives in the gold; Linnet already at the top of the tree.
- *Evening*: what you showed, Tam's invitation from the Careers (your answer decides whether he takes it), who's worth having.
- *Day two*: Tam with the Careers (or not), Linnet's deer knot, Ivy's notes on the Gamemakers and the lift, Thane, and Varro
  knocking Linnet down at the snares (help her, or don't).
- *The private session*: waiting in the lobby in district order; ninety seconds alone in the hall, every station live, the
  Gamemakers' attention falling unless you hold it. If they've stopped watching you can make them look. The score (1–12)
  comes from what they saw, whether you surprised them (a skill held back until now), and whether they'll remember you.
- *Scores*: Caesar Flickerman reads them on the wall screen (a live feed of his studio); the room reacts to yours.
- The other tributes are really training the whole time (`src/story/tributes.js`): knife work that rocks the dummies,
  knives and spears that fly and stick and get collected, kneeling at the fire and the snares, laps of the hall.

### Chapter V — The Interview
- Backstage holding area (logical layout: the tributes wait in order). The stage, the audience in rising tiers, cameras on cranes. Caesar is animated and actually interviews you. Then you watch the other tributes' highlights.

### Chapter VI — The Launch
- Dawn hovercraft (tracker injection), the launch room under the arena, your stylist, the plate. The **glass tube rises**: darkness, a slit of light, the light grows, the arena opens around you. Sixty seconds on the plate. Stepping off early is death.

---

## 5. The Arena: a survival game, not a brawl

### Map
- Large (aim for 1.5–2 km across), with real biomes: the Cornucopia plain, dense forest, hills, cliffs, caves, a lake, a river, marsh, rock fields. Height and sightlines matter.
- Built from a heightmap with procedural scattering (trees, rocks, grass) and hand-placed points of interest.

### Day and night (time compressed: about 1 in-game day = 10–15 minutes)
- **Day:** travel, forage, hunt, avoid others.
- **Dusk:** the cannons for the day's dead are already done; you have to find shelter.
- **Night:** the anthem, the seal, and **the faces of the fallen** projected in the sky, in district order. Cold, darkness, sounds in the trees. Fires keep you warm *and* give you away.

### Needs
- **Water** (most urgent: days, not weeks), **food**, **warmth**, **rest**, **injury** (bleeding, burns, infection, poisoning).
- Every need has an in-world solution and a risk (the lake is where everyone goes).

### Stealth and perception
- Visibility (light, movement, camouflage, foliage), noise (running, branches, fire), smoke columns visible at distance.
- AI tributes use the same senses.

### Crafting (small and meaningful, not a crafting spreadsheet)
- Spear (stick + knife), snare, shelter, fire, sling, bandage, water container, torch, simple traps.

### Weapons and combat
- Bow, throwing knives, knife, sword, spear, axe, mace, sling, plus improvised tools.
- Combat reads like a fight: enemy attacks wind up visibly, attacks can be blocked or dodged, hits stop the action for a beat, knockback, stamina, wounds that persist.
- Ranged needs real aim (drop and draw).

### Tributes (AI)
- 23 rivals with district, age, skill set, personality (aggressive, cautious, opportunist, desperate) and their own needs.
- **The Careers' alliance** controls the Cornucopia supplies early, then hunts.
- **Alliances:** approach and offer (a gesture, sharing food) if they haven't seen you as a threat. Trust erodes; betrayal is possible. An ally can be lost.
- AI tributes kill each other off-screen and on-screen; you hear the cannons.

### The Gamemakers (the director system)
- Track "audience interest". When it's boring, or a player hides too long, an event fires: forest fire, mutts, fog, flood, the water source drained.
- The **Feast** is announced to force a final convergence.
- Rule changes are possible (dramatic announcements).

### Sponsors
- **Favor** is earned by being watchable: bravery, cleverness, alliances, sacrifice, your interview persona and training score.
- Gifts are **physical items** in silver parachutes, and they get more expensive as the Games go on: water, broth, medicine, burn salve, a weapon, a sleeping bag, night-vision glasses.
- Your mentor chooses; *the timing is a message.*

### Endings
- Victory, death (with your broadcast recap), and branch endings tied to the relationships you built.

---

## 6. Visual direction

- **Cohesive over realistic.** A grounded, painterly look in the same family as the menu art. Real PBR textures, strong light, colour grading. Never flat shading.
- **Renderer:** physically correct lighting, HDRI environment lighting, AgX tone mapping, soft shadows, AO (GTAO), subtle bloom, fog matched to the sky, film grain and vignette per chapter.
- **Materials:** roughness high for cloth, skin, wood and stone (only metal is shiny), normal maps everywhere, no default materials.
- **Characters:** rigged, skinned, with real animations (idle variants, walk, run, sit, talk, gestures). Hands and faces are where cheapness shows.
- **Colour per act:** 12 is desaturated warm-grey with coal-black. The Capitol is saturated pink, gold and white glass. The arena is natural and beautiful, which makes it worse.

## 7. Sound direction
- Layered beds per location, positional sources, reverb per space.
- Silence is a scored element. Muffling for shock.
- The anthem motif and the cannon are the arena's heartbeat.
- A four-note whistle motif for an ally signal.

---

## 8. Build order

1. **Foundation:** Vite + three.js project, asset pipeline, renderer and post stack, character controller, an animated-character system, a cutscene and camera system, a dialogue system, a save system.
2. **Vertical slice: Chapter I (Reaping Day) to full quality.** Playtest gate with the user.
3. Chapter II (Train + Capitol arrival).
4. Chapters III–IV (Capitol hub, chariots, training stations, private session, scores).
5. Chapters V–VI (interview, launch tube).
6. Arena foundation: terrain, biomes, day/night, needs.
7. Arena AI, combat, weapons, crafting.
8. Gamemakers, sponsors, the fallen in the sky, alliances, endings.
9. Polish passes after each milestone, against the Logic Pass.

## 7. Dressing sheet and logic rules (Update 3)

Every object in a scene is there for a reason a player could guess. Before anything is placed, write the reason.

| Place | What's there | Why |
|---|---|---|
| Home | iron bed with a thin ticking mattress, a pillow and a patchwork quilt, the blue dress laid out on it (collar, buttons, sash; cloth-simulated); curtain drawn back on its wire; stove with a pot; table with jug, bowl, lantern, onion, board, a stool at it; a door with linings and stops, a crack open for the morning air and shut until you're dressed | Morning of the reaping: Mother has laid out the dress; breakfast things are out |
| District edges | the chain-link fence with barbed wire behind the Seam's last yards; Peacekeeper barricades across the alleys and side streets off the square, a guard at each post; the stage steps held until you're called | Why you can't walk off into the hills, and the first thing you'd see if you tried |
| Goodbye room | armchairs either side of a cold fireplace; sofa; rug worn pale from the door; portraits of past mayors and the President; a corridor behind the door | A room the Capitol keeps for show; visitors are walked in from the corridor |
| Sleeper | a made-up berth, luggage rack, writing table with lamp and welcome tray (carafe, glass), a wardrobe of Capitol clothes | Tributes arrive with nothing; the Capitol has already dressed them |
| Dining car | table laid for four (Escort, Mentor, you, Tam); lamb in sauce, orange ice, pomegranates, bread; candelabra; desserts on the window sideboard; decanters by the mentor's seat | Tonight's dinner, exactly as the narration describes it |
| Observation car | sofas facing the broadcast cabinet; drinks trolley; panoramic glass at the rear; door off-centre so the screen doesn't block it | Recaps at nine |

Rules:
1. **Narration must happen.** Any line that describes an action (a hand on the glass, a nod, a hug, setting a glass down) is either performed on screen (clips, the gesture layer, held props) or rewritten.
2. **Choices have reasons.** If the player eats, the scene says why, and the choice says how.
3. **Nothing floats, nothing blocks.** Props are seated on their support; furniture never stands in a doorway; cameras never look through walls.
4. **People route.** NPCs path around walls, ropes and furniture (grid A*); nobody crosses a pen rope.

## 8. Testing

See **docs/QUALITY.md**: set notes before building, the helpers that keep things physically true, the measured
audit and photo tour (`tools/qa/tour.cjs`), the focused labs, and the in-game playtest notes (B).

- `?fast` runs the story without drawing (screenshots render on demand). A full chapter runs in 1–2 minutes.
- `?qa` adds the checks (`__qa.check()` at any moment; `__qa.summary()` for everything found).

| Remake Centre | a 6 x 6 m private prep suite: panelled blush walls, a marble-topped vanity with one wide mirror (a live reflection) ringed with bulbs, glass-shelf niches of towels and products, a wash station with basin and tap, the prep trolley by the chair, the stylist's rail of covered costumes and a folding screen, a sofa under a candy painting, the Capitol feed on the wall, a door out to a lit corridor | the prep team works on you here; the stylist meets you here; every object is something a salon uses |
| City Circle | a 300 m marble avenue; pavements of lamp standards and flower urns; eight-tier grandstands with bunting fans, aisles and striped canopies; Capitol townhouses (lit shopfronts, balconies, roof gardens) behind; banner masts; two giant screens above the canopies showing the live feed; the President's mansion (rusticated base, giant columns, pediment with the seal, the balcony and its red-draped French doors, banners, dome, gilded statues) closing the far end | built for one thing: the parade; the leading chariot stops in the forecourt below the balcony |
| Training Center, floor 12 | reached by lift (you arrive in the car and the gold doors part); the top floor of the tower, the city lit 45 m below the glass with the tower's stone ledge outside; a coffered, panelled room; a lounge facing the wall screen (tonight: the parade as the Capitol broadcast it, recorded from the live feed); a table under a white cloth laid for five (chargers, plates, cutlery, goblets), food on gold stands; a sideboard under a painting; plants, a sculpture; the menu panel and the lift on the right wall; the bedroom corridor through the back doorway, closed in, three bedroom doors (yours opens) | the city likes to look in; tributes are fed like guests |


## 9. Movement and combat (training, then the arena)

Feel: you're sixteen and from the Seam, not a warrior. Fights are short and costly; stamina makes panic expensive;
stealth and distance are how the weak win. Code: `src/engine/combat.js`; test room: `src/story/sandbox.js`
(title screen: *Combat test room*), set in the Training Center gym (`tools/blender/training.py`).

| Action | Keys | Notes |
|---|---|---|
| jog / sprint | WASD / Shift | sprint drains stamina; you're heard further away |
| crouch | C or Ctrl | slow, quiet, shorter sight range for others; in long grass you're nearly invisible |
| jump / climb | Space | climbs any ledge 0.5–1.45 m high in front (or the next branch up a tree), else jumps |
| dodge roll | Q | invulnerable for the middle of the roll; 22 stamina |
| slide | Sprint + C | under bars; ends crouched if there's no headroom |
| light / heavy | LMB tap / hold | light attacks chain; presses during a swing are buffered |
| block / parry | RMB (fists, knife) | blocking costs stamina per hit; block within 0.22 s of the hit to parry (attacker staggers) |
| aim / throw | RMB + LMB (throwing knives, spear) | projectiles arc; pick them up again with E |
| bow | hold LMB to draw, release | power grows with the draw; arrows drop; hold a full draw past 2.6 s and your aim shakes |
| lock on | Tab | camera holds the target; you face them when still or attacking |

Honest rules: a hit lands only inside the animation's swing window, within reach, in front of the attacker, with
nothing solid between. Thrown things hit what they physically reach. A third quick hit in a row doesn't stagger
(poise), and the one hit answers at once: mashing is punished. Sparring resets after each touch, like fencing.

Animation mapping (library clips only): fists Punch_Jab/Cross, Melee_Hook; knife Sword_Regular_A/B (light),
Sword_Regular_C (heavy); spear Spell_Simple_Shoot (a straight-arm thrust, held left-handed, moved to the right hand to
throw); guard Sword_Block held at 42%; roll Roll; mantle ClimbUp_1m (branch to branch on trees); slide Slide_*;
throw OverhandThrow; hit Hit_Chest/Head, knockdown Hit_Knockback then LayToIdle; death Death01. The bow pose is
built by the gesture layer (left arm to the target, right hand drawn to the cheek) over Pistol_Aim_Neutral.
Limits: no continuous climb loop, no strafe cycle (you turn to face your movement unless aiming or blocking), sword
swings stand in for knife work.

AI tributes perceive by sight (a cone, shortened by crouching and cover, blocked by walls) and hearing (each
fighter's noise radius); suspicion builds to an alert; they search, chase, telegraph attacks with a guard-up beat,
block or roll some of your swings (more after being hit), and flee below a quarter health.
