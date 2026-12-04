# Dot playtest log | The Hunger Games

## 2026-12-03 UTC | Baseline | main @ `ff8838db153b57287ecc1c6093f5580b7d35dacf`

**Verdict: a promising browser vertical slice, not a professional-quality release yet.** The cover art, title typography and Capitol TV package have a strong point of view. The moment the game asks the player to read a face, recognise what a scene is about, recover from a loading failure or change settings, that polish falls away. More content would make the problems harder to fix. I would stop expanding the campaign until one five-minute slice ships cleanly.

[Open the annotated screenshot sheet](qa-evidence/2026-12-03-baseline.webp). Captions A–F identify the exact views discussed below.

### Ship blockers

| ID | Severity and evidence | Reproduce / cause | Fix and acceptance |
|---|---|---|---|
| HG-01 | **P1 · camera can become unusable.** Input-module event test: after a denied pointer lock and a 33×12 px drag, main produced zero look input. Main also retained W after pointer unlock with no key-up. `codex/playtest-2` returned 33×12 px and cleared W under the same test. | In a desktop browser or embed that refuses pointer lock, enter free control, click and drag. Separately, hold W, release pointer lock before key-up. `src/engine/input.js` only enables drag when lock is not wanted/allowed; the failure handler merely records a timestamp, and unlock doesn't clear held state. | Review and port the tested input changes from `codex/playtest-2`, not the whole branch. Add tests for rejection, missing API, unlock, blur, tab hide and touch cancel. In a real rejecting embed, first drag must rotate and releasing focus must stop movement without another keystroke. This is an event-level repro, not a claim about every browser. |
| HG-02 | **P1 · one failed initial sky request wedges the menu.** On a 390×844 touch viewport, the request was made to return HTTP 503. Begin reached “Loading District 12”, 8%, and offered no retry; `__ready` never flipped during observation. | Return 503 for `assets/hdri/bell_park_dawn_2k.hdr`, then tap Begin. `src/main.js:45–72` never handles a rejected boot promise; `start()` keeps polling readiness. | Give boot a recoverable error state. A fallback sky can keep play moving; essential files require a retry with useful error context, not another spinner. Inject 503 and offline/online in browser QA; verify retry recovers without refresh or leaves an actionable failure. |
| HG-03 | **P1 · graphics toggle throws away the running session.** Browser-confirmed navigation from `?q=low&fast&noload&chapter=1&scene=home` to `?q=high`; source confirms the new document starts with a new game state. | Open any scene (especially a chapter jump), pause and click Quality. `src/main.js:110` assigns the whole query string to `?q=high` or `?q=low`; this is a document navigation, erases scene/chapter flags and reinitialises in-memory state. | Apply lightweight settings in place if possible. Otherwise save a checkpoint before a labelled restart, preserve the route and verify story state and name round-trip. Accept only if an apartment-to-apartment toggle keeps the player's current chapter and choices, or warns before losing anything. |
| HG-04 | **P1/P2 · wrong stuff is on the critical path.** Before pressing Begin, a cold low-quality run loaded 273 successful asset responses totalling 70.1 MiB of response bodies. This is not an internet download timing benchmark or the total transfer size. | Open the title with a cold browser. `src/main.js:49–68` eagerly loads District 12 before the player picks a chapter. `src/story/chapter1.js:52–63` goes on to prebuild the train and upload textures before the opening. Production build ships about 225 MiB of static output; its main JS chunk is 1.26 MB raw / 401 kB gzip. | Create a tiny boot shell and per-chapter manifests; load opening-room essentials first and stream the rest while the player moves. Skip District 12 when jumping into Chapter III/IV. Set a measured budget: ≤10 MiB before initial control on a defined cold-load profile, then tune on actual target hardware. Measure first controllable frame, shader/upload stutters, p95 frame time and bytes by chapter. Don't use software-renderer FPS as a player benchmark. |

### Visual direction and concrete fixes

