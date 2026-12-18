# Engine

## Scroll to picture

1. `journey.ts` (outside React, updated every frame) smooths the scroll into `centre`, measured in screens at the middle of the viewport.
2. `route.ts` turns `centre` into `{ from, to, mix, active }` across worlds. Pure, tested.
3. `layout.ts` works inside one world: `layoutOf` places the album title and songs, `shotsOf` builds camera keyframes, `focusOf` says which text shows, `songLevel` how loud each song is. Pure, tested. Keyframe `at` runs 0 to 1 over the world's progress, which starts half a screen before the world (0.5 into the page for the first world) and ends half a screen after it.
4. `cameraPath.ts` samples the keyframes with a monotone cubic, so the camera never overshoots or stops dead on a keyframe.
5. `mood.ts` places each world's light and air along the same path: the album's `atmosphere` at its title and at songs without changes, a song's own (`Song.atmosphere`, a partial change) while the camera stands at it, blended in between by where the camera is (`journey.moodAt(index, cameraAt)`), so the glide carries the light with it. The way out keeps the last song's. Pure, tested.
6. `Stage.tsx` renders the one or two visible worlds into textures and blends them in a shader using the numbers in `transitions.ts`. Only the active world and its neighbours (and a world being left during a jump) are mounted.

Published to React (`useJourney`): `active`, `album`, `song`, `settled`, `entered`, `leaving`, `paused`, `end` (at the very end of the last world, or its last song finished). They change rarely, so texts re-render rarely.

## Start page, one release, Play all

- `Journey.tsx` opens on `ui/Start.tsx` (`entered` false): covers and Play all. Behind it the journey is Play all, blurred (`defocus`), so its first worlds build, compile and fetch their models while the visitor chooses. Pointing at a cover calls `hintModels` (`modelFiles.ts`): that release's model files go first in the line.
- A cover sets `only` to its slug and the journey runs over that one release; Play all over all. Same canvas, same renderer: switching does not compile again what is already compiled, and a world in both lists (the newest, behind the start page) stays built. `journey.reset(stops)` only sets fields, during render, because the page's sections take their height from the layouts; `journey.begin()` then publishes and scrolls, from a layout effect. `Stage` picks worlds by slug, not index, as its deferred value is one render behind a switch.
- Back: the band name in the header, the end card (`ui/End.tsx`, shown with `end`), and the browser's back button (`pushState` with `{ view }` on entering) lead to the start page (`journey.leave()`). Address bar updates keep `history.state`.
- A link to an album or song (`#slug`, `#slug/song`) skips the start page into Play all, sound off. The bare address is the start page.
- `?snapshot#slug` (`snapshotMode` in `journey.ts`): that release alone, no HTML on top, no blur, the build queue at 250 ms a frame, and `window.aktabyaBusy()` saying what is still building, compiling or uploading ('' when done; `warming()` in `warm.ts`, `isBuilding()`). `scripts/snapshots.mjs` waits for 5 quiet seconds, then saves `snapshot.jpg`: 7-21 s per world under software WebGL.

`journey.goTo(world, song?, instant?, transition?)` jumps to another world in one move with the target world's `arrival` transition, without flying through the ones between, and glides along the path inside the same world. With `transition` it also jumps inside the same world: a self-jump (`journey.selfJump`), which `Stage.tsx` draws by rendering the one world twice, with the camera where it left (`side: 'from'`) and where it arrives (`'to'`). Used by Repeat album. The timeline's album marks `goTo` the album's first song.

## Big worlds

A world can be kilometres long (Foggy Valley: 2.9 km, 13 stops). It cannot all be built and drawn at once, so:

