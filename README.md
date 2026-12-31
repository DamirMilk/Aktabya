# AKTABYA

Every album is its own 3D world and every song a place in it. Visitors scroll from song to song, and the camera zooms from one world into the next.

```
npm install
npm run dev      # work on it
npm run build    # files for your host in dist/
npm test
```

Working with Claude Code: the MCP servers (GitHub, ElevenLabs, Meshy) are set up per person and `.mcp.json` is not in git. Copy `.mcp.example.json` to `.mcp.json` and delete the servers you will not use. GitHub needs a personal access token in the environment variable `GITHUB_PAT`; ElevenLabs and Meshy ask you to sign in with your own account the first time, through `/mcp`. Nothing on the site depends on them.

## Albums and songs

Every album (or EP, or single) is one world. Its songs are places inside that world: scrolling flies the camera from one song to the next, and each song's text and audio show up while you stand at it.

### Add a song

```
npm run add-song -- foggy-valley "River Mouth" 2027-01-10
```

This makes `src/releases/foggy-valley/songs/03-river-mouth.ts` (the number is the next track number). Put the mp3 at the path it prints, in `public/audio/foggy-valley/`. Push to `main` and the deploy workflow publishes the site and the audio.

A new song needs no camera work to appear: without a `view`, its stop goes between the song before it and the way out. To place it properly, see Camera below.

The link to a song is `yoursite.com/#foggy-valley/river-mouth`. A song with a future date shows as "Out 10 January 2027" and its audio does not play yet. An underscore in front of the file name (`_03-river-mouth.ts`) keeps it off the site.

A song can change the album's light while you are at it, only what it names, and the change blends in as the camera travels:

```ts
atmosphere: { sky: { horizon: '#b3aea6' }, sun: { color: '#efc4a0' }, fog: { base: 145 } },
ink: '#e9e7e1', // light text, for a song whose place is dark
```

### Add an album

```
npm run new-album -- "Foggy Valley" lp 2027-03-12
```

Type is `single`, `ep` or `lp`. This makes a folder in `src/releases/`, and the world is on the site straight away. There is no list to update.

| File | What you change |
| --- | --- |
| `release.ts` | Title, date, links, text colour, sky, fog, sun, the way in and out, ambience |
| `Scene.tsx` | What stands in the world |
| `songs/*.ts` | One file per song: title, date, links, audio, where the camera stops, its own light |
| `cover.jpg` | The cover on the start page, square. Leave it out and `snapshot.jpg` is used |
| `snapshot.jpg` | A still of the world, made by `npm run snapshots` |

The folder name is the link: `yoursite.com/#foggy-valley`. An underscore in front (`_foggy-valley`) keeps it off the site while you work on it.

### The start page

The site opens on every release as a cover, newest first, and a Play all button that travels through all of them in a row. A cover shows that release on its own, ending with Releases (back to the covers) and Play all. A link to an album or song skips the start page and goes straight there, in Play all.

A release's cover is its `cover.jpg` (or `.png`, `.webp`), square, shown as it is: band artwork carries its own name and title. Until it has one, the start page uses `snapshot.jpg`, a still of the world from its album title view, with the band's kolovrat and the release title, small, laid over it in the band's font and the release's ink:

```
npm run snapshots                  # every release
npm run snapshots -- foggy-valley  # one
```

It builds the site and photographs each world in Chrome, waiting until the world is fully built: up to half a minute per world. Run it again when a world's look changes. With neither picture, the cover is the title on the world's sky.

Band name, intro text, social links and the order (newest or oldest first) are in `src/site.config.ts`.

### Camera

The camera flies along `arrive` (in `release.ts`), then past every song's `view`, through the song's `via` points if it has any, and out along `leave`. The engine spaces it all out over the scroll; adding a song makes the world longer and leaves the other stops where they were. `pace` in `release.ts` makes a whole world take more or less scrolling (1 is normal, 0.85 a little less). A song's `view` is where its subject is seen best: the camera passes it in the middle of the song, always looking ahead, and the song's title appears on the way there. `startsAt` (0.05 to 0.95) moves that starting place along the way by hand.

To find good positions, run `npm run dev` and:

- **F** fly around freely. WASD to move, Q and E for down and up, Shift for faster, drag to look.
- **K** copy the current view, ready to paste as `view: ...` in a song or into `arrive` or `leave`.
- **F** again to go back.

### Zoom between worlds

`arrival` sets how the camera gets into a world: `mist`, `flare`, `warp` or `burn`. They are a few numbers each in `src/engine/transitions.ts`, so adding one is easy.

### Sound

Each song plays its own `audio` at full volume while you are at it, and stops when you travel on; the world's ambience fades out slowly (8 seconds) as a song starts and back in over its last 8 seconds. While a song plays, the camera flies on at one even pace, slower for a long song and faster for a short one, always looking ahead, and passes the song's subject in the middle of it; then the next song takes over, so an album plays through on its own. This also happens with sound off or before the mp3 exists: the camera then keeps time with the song's `length` (`'3:42'`, default 3:30) instead of the mp3. Keep `length` equal to the mp3's length: the timeline draws every song as wide as it is long, and `npm test` checks the two against each other. After the last song the camera drifts part of the way out and stays, unless the visitor switched on **Repeat album** (next to the sound button, shown while sound is on): then the camera zooms back to the first song with the album's own transition and the album plays again. Scrolling yourself takes over at any moment.

The timeline works like a video's: clicking anywhere on it goes there, to that moment of that song, with the camera where it would be by then (clicking between songs goes to the nearest album title or song). A song's tick starts that song from the beginning.