- **HG-05 · P2 · first conversation exposes the rig.** In Chapter I → Home, Mother's first line (blue dress) cuts from a good dusty window silhouette to a chest-heavy angle with her forehead/crown clipped by the letterbox, an orange hotspot behind her legs, and both hands held in a generic floating gesture. The clash between textured walls and smooth, stock-looking faces is more obvious than the lighting polish. Owner: `src/story/chapter1.js:104–110`, then the hero rig/outfit/lighting. Replace the fixed look-at with an actor-relative eyeline shot, protect forehead and hand-safe area at 16:9 and 4:3, give her one believable task (hand on work surface / dress), and light the face off the window or stove rather than chasing more bloom. Art direction: keep the coal-dust palette but make character roughness, clothing wear and silhouette belong to the environment. Accept with before/after stills at the exact line and a short motion clip; no cut-off eyes/head, hand float or hot patch stealing the subject.
- **HG-06 · P2 · opening parade shot shows paving instead of a city.** Chapter III → Parade, the first “stands twenty rows deep” line: horses' backs and road fill the picture, stands are absent, a chariot is cropped at the top, and the broadcast lower third covers the remaining foreground action. The graphic is good; the shot underneath sells none of what it announces. Owner: establishing move and target in `src/story/chapter3.js:153–169`; HUD-safe crop in the director/UI. Use a genuine oblique wide shot with both stands, one full team, and a destination before cutting to the hero follow. Block composition with overlays turned on. Audit the beginning, midpoint and end of the line at 640×360 and 1280×720, and make sure lower thirds and captions can coexist without hiding subjects.
- **HG-07 · P2 · entry screen is a dev launcher in costume.** Desktop title is strong. On a 390×844 touch viewport, the Chapter I tag splits across lines, internal chapter jumps and Combat test room occupy most of the menu, and the instructions still advertise WASD/E. The tap targets themselves were a decent 46 px tall. Keep one clear Continue/Begin action and a plain Chapter Select; hide test tools behind an explicit QA mode. Use at least device-appropriate controls guidance, and do not market touch as fully supported until free movement, interact, pause and each required drill have real device tests.

- **HG-08 · P2 · the apartment camera and the writing disagree.** As “one whole wall is glass” starts, the frame presents the back of the party, an interior wall screen, and a blank door jamb taking up roughly the right third. The city that justifies the location isn't in this frame. Owner: `src/story/chapter3.js`, the lead-in to line 242. Cut to the skyline or let it come into view first, then start the line. Block with an actual character in front of the glass to establish height and scale. Accept after checking the first, middle and last frames of the line; no big foreground wall, obvious skyline, and a silhouette that reads.
- **HG-09 · P2 · training reveal leaves the action outside the frame.** At the start of the “twenty-two others” line, the bright lift lobby sits dead centre, most of the room is cropped, and a nearby tribute is half out of frame. Give the hall a wide reveal from the threshold or mezzanine with the station silhouettes and groups clearly separated, then cut to individual reactions. `src/story/chapter4.js`, around the lead-in to line 224. Accept when a first-time viewer can tell where the drill floor is and where to move with the subtitles active. The finding concerns the captured entry beat, not every subsequent angle.

### What to build next

1. **Restore dependable controls and loading first (HG-01–04).** Do not call a successful Vite bundle a successful playtest.
2. **Finish Home → outside as the reference slice.** Match the title's lighting, texture and character treatment in motion; gate the mother's line, Wren's response, the dress interaction and the door transition. Then tackle the parade as a second style reference, not a new chapter.
3. **Make QA runnable from a clean checkout.** The Pages workflow builds; it does not play. The existing photo tour imports Playwright but the lockfile doesn't include it. Pin browser tooling and add two lanes: a production-build desktop/touch smoke test using actual inputs and explicit success conditions, then short deterministic probes for the scene being changed. Store compressed screenshot evidence and fault logs as CI artifacts. Baseline a handful of story shots with fixed camera/time and manually review meaningful diffs when the art intentionally changes. Catch blocked/hung tests separately from regressions.
4. **Leave the engine alone for now.** Three.js isn't the limiting factor demonstrated here. The expensive problems are eager loading and lack of budgets; the uglier problems are blocking, framing, contact and inconsistent materials. A new engine won't set the camera or make a character look at the right person.

