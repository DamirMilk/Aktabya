# Gotchas

Things that cost time once, or would have. Newest first. Format: date, what happened, what to do. Keep under 150 lines: merge or delete entries that stopped being true.

## 2026-12-25 A held camera shows the wrong fog

Placing the camera by hand (`freeCamera`) at a point later in a song keeps the fog of the stop. Live, the mood is on its way to the next song: at Hungry Soil's last kick the fog lies 21 m higher than at its stop, and an effect measured from the fog's base came 0.2 s late. To judge a moment: play the song to it, set `journey.paused`, then step through with `journey.musicOverride`. And after an edit the dev server serves a module under a new address (`?t=`), so importing `/src/engine/journey.ts` by hand gives a second, empty copy: take the address the page loaded from `performance.getEntriesByType('resource')`.

## 2026-12-24 Frame times measured right after loading were three times too high

Comparing the new graveyard with the old one, the same view took 30 ms a frame just after loading and 10 ms ten seconds later, and at 60 fps with vsync both looked equally free. Compare with `--disable-gpu-vsync --disable-frame-rate-limit` in headless Chrome on the real graphics card (`--use-angle=d3d11`), wait until three readings in a row agree within 6%, and run old, new, new, old. The old version runs from a copy of the folder on another port, with its own `cacheDir` in `vite.config.ts`, or it writes over the running dev server's.

## 2026-12-24 Black blocks over the picture

One pixel that is not a number (NaN) is enough: the world's picture gets mipmaps for the bloom, and they spread it into black squares. Causes that day: `normalize` of a zero vector in the mirror pass, `pow` of a negative number (undefined in GLSL, NaN on Windows), and a division by `q.w` near 0. `haze` now answers with the sky's colour when its result is not a finite number, but a shader that does not end in `haze` has no such net. To hunt for them: screenshots in a loop, counting nearly black pixels.

## 2026-12-24 White ground for seconds after a click on the timeline

A click inside the same world is not a jump: the camera flies there in about a second, and nothing on the way is built. Hungry Soil's ground was then missing (the fog's white showing through) for more than 3 s, because the build queue took squares in the order they were asked for. Now a rough ground stands in and the square ahead goes first (`TerrainSquare`, `rank`). With ground there, walls and crosses turned out to flash white as they "came out of the fog" right in front of the camera: that veil now works only beyond 60 m. When logging such a run, do not cut the log to its first lines: it looked like 8 s.

## 2026-12-22 Word showed Courier New instead of the installed Aktabya font

The browser and Figma drew the font; Word listed it and drew Courier New. fontTools' `FontBuilder` leaves `OS/2.ulCodePageRange1` at 0, so Windows listed the font under the script "Other" only, and a program that asks GDI for a Western (ANSI) font, as Word does, got a substitute. `fontfile.py` now sets code pages 1252 and 1250. To check a font without Word: `AddFontResourceEx` a renamed copy with `FR_PRIVATE`, `CreateFontIndirect` with `lfCharSet = 0`, and read `GetTextFace`; it must answer with the font's own name. After a rebuild the old file has to be uninstalled and the new one installed, with Word closed.

## 2026-12-20 A drums MIDI from FL Studio ran twice as fast as the song

