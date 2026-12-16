# Engine

## Scroll to picture

1. `journey.ts` (outside React, updated every frame) smooths the scroll into `centre`, measured in screens at the middle of the viewport.
2. `route.ts` turns `centre` into `{ from, to, mix, active }` across worlds. Pure, tested.
3. `layout.ts` works inside one world: `layoutOf` places the album title and songs, `shotsOf` builds camera keyframes, `focusOf` says which text shows, `songLevel` how loud each song is. Pure, tested. Keyframe `at` runs 0 to 1 over the world's progress, which starts half a screen before the world (0.5 into the page for the first world) and ends half a screen after it.
4. `cameraPath.ts` samples the keyframes with a monotone cubic, so the camera never overshoots or stops dead on a keyframe.
5. `Stage.tsx` renders the one or two visible worlds into textures and blends them in a shader using the numbers in `transitions.ts`. Only the active world and its neighbours (and a world being left during a jump) are mounted.

Published to React (`useJourney`): `active`, `album`, `song`, `settled`, `entered`, `leaving`. They change rarely, so texts re-render rarely.

`journey.goTo(world, song?, instant?, transition?)` jumps to another world in one move with the target world's `arrival` transition, without flying through the ones between, and glides along the path inside the same world. With `transition` it also jumps inside the same world: a self-jump (`journey.selfJump`), which `Stage.tsx` draws by rendering the one world twice, with the camera where it left (`side: 'from'`) and where it arrives (`'to'`). Used by Repeat album. The timeline's album marks `goTo` the album's first song.

## Texts and links

- `Journey.tsx` renders one `<section>` per world, as tall as its layout. Inside, one sticky `.cards` screen holds the album text and every song text on top of each other; only the one in focus has `data-visible="true"`.
- The address bar follows the focus: `#album` or `#album/song` (bare path for the first album), and so does `document.title`.
- `Timeline.tsx`: one labelled mark per world, one tick per song. The playhead shows `journey.playhead`, which is the scroll plus the song glide, so it moves on with the camera while a song plays, not only when the visitor scrolls.

## Sound (`sound.ts`)

- Off until the visitor clicks, because browsers require that. One `AudioContext`, a master gain, one channel per audible thing, opened when it becomes audible and closed after it falls silent.
- World ambience (generated noise and drones, no files) follows the world's weight, and drops by `DUCK` (75%) under a song.
- **Glide while a song plays.** `sound.update` always (sound on or off) reports the focused song's position and length to `journey.playback()`: the mp3's `currentTime` while it is heard, otherwise a clock (`updatePosition`) that runs on from there and pauses with the tab. Length: the mp3's own (read from its metadata even with sound off), else the song's `length`, else 3:30. The clock reaching the end calls the same `finish` as the mp3's `ended` event. `journey.updateGlide` moves the camera ahead of the scroll (`cameraAt` = scroll progress + `glide`) from the song's stop to `glideEnd` (next song's stop; after the last song halfway to the world's edge), timed on what was left of the song when the camera arrived. On `ended`, `journey.songEnded` holds the camera there and `goTo`s the next song, whose text and audio then take over. After the last song: with `journey.repeat` (the Repeat album button in `Header.tsx`, only shown with sound on) it self-jumps to the first song; otherwise the camera holds at the glide end. A scroll event from the visitor (`journey.scrolled`, ignoring the ones `goTo` causes) clears the hold and restarts the timing, and the glide eases back. No glide with reduced motion (songs still move on when they end). Texts, links and audio levels still follow the scroll, not the glide.
- A song's audio is an `<audio>` element routed through Web Audio, with `crossOrigin = 'anonymous'` because in production it comes from the storage domain. Level = world weight x `songLevel`, which fades to 0 at the neighbouring stop, so walking between songs crossfades them. Songs do not loop: at the end the journey moves on (see Glide), or the song restarts if the visitor is not at it.

## Things every change must keep

- **No WebGL:** `PlainStage` runs the journey and sound without 3D; texts and links still work. A failing scene drops to it through `StageBoundary`.
- **Reduced motion:** camera sway, streaks and the lens zoom are skipped, and jumps are fast fades.
- **Slow machines:** `useAdaptiveResolution` drops pixel ratio in steps and never raises it again.
- **Scenes** animate with `useWorldFrame` (only runs while the world is visible), not `useFrame`.
- **Fog:** `atmosphere.ts` patches every material so fog takes the sky's colour. New materials get it by themselves; a custom shader needs `atmosphereGLSL` from the kit.

## Tests

`npm test` runs `test/*.test.ts` with Node's built-in runner and type stripping, so it needs Node 22.18 or newer. Only the pure modules (`route.ts`, `layout.ts`, `cameraPath.ts`) are tested; everything visual is checked by looking at it.