- **`Zone`** (`src/kit/Zone.tsx`, pure part `src/engine/zones.ts`): `<Zone center={[x, z]} reach={m}>` builds its children while a camera of the world is within `reach`, or a scroll or jump is heading there (`journey.eyes`), and removes them past `reach + 150`. Everything in a built zone is drawn, so keep `reach` at about twice what the fog lets you see, not more.
- **`TerrainChunk`** (`src/kit/chunk.ts`): ground in 400 m squares (`CHUNK`) on one global grid, all sampling the same height function, normals from the height function and short skirts, so seams do not show. `coarse` squares (far from the camera's way) have half the points.
- **`Within`** (`src/kit/Within.tsx`): stops drawing (not building) what is further than `distance` from the camera. For forests split into blocks (`blocks()` in `foggy-valley/zones/common.ts`): one draw per block, so blocks behind the camera are culled, and with `Within` neither are those lost in the fog.
- **`warm.ts`:** the first draw of a new kind of material compiles its shader and uploads its textures, a 50-250 ms stall. `Zone` hides a new object, and everything else sharing its material, until the shader is compiled in the background (for the half-float target worlds are drawn into, not the screen) and its textures are uploaded, one per frame. Then the material comes out of the fog over 0.9 s (`uObjectVeil`, one per material, set through `atmosphereFor(material)` in `atmosphere.ts`) instead of popping up: on a slow laptop that moment often falls in plain view. Behind the start page and during a jump nothing is hidden or faded. `prepare` does the same for the neighbouring worlds (`Precompile` in `Stage.tsx`, a few times a second), so arriving in a world does not stall.
- **Model files ahead** (`modelFiles.ts`): `Stage` fetches the model files of the mounted worlds (the current one first, one file at a time, low priority) while the visitor is still on the start page or at a stop, so a zone does not wait for the network. Which files a world uses comes from `virtual:release-models` (`scripts/release-models.mjs`), which finds every `'/models/<name>.glb'` written in the album's folder: write model urls out in full there, or they are only loaded when their zone builds. A zone needing a file still waiting its turn loads it straight away.
- **Models** (`src/kit/Model.tsx`): freed 15 s after the last `Model`/`ModelScatter` using them is gone (the loader caches for good otherwise: 406 MB after one ride). `far: { url, distance }` adds a lighter level (`THREE.LOD`) for heavy models.
- **No real lights inside a Zone:** the number of lights is built into every lit shader, so a light coming or going recompiles them all. Lit windows and lamps are `Glow` (emissive pane plus a soft sprite).
- **Frame budget**, on a typical laptop: under 150 draw calls and about 1.5 M triangles, adaptive resolution not needed at any stop. Foggy Valley's stops are 0.55-1.35 M triangles and at most 61 draw calls; only the blend into the next world reaches 1.64 M, because two worlds are drawn. Measure along the glides in a production build with a fresh browser profile, not only at the stops. Weak phones are not a goal; phone-sized screens are checked for layout.

## Texts and links

- `Journey.tsx` renders one `<section>` per world, as tall as its layout. Inside, one sticky `.cards` screen holds the album text and every song text on top of each other; only the one in focus has `data-visible="true"`.
- The address bar follows the focus: `#album` or `#album/song` (bare path for the first album), and so does `document.title`.
- Text colour is the world's `ink`, or the song's own `ink` while it is in focus (`Journey.tsx` sets `--ink`, and `--on-ink` for text on a button filled with it). The soft patch behind a text (`--scrim`) takes the song's own sky.
- `Timeline.tsx`: one labelled mark per world, one tick per song, on its own scale (`timeline.ts`, tested, via `journey.bar`): each song's stretch, from its tick to the next, is as wide as its `length`; an album title to its first song and a last song to the next album take `GAP_SECONDS` (20) each, a release without songs `EMPTY_SECONDS` (60) so its name shows. Scrolling is unchanged, only the bar is drawn to time. The playhead shows `journey.playhead`: while a song plays (or its clock runs), it goes from that song's tick to the next in step with the song's time (after the last song, to its glide end); otherwise it follows the camera (scroll plus glide). Not the camera's place during a song: a stop is a whole screen of path but only metres long, and a `steady` glide crosses it in seconds, which put the playhead halfway through Hungry Soil after a few seconds.
- **Seeking:** a click on the bar is `journey.seek(share)` (inverse scale `fromBar`, tested): in a song's stretch it goes to that song and marks it `sought`, so its glide is laid from the song's start and the camera lands where it would be at that moment; `sound.seek` then starts the mp3 (or the clock, with sound off or no mp3) at the same share, as soon as the mp3 knows its length. Between songs it goes to the nearest album title or song; a song's tick seeks to 0; Enter on an album (no pointer) goes to its first song. A seek is dropped when the visitor moves on (`journey.moves`, counted by every goTo and every scroll by hand), never by a timer: a jump to another world or a slow mp3 can take many seconds.

## Sound (`sound.ts`)

- Off until the visitor clicks, because browsers require that. One `AudioContext`, a master gain, one channel per audible thing, opened when it becomes audible and closed after it falls silent.
- World ambience (generated noise and drones, no files) follows the world's weight at `AMBIENCE` (0.7 of a song's level, so about -6 dB). It is silent while any song's mp3 is actually playing and heard, in any world (so also during the zoom between worlds), with crossfades of `CROSSFADE` (2.5 s): it fades out under a song's first seconds and starts back 2.5 s before the song's end, so it is back as the song finishes. It also plays where no song plays: the album title, the way in and out, songs without an mp3 or not out yet, while paused.
- **Glide while a song plays.** `sound.update` always (sound on or off) reports the focused song's position and length to `journey.playback()`: the mp3's `currentTime` while it is heard, otherwise a clock (`updatePosition`) that runs on from there and pauses with the tab or `journey.paused`. Length: the mp3's own (read from its metadata even with sound off), else the song's `length`, else 3:30. The clock reaching the end calls the same `finish` as the mp3's `ended` event. See Glide below.
- A song's audio is an `<audio>` element routed through Web Audio, with `crossOrigin = 'anonymous'` because on the deployed site it comes from the storage domain. Level = world weight x `songLevel`, which fades to 0 at the neighbouring stop, so walking between songs crossfades them. Songs do not loop: at the end the journey moves on (see Glide), or the song restarts if the visitor is not at it.

