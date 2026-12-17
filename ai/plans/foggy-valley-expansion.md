# Plan: Foggy Valley, a 12-song journey

For a Claude Code session in this repo. Read `AGENTS.md` and the files it routes to first.

**Status (2026-12-17): done, Phases 0 to 7, on branch `foggy-valley-expansion`.** Before release: the band replaces the placeholder titles, taglines, dates and lengths of songs 4-12 (songs 3-12 share the date 2027-01-22), and someone listens to the album through with real mp3s, sound on, which the work was not checked with. The decisions taken along the way are in the phases below and in `ai/knowledge/`.

## Goal

Turn Foggy Valley from a short stretch of river (420 x 620 m) into a journey of about 3 km for an album of 12 songs of about 4 minutes each. Every song gets its own place worth standing in for 4 minutes while the camera glides on to the next one. The whole way stays in the valley's look: grey-green, soft light, fog everywhere, dark silhouettes, no saturated colour.

At 4 minutes per song and 250-350 m between stops, the camera glides at about 1-1.5 m/s: walking pace. That is right, but only if every stretch has something to see within fog range (roughly 150 m at the current density).

## The 12 stops

The route follows the river upstream, turns into a side valley, climbs the mountain through the forest, and comes out above the fog. Song titles are placeholders: the band names the songs; this plan names the places. Stops 1 and 2 exist and stay as they are, apart from moving them onto the new route if needed.

| # | Place | What is there | Camera | Height | New kit |
| --- | --- | --- | --- | --- | --- |
| 1 | River bend at dawn (exists, First Light) | River, mist banks, spruce on the banks | Low over the water | 0-10 m | - |
| 2 | The lantern boat (exists, Lantern) | Moored boat with its lantern, stones on the bank | Close to the boat | 3-6 m | - |
| 3 | Stone bridge | Single-arch stone bridge, mist pooled under the arch, a lamp on the parapet | Passes under the arch, stops just beyond looking back | 2-8 m | `Bridge` (Meshy) |
| 4 | The mill | Water mill at a weir, wheel turning slowly, low steps of white water, one lit window | Across the river at window height | 5-10 m | `Mill` (Meshy house + Meshy wheel turned in code), `Smoke`, white-water strip |
| 5 | Sheep meadow | Wide misty meadow, a herd of 120-200 sheep grazing, drystone walls, a shepherd's hut | Low flight over the herd; sheep look up as it passes | 8-25 m | `Sheep` (one Meshy sheep, instanced, grazing sway in code), `Walls`, `Hut` (Meshy) |
| 6 | Into the woods | Dense spruce on the slope, light shafts through the canopy, ferns, fallen trunks | Among the trunks, climbing | 40-110 m | `LightShafts`, `Ferns`, fallen logs (reuse `Rocks`/trunk geometry) |
| 7 | Woodcutter's clearing | Cabin with chimney smoke, stacked logs, an axe in a stump, firelight in the window | Edge of the clearing | 110-140 m | `Cabin` (Meshy), reuse `Smoke` |
| 8 | Chapel on the ledge | Roofless stone chapel with a small bell tower on a rock ledge over the valley, a few leaning stones, crows | Through the empty window, out over the drop | 150-180 m | `Chapel` ruin (Meshy), reuse `Birds` |
| 9 | The gorge | Tall waterfall into a black pool, wet rock walls, drifting spray | Climbs beside the fall | 160-240 m | `Waterfall` (animated falling-water surface + spray `Particles`) |
| 10 | The tarn | Still mountain lake, fog lying on the water, reeds, a small island with one tree | Skims the surface | 260-280 m | `Reeds`, reuse `Water` with no waves |
| 11 | Ridge of cairns | Bare ridge, stone cairns marking a path, wind-bent trees, fog pouring over the ridge like a slow river | Walks the ridge | 320-370 m | `Cairns`, flowing-fog layer (animated `Mist`) |
| 12 | Above the clouds | The camera rises out of the fog: a sea of cloud, dark peaks sticking out, low sun | Rises through the cloud top, ends looking over it | 400-480 m | `CloudSea` (cloud-top surface) |

The way out (`leave`) climbs higher above the cloud sea; that is where the zoom into the next world starts.

## What has to change in the engine first

Read `ai/knowledge/engine.md`. Three problems block this plan.

**1. One world is mounted whole.** A 3 km valley with forests, herds and buildings cannot all be built and drawn at once. Add streaming inside a world:

- A `Zone` kit component (`src/kit/Zone.tsx`): `<Zone center={[x, z]} reach={600}>...</Zone>` mounts its children when the world's camera is within `reach` metres of `center`, and unmounts them past `reach + 150` (hysteresis, so it does not flicker at the edge).
- It also mounts when a jump or `goTo` is heading to a song whose `view` lies within reach, so the album's first song is built when the visitor picks the album or Repeat album jumps back to it. Repeat draws the world twice (see `selfJump`), so both cameras count.
- Zones build through `buildQueue` like everything else. A zone's own pieces may appear a moment late; the fog has to hide that, so set `reach` well beyond the fog's visible range.
- Put the pure part (which zones are wanted for these camera positions) in `src/engine/zones.ts` with tests in `test/`.

**2. Terrain is one grid.** At today's resolution (about 1.7 m), 3 km of valley would be well over half a million vertices. Split it:

- Terrain in chunks of about 400 x 400 m, each inside the zone that needs it, all sampling the same height function on one shared global grid, so edges meet exactly.
- `Terrain.tsx` uses `computeVertexNormals`, which lights the two sides of a chunk edge differently. Compute normals from the height function (finite differences) instead, so chunk seams are invisible.
- Chunks far from any stop can be coarser (every second vertex). The fog hides that.

**3. Fog only lives on the valley floor.** `atmosphere.ts` thins fog with absolute height (`fog.height`, 24 m in the valley), so the forest, ridge and cloud sea would come out clear. Add:

- `fog.base`: the height where the fog is at full density (default 0, so other worlds do not change).
- Per-song atmosphere: `Song.atmosphere?: Partial<Atmosphere>` (sky, sun, fog), blended in `Stage.tsx` from one stop to the next along the camera's position (use `journey.cameraAt`, so the glide carries the light with it). Stops without overrides use the world's own. Put the blend (deep partial merge plus colour/number lerp) in a pure module with tests.
- Use it to keep the fog with the camera as it climbs, and to move the light slowly along the album: early pale morning at the river, flat grey noon in the meadow and forest, dusk with lit windows around the cabin and chapel, cold blue at the tarn, warm low sun above the clouds. The palette and fog stay recognisably the valley's throughout.

## Phases

Stop after each phase, show the result (test output, build, screenshots of the stops involved) and wait for go-ahead before the next.

**Phase 0: baseline.** `npm test`, `npm run build`, and screenshots of the current album title and three songs to compare against later. Check that the Meshy MCP server is connected (`claude mcp list`); if not, tell Damir before Phase 3.

**Phase 1: engine.** Zones, chunked terrain with height-based normals, `fog.base` and per-song atmosphere blending. Other worlds must look exactly as before (compare screenshots). Tests for the pure parts.

**Phase 2: route skeleton.** One height function for the whole route (river valley, side valley, mountain, ridge, peaks) in `src/releases/foggy-valley/terrain.ts`. Twelve song files (`01`-`12`, placeholders where none exist) with a `view` each and `via` points where the flight needs shaping, plus `arrive` and `leave`. Terrain and a few trees only, no set pieces yet. Add a test that samples the whole camera path (`shotsOf` + `sampleCamera`) and checks it stays at least 2 m above the height function. That check stops the camera clipping through hills, now and for every later change to the route.

**Phase 3: kit and models.** The new pieces from the table. Follow the `meshy-model` skill for every object; it decides code or Meshy and how to spend.
- From Meshy, at the best quality it offers (newest model, textured, see the skill; animated in code where they move): stone bridge, mill house, mill wheel (separate, turned in code), shepherd's hut, cabin, chapel ruin, and one sheep repeated with `ModelScatter` (grazing sway in code). Batch them into one request to Damir with the credit estimate: about 7 objects x (up to 3 previews x 20 + one texture at 10), at most about 490 credits.
- In code, one file each in `src/kit/`, exported from `src/kit/index.ts`: stone walls, cairns, ferns, reeds, fallen logs, light shafts, smoke, white water, the waterfall, flowing fog and the cloud sea. Many copies of anything are instanced (`Scatter`/`useSpots`).
- Motion (sheep grazing, mill wheel, smoke, waterfall, flowing fog, reeds) goes through `useWorldFrame`, never `useFrame`, and stays slow: nothing should look busy.
- Materials take the fog by themselves; custom shaders include `atmosphereGLSL` and call `haze`.
- Lit windows and the lamp are small emissive shapes with a soft glow sprite. No real lights per window.