### Coverage and limitations

- Built the locked main revision with `npm ci` and `npm run build`. Exercised the normal title → Begin, pause and resume with real browser inputs. A second run used the game's simulation clock to step the opening while sending normal keys/choice inputs; the player reached the blue-dress objective and moved approximately 1.26 metres under W.
- Inspected the desktop title, real Home frames and the early Parade, Apartment and Training Hall shots using software-WebGL Chromium. Mobile menu and failed boot used Chromium touch emulation, not physical iOS Safari. Chapter II Dinner booted but did not produce a reviewed shot in this pass. The long photo-tour did not complete; do not interpret this as an all-chapters, play-to-credits, audio or hardware-performance pass.
- Compared input behavior with `codex/playtest-2` by running the two input modules in the same event harness. The existing `codex/d12-notes` and `claude/serene-fermi-bfpxnz` heads were inventoried, not end-to-end played.

### Branch tips at baseline and first watch check

| Branch | SHA |
|---|---|
| `main` | `ff8838db153b57287ecc1c6093f5580b7d35dacf` |
| `claude/serene-fermi-bfpxnz` | `5c0cfdba32d0921af37b3a74f7e5d919f412f5a5` |
| `codex/d12-notes` | `770babaff0732887570bd41979f87b8e9065110e` |
| `codex/playtest-2` | `b230dbfd58144abb0229610160dfe2b2397496cd` |

The hourly watch ignores its own report branch. It checks for changes to remote tips, not local-only branches, and cannot guarantee it sees every transient intermediate tip. Append future builds below with exact tested refs and mark findings Open, Fixed (retested), or Blocked; preserve the baseline.

## 2026-12-03 UTC, 13:18 watch | codex/playtest-2 @ `7dd71dcfb6cb2cdf03dc6ad18ec84579bae2990c`

Seven commits since `b230dbf`; main was unchanged. The locked build passes. [Screenshots, A–F](qa-evidence/2026-12-03-1318-playtest-2.webp).

**Verdict: the parade gets a proper reveal, then the camera crops the two people we're supposed to care about. The apartment and training hall still need shot direction, not more props.**

| Finding | Result on this branch | Next change / acceptance |
|---|---|---|
| HG-01 | **Fixed in input event test on this branch; main unchanged.** A rejected pointer lock followed by 33×12 px of drag produced 33×12 px of look, and unlock cleared held W. | Keep the fix in the eventual merge. Verify in an actual rejecting embed plus tab-switch cases before calling it fixed in the release. |
| HG-06 | **Establishing beat passes sampled retest.** With “stands twenty rows deep” active, both stands, the chariot procession and its destination are now visible, including at the end of the opening shot. The existing broadcast overlay still covers the middle foreground, but the city reads. | Keep this angle and review the next cut separately. Do not infer all twelve broadcast clips made it to the recap from this visual check. |
| HG-08 | **Partial, still open.** The window now reveals lit buildings as the party walks in, but the glass line starts with no skyline and a blank doorway taking roughly a third of the frame. Even after 1.8 seconds the city is squeezed into the right edge. | Start the line on the reveal, not the walk-in. Give the skyline one unambiguous shot with a foreground silhouette. |
| HG-09 | **Partial, still open.** Lia and Tam now visibly enter through the far doorway. The camera still sells the lift lobby more than the hall: two samples during the line centre the white doorway while nearby tributes crop at the edges. This is not a failure to enter or move. | Keep the pair visible, but cut to the whole room before the line about the 22 tributes. Include visible station landmarks in that shot. |
| HG-10 | **P2 · parade hero shot cuts off the heroes.** Chapter III → Parade → wait into “The flames catch.” In the follow shot, Lia and Tam's heads sit at or above the letterbox; the LIVE badge crosses the right rider, and the lower third persists across the chariot. | `src/story/chapter3.js` around the first `d.follow`: frame both riders relative to eye height (not just cart position), and dismiss the establishing lower third before the cut. Check the full line at 640×360 and 1280×720; both faces must stay readable in the safe area. |
| HG-11 | **P2 · the meal choice hides the meal.** Chapter II → Dinner → first Eat / Watch choice. At 640×360 the two nearly full-width controls obscure the tabletop and much of the cast's hands while the player is deciding how to eat. Verified on this build; not classified as introduced by this branch. | Add a compact choice treatment or cut to a wider/raised angle specifically for the choice. Reserve safe space for the cards without covering the plates or the reactions. Verify keyboard selection and touch targets after changing layout. |

