---
name: new-album
description: Create a new AKTABYA album, EP or single as its own 3D world - folder, atmosphere, scene from the kit, the camera's way in and out. Use when the user wants a new world, a new album or release on the site, or wants to change how an existing world looks.
---

# New album

Read `ai/knowledge/content-model.md` and the "Things every change must keep" part of `ai/knowledge/engine.md` first.

1. **Brief.** Title, type (single, ep, lp), date, and what the world should feel like: place, time of day, weather, its one colour (plus black, white and greys; see "Colour" in `ai/knowledge/content-model.md`), two or three things that stand in it. If the user only gives a mood, propose a brief in three lines and get a yes before building.

2. **Create.**
   ```
   npm run new-album -- "<Title>" <single|ep|lp> <YYYY-MM-DD>
   ```

3. **Atmosphere first** (`release.ts`). Sky zenith and horizon, sun direction and colour, fog density and drift. Sky, sun, fog and everything later placed in the scene keep to the world's one colour plus black, white and greys; two colours only if the user asks for it. Pick `ink` with strong contrast against the horizon, since text sits on it. Pick the `arrival` transition and `ambience` that fit (see `src/engine/transitions.ts` and `sound.ts`). Look at the existing worlds for working value ranges. If the light should change along the album, plan it now as a few moods (morning, noon, dusk...); the songs get them in step 6.

4. **Scene from the kit** (`Scene.tsx`). Build from `src/kit` (the list is in the README under Building blocks). Keep a free corridor along the camera path and say where it is in a comment. Animate with `useWorldFrame`, never `useFrame`. Buildings, bridges, animals and other distinct objects: decide code or Meshy with the `meshy-model` skill, and load models with `Model` / `ModelScatter`. The site must run on a laptop: under 150 draw calls and about 1.5 M triangles per frame.

   **A big world** (more than a few hundred metres, or many songs) follows Foggy Valley; read "A big world" in `ai/knowledge/content-model.md` and "Big worlds" in `ai/knowledge/engine.md` first:
   - the ground as one pure height function in `terrain.ts`, drawn in `TerrainSquare` squares, built only near the camera's way;
   - one `Zone` per stop, in its own file under `zones/`, reach about twice what the fog lets you see;
   - models placed in a pure `places.ts`, with level ground under buildings;
   - the camera's way derived from the songs' views (`corridor.ts`), so trees and herds keep off it when a view moves;
   - forests in blocks, each in `<Within>`; no real lights inside a zone (use `Glow`);
   - a test like `test/foggy-valley.test.ts`: the whole way 2 m above ground and water, 1 m from every model;
   - `pace` below 1 when the album gets long.

5. **Way in and out.** One or two `arrive` views that land well after the zoom from the previous world, one or two `leave` views that look somewhere worth zooming out of. Place them with F and K in `npm run dev`.

6. **Songs** with the `add-song` skill, in track order. Give each its `atmosphere` where the light changes, and its own light `ink` where the place behind its title is dark (contrast at least 4.5 to 1).

7. **Check.** `npm test`, `npm run build`, then look at the album title, every song stop, the glides between them, and the transitions from and to the neighbouring worlds. Also once with reduced motion on. For a big world, scroll through it in the production build (`npm run build`, `npm run preview`) and watch for stalls where new things appear.

   **Cover.** `npm run snapshots -- <slug>` takes the start page's picture of the world from its album title view (`snapshot.jpg`, under a minute). Look at it. Once the band has artwork, a square `cover.jpg` in the folder takes its place. Take the snapshot again whenever the world's look changes.

8. **Write back** anything learned about scenes or performance to `ai/knowledge/engine.md` or `ai/memory/gotchas.md`.
