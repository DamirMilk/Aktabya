---
name: new-album
description: Create a new AKTABYA album, EP or single as its own 3D world - folder, atmosphere, scene from the kit, the camera's way in and out. Use when the user wants a new world, a new album or release on the site, or wants to change how an existing world looks.
---

# New album

Read `ai/knowledge/content-model.md` and the "Things every change must keep" part of `ai/knowledge/engine.md` first.

1. **Brief.** Title, type (single, ep, lp), date, and what the world should feel like: place, time of day, weather, colours, two or three things that stand in it. If the user only gives a mood, propose a brief in three lines and get a yes before building.

2. **Create.**
   ```
   npm run new-album -- "<Title>" <single|ep|lp> <YYYY-MM-DD>
   ```

3. **Atmosphere first** (`release.ts`). Sky zenith and horizon, sun direction and colour, fog density and drift. Pick `ink` with strong contrast against the horizon, since text sits on it. Pick the `arrival` transition and `ambience` that fit (see `src/engine/transitions.ts` and `sound.ts`). Look at the existing worlds for working value ranges.

4. **Scene from the kit** (`Scene.tsx`). Build from `src/kit` (Terrain with a height function, Water, Pines, Rocks, Mist, Birds, Boat, Planet, Particles, Scatter/useSpots). Keep a free corridor along the camera path and say where it is in a comment. Animate with `useWorldFrame`, never `useFrame`. Buildings, bridges, animals and other distinct objects: decide code or Meshy with the `meshy-model` skill, and load models with `Model` / `ModelScatter`. Keep counts in line with the existing worlds; the site must run on a laptop.

5. **Way in and out.** One or two `arrive` views that land well after the zoom from the previous world, one or two `leave` views that look somewhere worth zooming out of. Place them with F and K in `npm run dev`.

6. **Songs** with the `add-song` skill, in track order.

7. **Check.** `npm test`, `npm run build`, then look at the album title, every song stop, and the transitions from and to the neighbouring worlds. Also once with reduced motion on.

8. **Write back** anything learned about scenes or performance to `ai/knowledge/engine.md` or `ai/memory/gotchas.md`.