**Test notes.** Exercised the normal Begin button on four chapter jumps in a production bundle, then used the game's stepped clock for deterministic captures. On Training Hall I sent Space / choice inputs to the first actionable state, held W, and moved 2.64 m; P opened pause. No uncaught page errors were observed on those sampled routes. Three missing MP3s are optional local overrides documented in `src/engine/music.js`; they are not evidence that the synthesised soundtrack is broken. No real-device FPS, complete audio, full campaign, glass-removal choice, all-12-district recap, train-window orbit or lit training fire acceptance in this pass. HG-02/HG-03 code paths are unchanged; not reclassified. HG-04/HG-05/HG-07 were not remeasured.

### Branch tips observed

| Branch | SHA |
|---|---|
| `main` | `ff8838db153b57287ecc1c6093f5580b7d35dacf` |
| `claude/serene-fermi-bfpxnz` | `5c0cfdba32d0921af37b3a74f7e5d919f412f5a5` |
| `codex/d12-notes` | `770babaff0732887570bd41979f87b8e9065110e` |
| `codex/playtest-2` | `7dd71dcfb6cb2cdf03dc6ad18ec84579bae2990c` |

## 2026-12-03 UTC, 21:18 watch | codex/playtest-2 @ `113b41d6127c4ac1e133cc241eb7f87fb3f4b34f`

Two commits since `7dd71dc`: crowd rig/material boundaries and a fallback still for each parade district. Built the pinned Vite bundle and used the normal Begin button on Chapter III's Parade and Apartment entry points, followed by deterministic timing. [In-engine captures](qa-evidence/2026-12-03-2118-playtest-2.webp).

- **Fallback district coverage: passes in a direct Apartment jump.** Started without recorded parade footage. All twelve packaged WebPs returned HTTP 200 and decoded as 256×144; the TV material showed all twelve distinct assets, in District 1–12 order. The District 12 still in the TV close-up is diagnostic camera evidence, not a new authored shot. The full continuous Parade → Apartment route and its mixed captured/still playback were not verified.
- **HG-12 · P2 · a failed recap still leaves its slot without a valid picture.** Start Chapter III → Apartment with no preceding parade footage. Intercept `assets/parade/district-1.webp` with HTTP 503. The reel selects District 1's texture even though it has no decoded image (width 0); District 2 decodes and displays in the next slot. There is no uncaught error or progression block. The loader assigns the texture before success and supplies no error recovery in `src/story/chapter3.js`'s `recordedReel`. Keep the branded title card or last good frame until each image is decoded; on failure skip the slot or use an identified placeholder. Accept only when one delayed or failed image can't produce an empty slot or block later districts.
- **The recap has coverage, not identity.** In the twelve bundled stills the same cart, angle and stadium background repeat. At 256×144 on an in-world screen, outfit colour is doing almost all the work. Use a legible district label, plus a silhouette or local visual cue that survives TV scale, so the viewer knows what changed. Don't add twelve more renders until the existing twelve read as different groups.
- **HG-10 · still open.** At 640×360, the “The flames catch” follow shot still clips the riders' heads against the letterbox. The LIVE badge overlaps the right rider, the lower third covers the cart, and the subtitles cross their bodies. This is composition, not a missing character asset. Move the follow aim up and back and expire the introducing lower third before the cut.
- **Crowd change: no boot or rendering exception on the sampled routes.** This is not acceptance of LOD seams, uniform consistency, or GPU cost. Retest the same near/mid/far crowd angle and poses before claiming the boundary fix visually verified. No changes to main, and previous unresolved findings not exercised here retain their status.