FL Studio writes a 6/8 project at 247 as 247 quarter notes a minute where the song has 247 eighths, so every player reads the file twice as fast (Hungry Soil's strikes ended at 0:55 instead of 1:49). Its "Pattern" and "Song selection" exports gave the same notes; an EZdrummer track that plays from its own song track exports no notes at all. Fix per song with `drums: { bpm }` (and `firstNote` if the start is off). Ask Damir where the first strike falls; do not fit the MIDI to onsets detected in the mp3: his strikes were snares moved onto the kick note, and dense low-end hits make any fit look good.

## 2026-12-20 Measuring a reaction on screen under software WebGL gave nonsense

Screenshots of the same paused stop differed by up to 6% while zones kept building, and the camera moved between shots at Into the Woods, so brightness comparisons meant nothing. Use stills only to see whether something renders and roughly how it looks. Two more traps from the same work: a second `vite` for the project is refused (`vite:command-lock`; `--bypass-lock` on another port), and killing processes by a pattern in their command line also kills the shell whose command contains that pattern.

## 2026-12-20 Letters in inline-block boxes lose the font's kerning and letter swaps

The titles come into focus letter by letter, one `<span>` per letter. As `inline-block` each letter was shaped on its own: AKTABYA in the band's font fell apart (no logo spacing, no logo A shapes, the cross T instead of the sentence T). Inline spans are shaped together, and opacity and blur still work on them, so `.lettering .word > span` is inline. Same for anything split into letters in that font. Also: in headless Chrome with software WebGL a frame takes seconds, so CSS transitions hardly advance there; test a transition on a page without the 3D.

## 2026-12-20 Tracing a drawing gave a frame, and one glyph came out thicker after a tidy-up

Making the Aktabya font (`tools/font/`): potracer fills the `False` pixels, so a mask of the letters traced the background with a frame around it; pass `potrace.Bitmap(~mask)`. Separately, a pen width set on the module afterwards (`marks.W = 45`) never reached `path(..., w=W)`, because Python reads a default argument once, when the function is defined: the đ's bar was drawn at 36 all along, and moving the scripts would have changed it. After touching the build scripts, compare every outline of the rebuilt font with the approved one (`RecordingPen`).

## 2026-12-18 A herd cannot be skinned meshes, and Meshy's download can say "Task not found"

Rigging the sheep in Meshy worked, but a skinned mesh cannot be instanced, and 204 of them would be 204 draw calls (the budget is 150 for the whole picture). The clips are baked into a vertex animation texture instead (`npm run bake-vat`, `src/kit/vat.ts`): one draw call, every sheep moving. The vertex order survives `optimize-model` only because each vertex carries its number in `_VATINDEX` (meshopt reorders vertices; its quantize skips the attribute as out of range, which is what keeps it whole). Separately: `download_model` answered "Task not found" for an image-to-3d task that `get_task` showed as done; the task's own `preview_glb_url` downloads the same file. And the first sheep could not be rigged at all (head down, fleece over the legs): a model for rigging has to be asked for in the picture.

## 2026-12-18 Sheep stood in the walls and in each other

The meadow's herd was scattered at random in four circles with no check against the drystone walls or the other sheep: of 222, 24 stood in a wall and 64 inside another sheep. `herd.ts` now keeps each sheep's middle 1.4 m from every wall line (half the longest sheep plus half the wall) and 1.5 m from the next sheep, and `test/foggy-valley.test.ts` checks both. Anything scattered near walls, buildings or other copies needs the same: measure the model (`getBounds` from `@gltf-transform/functions`) and keep half its length clear.

## 2026-12-18 Resizing the window jumped to another song

The place on the site was read every frame from `scrollY` in pixels, but the page is as tall as its screens (`svh`), so after a resize the same pixels were another place: shrinking the window went forward several songs, growing it went back, and the camera flew there. `journey.readScroll` now keeps `heading` (in screens) and moves the scroll when the page's height changes. It keys on the page's height, not `innerHeight`, so a phone's address bar does not trigger it. To test a resize when Chrome will not resize the window, put the site in a same-origin `<iframe>` and change its height: `svh` follows the iframe.

## 2026-12-18 The song clock counted frames, not time

Placeholder songs (no mp3) lasted 50-63 s instead of their 40 in Foggy Valley: the clock added each frame's time capped at 0.1 s, so every stall while a forest zone was built was lost. It now counts real time (up to 5 s at once) and only holds while the tab is hidden without background play. To test it, block the main thread for 3 s in the page and compare the clock with the wall; a second ride proves nothing because the zones are warm by then.

## 2026-12-18 A stopped dev server keeps listening on Windows

Stopping `npm run dev` from a background shell ends npm, not the Vite process under it, which keeps the port. Before starting another, check `netstat -ano | grep :<port>` and stop that PID. And pull main before starting work: a session that began 36 commits behind had to redo its sound changes on top of the new engine.

## 2026-12-18 Seeking worked locally but not on the live site

A timeline click went to the right moment on localhost, but on the live site the song played from its start. Not the code (the live bundle had it): Azure Blob Storage answers requests without an `x-ms-version` (every `<audio>` request) with the 2009-09-19 API, which serves byte ranges but leaves out `Accept-Ranges: bytes`, and Chrome then treats the mp3 as unseekable. Vite's local server sends the header. `defaultServiceVersion` on the blob service fixes it (`infra/main.bicep`, applied by hand with `az deployment group create`, see `ai/knowledge/azure.md`). Found by reading the mp3 response headers on the live site in headless Chrome, then `curl` with and without `x-ms-version`.

## 2026-12-18 goTo's own scroll event came late and counted as the visitor's

The first timeline seek was dropped every time: `goTo` scrolls the page and ignored scroll events for 200 ms (`quietUntil`), but on a busy machine (here headless Chrome) the event arrived later, `journey.scrolled()` took it for a hand on the wheel, and cleared the seek (and would release a song's lead over the camera the same way). `goTo` now remembers where it put the page (`placedAt`); a scroll event that lands there is ignored whenever it comes. Found by logging `journey.moves` around the click.

## 2026-12-18 Sound of a release that left the page played on for good

Jumping around (a cover, Releases, another cover, Play all) made the background loud and unstoppable until a refresh. `sound.init(stops)` swapped the list, and channels of releases no longer in it were never updated again: their ambience stayed up, and their songs restarted at their end (the visitor was "not at them"). On top of that, every fade to silence closed a channel and the next frame opened a new one, so wheeling back and forth stacked copies. `updateChannels` now fades out every channel it did not touch this frame, `set` keeps a silent channel a few seconds and reuses it, and `finish` only restarts the song's live channel. Measure it in `npm run dev`: `await import('/src/engine/sound.ts')` in the page is the app's own instance (restart the dev server after editing, or hot reload hands out another copy), and an `AnalyserNode` on `sound.master` gives the loudness.

## 2026-12-17 A fourth open pull request gets no preview, and previews play no new audio

With three pull requests open, the fourth one's `deploy` job failed with "This Static Web App already has the maximum number of staging environments": the Free plan has 3 (see `ai/knowledge/azure.md`). Its tests still pass and it can be merged; or merge or close another pull request and re-run the job. Separately, a preview site plays no song a pull request adds: its mp3 is uploaded to storage only from `main`. Listen with `npm run dev`, or on the live site after merging.

## 2026-12-17 Snapshots under software WebGL never went quiet

`npm run snapshots` first waited a fixed 20 s and saved a beach with no sea or ground (its shaders still compiling), then waited for quiet and Foggy Valley never got there. Two causes: the neighbouring worlds kept the texture queue busy, and the landscape is built 5 ms per frame, which at two frames a second takes many minutes. Snapshot mode shows the one release alone, gives the build queue 250 ms a frame, starts unblurred, and `aktabyaBusy()` says what it is waiting for. A Vite preview already running for the project also blocks a second one (`vite:command-lock`), and Chrome then photographs its error page: the script checks for the canvas before saving.

## 2026-12-17 GitHub's token subject has the account and repository IDs in it

The first deploy failed at `azure/login` with `AADSTS700213 No matching federated identity record`: GitHub sent `repo:DamirMilk@53854703/Aktabya@1499219965:pull_request`, the federated credential expected `repo:DamirMilk/Aktabya:pull_request`. Azure compares the subject as exact text. `githubRepo` in `infra/main.bicep` is written with the IDs; for another repository, copy it from the "subject claim" line `azure/login` prints.

## 2026-12-17 The camera lurched at every song change

When a song ended, the camera (already at the next stop) shot ahead and fell back while the page scrolled to the next song. Three causes stacked: the glide offset was smoothed on its own, so scroll + glide overshot while the scroll caught up; for a few frames nothing led and the camera snapped to the scroll, which sits 0.1 screens (about 9 m) past the stop; and the glide stopped dead and started at full speed. Fixed in `journey.ts` (the glide gives up what the scroll gains while songs lead, holds still in between, follows songs exactly, `eased` in and out). To check, measure camera speed in metres per second around a song change, not in path units: a path unit is far more metres between stops than at one.

## 2026-12-17 A zone's 150 m of hysteresis draws a whole forest nobody can see

Coming up the valley, the river zone (2,600 trees in one instanced mesh) stayed built 600-700 m behind the camera, and a zone whose song comes next loads early, so the meadow drew 2.1 M triangles where a fresh visit drew 1.1 M. Fog hides everything past about 260 m, but nothing stopped the drawing. Keep `reach` to about twice the fog's range, split anything big into blocks (`blocks()` in `foggy-valley/zones/common.ts`), and wrap each in `<Within>` so blocks lost in the fog are skipped. Measure along the glide, not only at the stops: shots from a fresh page miss it.

## 2026-12-16 The first object with a new kind of material freezes the picture

The browser compiles a shader when it is first drawn, and uploads a model's textures then too: 50-250 ms of standstill, once each, so a second ride over the same stretch looks fine. `Zone` hides a new object until its shader is compiled in the background and its textures are uploaded, one per frame (`src/engine/warm.ts`). Anything new that appears during the flight belongs in a Zone. To measure it, scroll through the production build in a fresh browser profile; the second pass proves nothing. Neighbouring worlds are prepared the same way (`prepare`, called from `Precompile` in `Stage.tsx`). Compile for the render target the worlds are really drawn into (half float, no tone mapping): compiled for the screen, the programs are other variants and the first real draw compiles again. That cost 270 ms at every hand-over until 2026-12-17.

## 2026-12-17 Loaded models never left the graphics card

`useLoader` caches forever, so every model ever shown kept its textures on the GPU: 406 MB after one ride through Foggy Valley. `useModel` now counts its users and frees a model 15 s after the last one is gone (`src/kit/Model.tsx`); the same ride ends at 7 MB.

## 2026-12-16 A light inside a Zone stalls the picture when the zone comes or goes

Three.js builds the number of lights into every lit shader. When a zone with the lantern boat (a `pointLight`) was unmounted, all lit materials recompiled: one frame of 130-150 ms, only the first time, so easy to miss. Keep real lights outside zones, so their number never changes. Glows and lit windows are emissive shapes.

## 2026-12-16 Optimized models are cut off at 1 unit if you transform their points

`optimize-model` stores points as whole numbers that only hold -1 to 1, with the real size in the model's matrix. `geometry.applyMatrix4` on that turned a 6 m box into a 2 m one, without an error. Use `bake()` in `src/kit/bake.ts`, which makes floats of them first. `Model` is not affected.

## 2026-12-16 Anything timed on the audio does nothing without audio

The first version of the song glide only ran while an mp3 was actually playing. The placeholder songs have no mp3 and visitors may keep sound off, so on Damir's machine the camera just stood still. Anything that follows a song (camera, moving on) must also work on the clock in `sound.ts`, and be tested with sound off and without mp3s.

## 2026-12-16 Cross-origin audio through Web Audio is silent without CORS

Songs play through `createMediaElementSource`. For audio from another domain (the storage account), the browser feeds Web Audio silence unless the `<audio>` element has `crossOrigin = 'anonymous'` set before `src`, and the storage answers with CORS headers for the site's origin. There is no error, only silence. `sound.ts` sets the attribute; the origin list is in `infra/main.bicep` (`extraOrigins` for custom domains).

## 2026-12-16 Headless screenshots need patience

Checking the site in headless Chrome works with `--use-angle=swiftshader --enable-unsafe-swiftshader`, but software WebGL is slow: a jump to another world can take well over 10 seconds to finish. For screenshots, open each `/#album/song` link in a fresh page, click "Enter without sound", and wait about 6 seconds, instead of hopping between worlds in one page.

## 2026-12-16 git through the Claude desktop shell leaves lock files

In a Claude desktop session working on this folder over the device shell, deleting files is off until the user allows it, and git deletes its own `.lock` files. git commit, pull or checkout then leave `.git/*.lock` behind and the next git command fails with "File exists". Run git yourself, or allow deletion for the folder first.