Visitors steer with **Play album** on every album, **Play/Pause** at the top, the **space bar** for play and pause, the **arrow keys** ← → for the previous or next song (and on into the next album), and by **dragging with the mouse** to look around where they stand. Playing turns the sound on. Under that runs the world's `ambience` (`wind`, `sea`, `void`, `storm`), generated by the browser with no file, which fades out while a song's mp3 plays. **Play in background** (shown with sound on, on by default) keeps the music going in another tab.

A world can answer a song's strikes: put a MIDI file next to the song file with the same name and `.drums.mid` (`songs/06-hungry-soil.drums.mid`), exported from the project the mp3 was bounced from and from the same start. It is the only source of the world's rhythm, read for its drum notes: the kick (General MIDI 35, 36) raises a wall of fog somewhere ahead, which rolls at us and drowns on the way, the snare (38, 40) a gust through the pines, the crash (49, 57) scares the birds, and the ride (51, 53, 59) sends a wave over the water towards us; hi-hats and the rest do nothing. Velocity is the strength, and a kick at the full 127 is the big one: no wall, but the whole valley cleared from above, so keep the others at 126 or less; a kick's length sets how slowly the fog returns (ten times it), a crash's how long the birds stay away, a ride's how broad its wave is. No drum stands in for another: what has no notes in the file does not move, so a song with only kicks moves only the fog. Markers in the file are ignored. Which worlds answer, and how much, is the album's `react` in `release.ts`. A song without such a file does not move its world. The deploy workflow reads it; `npm run music` does it locally and prints where the strikes fall in the song.

Locally the mp3s come from `public/audio/`. On the deployed site they are served from Azure Blob Storage; the deploy workflow uploads them and sets `VITE_AUDIO_BASE` at build time.

### Building blocks

Import from `src/kit`:

- **Ground and water:** `Terrain` (one piece), `TerrainSquare` (400 m squares, for big worlds; what stands on it goes inside), `Lake` (a lake or river: wind ripples, the banks mirrored, small waves breaking on them; give it `flow` and `obstacles` and it runs round rocks, logs and piers, and foams round them), `Water` (a sea to the horizon), `WhiteWater` (a weir, rapids, a stream; `over` when it lies on a lake), `Waterfall`.
- **Growing things:** `Pines`, `Ferns`, `Reeds` (`heads={0}` for tufts of grass), `Logs` (fallen trunks, or cut wood with `kind="cut"`).
- **Stone:** `Rocks`, `Walls` (drystone walls along a line; `kind="slabs"` for thin flat stones with fallen ends, for walls the camera comes close to), `Cairns`. `useWeathered` is a material for old stone or wood in a `Scatter`: grain, lichen, moss and damp without textures.
- **Air and light:** `Mist`, `FlowingFog` (fog pouring over the ground), `CloudSea`, `LightShafts`, `Smoke`, `Particles`, `Glow` (a lit window or lamp), `Birds`, `Crows` (sitting where you put them, each living its own life, until a crash sends them off in all directions; `flat` for one on a wall), `Planet`.
- **Placing and moving:** `Scatter` with `useSpots` for many copies of anything, `Spin` to turn something (a mill wheel), `Boat`, `Lantern` (a burning storm lantern, on a pole or not; a real light).
- **Big worlds:** `Zone` builds a part of the world only while the camera is near, `Within` stops drawing what the fog hides.

Use `useWorldFrame` for animation; it only runs while the world is visible.

A big world puts each stop in its own `Zone`, in its own file. In Foggy Valley that is `zones/Mill.tsx` and so on, listed in `PLACES` in its `Scene.tsx` with a centre and a reach. The reach should be about twice as far as the fog lets you see. See `ai/knowledge/content-model.md`.

For a 3D model (from Meshy or elsewhere), first make it light enough for the site:

```
npm run optimize-model -- assets-src/stone-bridge.glb stone-bridge --tris 5000
```

That writes `public/models/stone-bridge.glb`. Then in the scene:

```tsx
import { Model, ModelScatter } from '../../kit';

<Model url="/models/stone-bridge.glb" position={[0, 2, -40]} scale={6} />
<Model url="/models/chapel-ruin.glb" far={{ url: '/models/chapel-ruin-far.glb', distance: 100 }} />
<ModelScatter url="/models/sheep.glb" spots={sheep} animate={{ clips: { graze: 3, idle: 1 } }} />
```

Models keep their own textures, and the fog and light of the world pull them into its look. `color="#2f3531"` swaps in one flat colour instead, for far-off objects where a texture adds nothing. When to use Meshy and how to get the best out of it is in `ai/skills/meshy-model/SKILL.md`.

## How it works

- `engine/route.ts` turns scroll position into "which world, how far, how much of the next one".
- `engine/layout.ts` places the album title and the songs on the scroll inside one world, and builds the camera path through them.
- `engine/Stage.tsx` draws the one or two visible worlds to textures and blends them. Only the current world and its neighbours are loaded, so the number of albums does not slow the site down. Behind the start page, the first worlds of Play all are already loading, and pointing at a cover starts fetching that release's models.
- `engine/atmosphere.ts` gives fog the colour of the sky behind it, for every material.
- Big worlds build their parts as the camera comes near and free them after it has gone, and get new shaders and textures ready before they are seen, so nothing stalls on the way.
- Resolution drops by itself on slow machines. Without WebGL the texts and links still work, and visitors who ask for reduced motion get plain fades.

## Hosting

The site runs on Azure Static Web Apps and the audio on Azure Blob Storage, as a free practice deployment. Every push to `main` runs `.github/workflows/site.yml`: tests, build, new audio up to storage, site out. Every pull request gets its own preview site, its address in a comment on the pull request, removed when the pull request closes. The one-time setup is in [`infra/README.md`](infra/README.md).