### Branch tips observed

| Branch | SHA |
|---|---|
| `main` | `ff8838db153b57287ecc1c6093f5580b7d35dacf` |
| `claude/serene-fermi-bfpxnz` | `5c0cfdba32d0921af37b3a74f7e5d919f412f5a5` |
| `codex/d12-notes` | `770babaff0732887570bd41979f87b8e9065110e` |
| `codex/playtest-2` | `113b41d6127c4ac1e133cc241eb7f87fb3f4b34f` |


## 4 December 2026 · Combined-branch smoke test `eca7da1`

**Verdict: core input fix survives the merge; the flagship shot still fails.** Tested the exact production bundle of `claude/serene-fermi-bfpxnz` at `eca7da19d2b1a9040cb5a31e1371f9e1289f620b` (27 commits since the last observed tip of that branch, including the integration of both Codex branches). This is a targeted pass, not acceptance of all merged work. [Parade frames](qa/merged-eca7da1-parade.webp) · [Road drag hint](qa/merged-eca7da1-road.webp).

| Check | Result and next step |
|---|---|
| **HG-01 · pointer-lock refusal** | **Pass for sampled recovery on merge branch; main unchanged.** In Chromium at 640×360/low, Begin → Chapter I Road jump, with the browser API set to reject lock. W moved the player about 1.48 m. A subsequent 90×5 px left-button drag changed camera yaw by about 13°. P opened pause and Resume dismissed it. With S held, a dispatched window blur cleared the held key without key-up; the player coasted about 9 cm over the next simulated second. This does not cover an actual tab switch, the first drag before any failed lock request, or physical devices. |
| **HG-13 · P2 · working fallback, obstructive hint** | On the same route, after successful drag-look and pause/resume, the three-line pointer-lock warning still sat over the middle of the playable picture at (roughly) x=160–480, y=209–275. It hides most of the nearby characters' faces/upper bodies at this angle. `src/main.js` shows it whenever free control wants lock and cannot get it, regardless of whether the player is already using the fallback. Show a one-time explanation, then retire it after a successful drag; keep a small “Drag to look” control hint at the edge of the screen. Check that a new player still discovers drag-look and that the hint no longer obscures the protagonist or crosshair. |
| **HG-06 / HG-10 · Chapter III Parade** | **Wide shot still reads; hero cut still fails.** From Begin → Chapter III Parade jump, the “stands twenty rows deep” shot shows the procession, both stands and the distant destination. Advance to “The flames catch”: the top edge cuts one rider's head heavily and crowds the other; the lower third hides much of the cart. There's no clean hero image in the sampled follow frame. Fix the follow camera to frame both heads and the rail together in the visible area; take the introducing lower third off before that cut. Judge the shot with broadcast UI on, not in a bare renderer. |

**Scope:** `npm ci --ignore-scripts` and `npm run build` passed. Browser used the normal Begin button, keyboard and mouse events, the stepped QA clock, and two explicit QA scene jumps, with screenshots inspected at 640×360. No uncaught page errors on the two sampled routes; the three optional audio override requests returned 404 and an external resource request failed in the test environment. Audio and physical-device FPS were not assessed. No end-to-end home exit, crowd/LOD profiling, training, or mixed live-feed-to-recap acceptance. The uncaught startup HDR load and Quality button's route-reset behavior remain in source; no new fault-injection or toggle run for this commit. Do not read smoke coverage as approval to merge.

### Branch tips observed

| Branch | SHA |
|---|---|
| `main` | `ff8838db153b57287ecc1c6093f5580b7d35dacf` |
| `claude/serene-fermi-bfpxnz` | `eca7da19d2b1a9040cb5a31e1371f9e1289f620b` |
| `codex/d12-notes` | `770babaff0732887570bd41979f87b8e9065110e` |
| `codex/playtest-2` | `113b41d6127c4ac1e133cc241eb7f87fb3f4b34f` |