**Phase 4: the places.** Build the stops in order, each in its own zone, in `src/releases/foggy-valley/` (split `Scene.tsx` into one file per zone once it grows). For each stop, look at it from its `view`, and along the glide from the stop before. Tune `view` and `via` with F and K in `npm run dev`.

**Phase 5: light along the album.** Per-song atmosphere for all 12, as described above. Check every transition between neighbouring stops: no visible jumps in colour.

**Phase 6: performance.** Measure with `renderer.info` at each stop and along every glide. Budget, on a typical laptop: under 150 draw calls and about 1.5 M triangles per frame; adaptive resolution should not need to drop below 0.82 at any stop. Check a phone-sized viewport for layout only: how well weak phones run it is not a goal (Damir). Then check the album at its scale: 12 songs x 2 screens of scroll plus title and way out is about 27 screens. Make sure scrolling the whole valley by hand still feels like a journey and not a chore; if it does not, raise `SCREENS.song` or lower `SCREENS.travel` for this world through `pace` or a per-world setting rather than changing every world.

Also in this phase, measured before and after each one, on the laptop:
- Free models when their zone unloads. `useModel` loads through `useLoader`, which caches for good, so a model's geometry and textures stay in GPU memory after its zone is gone: several hundred MB after a full ride. Clear the cache entry and dispose geometry and textures on unload, without breaking a model that is still used elsewhere or a Repeat that comes straight back.
- ~~KTX2 (Basis Universal) textures for models.~~ Skipped, decided 2026-12-17: freeing models and uploading one texture per frame already took care of GPU memory (406 MB down to 7 MB after a ride) and upload stalls. KTX2 would have needed an encoder as a new dev dependency, and its high-quality mode is about 4 MB per 2048 px texture (over the per-model limit) while its small one blurs the Meshy textures.
- `THREE.LOD` for heavy models: the chapel at 80,000 triangles close by, a reduction of about 10,000 beyond about 100 m. Make the far level with `optimize-model` from the same textured file.
- Upload a model's textures before it shows, like `src/engine/warm.ts` does for shaders (`renderer.initTexture`), so a model that appears during the glide does not stall the picture.
- Not worth it here, decided 2026-12-17: WebGPU occlusion culling (the engine is WebGL with patched shader chunks), shadow maps (none on purpose), `BatchedMesh` and merging (11-27 draw calls), layers, skyboxes. Already in use: frustum culling, instancing, zones as distance culling, coarse terrain and simple trees away from the camera, pixel ratio capped at 1.75, resolution dropping when frames are slow, disposal of everything built in code.

Done in this phase, 2026-12-17: neighbouring worlds are compiled for the right render target (the 270 ms stall at every hand-over is gone), models are freed when unused, the chapel has a far level, Foggy Valley's `pace` is 0.85 (31 screens), and visitors got controls: a Play button on every album card and in the header (play, pause), space for play and pause, the arrow keys for the previous and next album or song, and dragging with the mouse to look around at a stop.

**Phase 7: write back.** `ai/knowledge/engine.md` (zones, chunked terrain, per-song atmosphere, `warm`/`prepare`, `Within`, freeing models, LOD, the visitor controls), `ai/knowledge/content-model.md` (`Song.atmosphere`, `Song.ink`, `fog.base`, `glide`, `pace`), `README.md` (the new kit pieces and how to add a zone), and `ai/memory/gotchas.md` for anything that cost time. Update the `new-album` skill: worlds can now be big. Keep the model ledger in `ai/knowledge/models.md` complete.

## Checking the work

- `npm test` and `npm run build` after every phase.
- Visually: `npm run dev`, open `/#foggy-valley/<song>`. For placeholder songs, keep `length` short (`'0:40'`) while working so the glide is quick to watch; set real lengths when the mp3s exist.
- Check with sound off and with sound on, with reduced motion, and without WebGL (texts and links must still work).
- Headless screenshots work with software WebGL but are slow; see `ai/memory/gotchas.md`.

## Not in this plan

Other worlds, the audio, the Azure setup, the timeline and texts. Their behaviour must not change.

## Open decisions (defaults if nobody answers)

- Direction: upstream, ending above the clouds. Default yes.
- Song count: exactly 12. If the album has another count, drop or merge stops 4, 8 or 10 first.
- Whether the mill, chapel and cabin show signs of people (lit windows, smoke) or are abandoned. Default: lived in up to the cabin, abandoned from the chapel on.
