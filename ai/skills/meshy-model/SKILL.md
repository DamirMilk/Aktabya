---
name: meshy-model
description: Decide whether a 3D object for an AKTABYA world should be built in code or generated with Meshy, and if Meshy, generate it at the best quality Meshy offers and bring it into the site within the performance budget. Use whenever a scene needs a building, bridge, boat, animal, statue or other distinct object, whenever the user mentions Meshy, a .glb or a 3D model, and before calling any Meshy tool.
---

# Meshy models

Read `ai/knowledge/models.md` first: the pipeline facts and the ledger of models that already exist. Reusing or recolouring one costs nothing.

## 1. Code or Meshy

Most of a world is code, and stays code:

| Build in code (`src/kit`) | Generate with Meshy |
| --- | --- |
| Terrain, rock faces, anything that must follow the height function | Buildings: mill house, cabin, hut, chapel ruin |
| Forests, grass, reeds, ferns: anything in hundreds | Bridges, boats, carts, a well, a statue |
| Water, waterfalls, fog, mist, clouds, sky, light shafts | One animal model to repeat (a sheep), never a herd in one file |
| Particles, smoke, spray, fireflies | Objects with a shape you would recognise from 20 m in fog |
| Anything that moves or reacts (shaders, sway, turning) | |
| Simple shapes: cairns, stone walls, fences, logs, posts | |

Rule of thumb: Meshy when the object is seen within about 40 m of a song's stop, its outline is what makes the place, and getting that outline in code would take more than a page of geometry. Otherwise code. When unsure, ask Damir instead of spending.

Moving parts are separate models, animated in code: the mill wheel is its own model, turned with `useWorldFrame`. Never rig or animate in Meshy.

## 2. Before spending

- Check the ledger for something to reuse.
- Say what you will generate, with which model and settings, and the expected credits, in one message, and wait for a yes. A batch for a whole phase is one message, not one per object.
- The Meshy tools also state a cost and ask before paid steps. That does not replace this step.

## 3. Generate for beauty, at the budget

Damir wants the most beautiful models Meshy can make: quality comes before credits. The limit that stays is the triangle and file budget below, because that is what keeps the site smooth. The way to get both is to reach the triangle budget *at the source*, before texturing, so Meshy paints its textures onto the final mesh.

1. **Preview with the newest standard model:** `ai_model: "latest"` (currently `meshy-7.1`), `should_remesh: true`, `topology: "triangle"`, `target_polycount` from the budget table. If Meshy has released a newer model, use that; never the deprecated `meshy-7` or `lowpoly`. Smart Topology (`meshy-t2`, `meshy-t2.5`) only if the standard model's remeshed result looks broken at the budget.
2. **Image to 3D** with the same model when Damir gives a photo or sketch. Better than describing it.
3. **Prompts** describe shape, age and material: "a small stone water mill house, steep slate roof, chimney, weathered moss-stained stone, wooden door, centred, no ground, no base, no background objects". One object per generation.
4. **Compare up to three previews** of an object, pick the best, then texture only that one. If none of the three is right, show Damir before rolling more.
5. **Texture with refine**, `texture_resolution` 4K (the same credits as 2K; it gets scaled down locally to 2048 px, which keeps it crisp), with PBR maps (normal, roughness, metallic) if the tool offers them. Write a texture prompt in the world's palette: muted, damp, grey-green, nothing saturated, so the model belongs in the fog.
6. **Ultra geometry** only when a hero object at a stop lacks shape detail after remeshing.
7. **Never rig or animate** in Meshy; motion is code.

Costs per Meshy's pricing (check https://docs.meshy.ai/en/api/pricing if numbers look different): a `meshy-7.1` preview is 20 credits, refine 10 (15 for 8K, which the site would throw away). One object with three previews and one texture: about 70 credits.

If the Meshy tools name their options differently, map these settings onto them; the rules stay.

## 4. Into the site

1. Download the GLB to `assets-src/<name>.glb` (git-ignored; the ledger keeps the task id, so it can be downloaded again).
2. `npm run optimize-model -- assets-src/<name>.glb <name> --tris <budget>`. It welds, simplifies only if still over the budget (it warns, because simplifying a textured model can smear its textures; then regenerate at the budget instead), turns textures into webp at most 2048 px (`--texture-size 1024` for objects never seen up close), compresses, writes `public/models/<name>.glb`, and fails when over budget.
3. In the scene, inside the stop's zone:
   - one object: `<Model url="/models/<name>.glb" position={...} rotation={...} scale={...} />`
   - many copies: `<ModelScatter url="/models/<name>.glb" spots={useSpots(...)} color={...} />`
   Always through these: the files are meshopt-compressed and a plain `GLTFLoader` cannot read them.
4. Scale it to the world (metres: a door about 2 m) and set it on the ground with the height function.
5. Keep the model's own textures. The fog and light already pull it into the world's look. Use `color` (one flat colour) only for far-off or repeated objects where a texture adds nothing, or when the textured version clashes and Damir agrees.
6. Add a ledger row in `ai/knowledge/models.md`.

## Budgets

| Object | Triangles |
| --- | --- |
| Building at a stop (mill, chapel, cabin) | 4,000-8,000 |
| Bridge | 3,000-6,000 |
| Boat, cart, well, statue | 1,500-3,000 |
| Animal repeated 100+ times | 800-1,500 |
| Small prop | under 500 |

Each file at most 4 MB (the script enforces it), all of `public/models/` at most 40 MB: it ships with the site, which has 250 MB in total. Textures 2048 px for objects at a stop, 1024 for everything else.

## Check

`npm run build`, then look at the stop in `npm run dev` from its `view` and along the glide to it. With `renderer.info`, the stop stays within the frame budget in `ai/knowledge/engine.md` and the plan.