## Glide (`journey.updateGlide`, `updateRide`)

While a song plays, the camera moves on from its stop to `glideEnd` (the next song's stop; after the last song halfway to the world's edge), arriving as the song ends. `cameraAt` = the scroll's progress + `glide`, put through a stiff spring (`ride`) so a jump of either is never a jump of the camera.

- **How it moves:** all the way to the next stop over the whole song, evenly in metres (`steady`, turning counted as distance, 40 m per radian), eased over its first and last 4 seconds (`eased`): a short song moves faster, a long one slower, over the same way. Where it looks is separate: it keeps its eyes on the song's subject (the song's `view` target) and turns to look ahead only in the last `TURN_SECONDS` (10, at most a third of the song; `gazeHold` in `cameraPath.ts`, tested; `journey.gaze`, applied in `placeCamera`). The gaze weight eases (rate 2.5/s), so scrolling by hand releases it smoothly. History (2026-12-17/18): spread over the whole song and looking along the path, it looked into the forest halfway through Hungry Soil; holding still and then dashing in the last stretch felt static and abrupt. The album option `glide: 'steady'` is gone: every album glides evenly in metres.
- **Song to song:** on `ended`, `journey.songEnded` scrolls the page to the next song and keeps `glide` and the lead, and while the songs lead (`led`) the glide gives up whatever the scroll gains, so the camera stays where it arrived while the page catches up. Between one song letting go and the next taking over it holds still. Without this the camera lurched ahead and fell back at every handover.
- **Scrolling by hand** (`journey.scrolled`, ignoring scroll events that `goTo` causes) takes the lead for 400 ms after each event: forwards the camera waits until the scroll catches up with it, backwards it comes along, and it never drifts on its own. When the visitor stops at a song, the song carries on from where the camera is.
- **`goTo`** (timeline, track list, arrows) drops the glide and the lead: the camera goes where the visitor asked.
- **Pause** (`journey.paused`) holds the song's audio and clock, so the camera holds too.
- After the last song: with `journey.repeat` it self-jumps to the first song; otherwise the camera holds at the glide end. No glide with reduced motion (songs still move on when they end). Texts, links and audio levels follow the scroll, not the glide.

## Visitor controls

- **Play:** "Play album" (EP, single) on every album card with songs, and Play/Pause in the header (`Header.tsx`). Playing turns sound on (it is the visitor's click, so browsers allow it) and starts at the first song (`journey.playAlbum`), or resumes at the song in focus. Pause holds song and camera; scrolling still works.
- **Keys:** space plays and pauses; ← and → step to the previous or next album title or song across the whole site (`journey.step`, pure part `stepFrom` in `route.ts`). Ignored while focus is on a link, button or field.
- **Look around:** dragging with the mouse turns the camera's head (`journey.look`, at most 70° sideways and 35° up or down, applied last in `placeCamera`), and it drifts back when let go. Not on text (it stays selectable) or controls, and not with touch, where dragging scrolls.
- **F and K** (free flight, copy the view) exist only in `npm run dev`. Visitors cannot roam: worlds are built around the camera's way and end a few hundred metres from it.

## Things every change must keep

- **No WebGL:** `PlainStage` runs the journey and sound without 3D; texts and links still work. A failing scene drops to it through `StageBoundary`.
- **Reduced motion:** camera sway, streaks and the lens zoom are skipped, and jumps are fast fades.
- **Slow machines:** `useAdaptiveResolution` drops pixel ratio in steps and never raises it again.
- **Scenes** animate with `useWorldFrame` (only runs while the world is visible), not `useFrame`.
- **Fog:** `atmosphere.ts` patches every material so fog takes the sky's colour. New materials get it by themselves; a material with its own `onBeforeCompile` starts it with `Object.assign(shader.uniforms, atmosphereFor(material))`, or its fog is wrong and it does not fade in; a custom shader needs `atmosphereGLSL` from the kit.

## Tests

`npm test` runs `test/*.test.ts` with Node's built-in runner and type stripping, so it needs Node 22.18 or newer (`test/ts-imports.ts` lets it import files without their extension). Tested: the pure engine modules (`route.ts` with `stepFrom`, `layout.ts`, `cameraPath.ts` with `steady` and `eased`, `mood.ts`, `zones.ts`), the kit's pure parts (`chunk.ts`, `bake.ts`), and Foggy Valley's camera: at least 2 m above ground and water along the whole way, and at least 1 m from the real triangles of every building, the bridge and the chapel. Everything visual is checked by looking at it.
