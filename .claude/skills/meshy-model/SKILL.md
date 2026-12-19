---
name: meshy-model
description: Decide whether a 3D object for an AKTABYA world should be built in code or generated with Meshy, and if Meshy, make it picture first - Meshy draws a reference picture, Damir approves it, and both the model's shape and its 4K texture are made from that one picture - then bring it into the site within the performance budget. Use whenever a scene needs a building, bridge, boat, animal, statue or other distinct object, whenever the user mentions Meshy, a .glb or a 3D model, and before calling any Meshy tool.
---

# Meshy models

Read `ai/knowledge/models.md` first: the pipeline facts and the ledger of models that already exist. Reusing or recolouring one costs nothing.

> **Every Meshy model is made picture first: picture, then shape from the picture at full detail, reduced here, then texture from the same picture.**
> Never a model straight from a text prompt, never shape and texture in one call, never Meshy's own remesh. No exceptions without Damir saying so.

**Only Damir generates.** Meshy runs on his paid account, which carries the commercial licence. When the Meshy tools are not in this session, or the person you are working with is not Damir, do not generate, and never sign in to Meshy with another account. Instead:
- reuse or recolour a model from the ledger in `ai/knowledge/models.md`, or build the object in code if section 1 allows it;
- otherwise put a simple stand-in from the kit where the object goes, with a comment `// Meshy candidate: <object>, <what it must look like>`, and say so at the end of the work, so Damir can make the real model later.

Sections 1 and 5 and the budgets still apply to everyone.
>
> Why: what Meshy does best is texture, and the texture is only as good as the picture it is painted from. Tested on the mill house, 2026-12-16: from text, a plain grey box with soft lumps; from a picture Meshy drew first, moss in the joints, worn slates, a sagging ridge, real window frames and a plank door, right first time, for 39 credits.

## 1. Code or Meshy

Most of a world is code, and stays code:

| Build in code (`src/kit`) | Generate with Meshy |
| --- | --- |
| Terrain, rock faces, anything that must follow the height function | Buildings: mill house, cabin, hut, a ruin |
| Forests, grass, reeds, ferns: anything in hundreds | Bridges, boats, carts, a well, a statue |
| Water, waterfalls, fog, mist, clouds, sky, light shafts | One animal model to repeat (a sheep), never a herd in one file |
| Particles, smoke, spray, fireflies | Objects with a shape you would recognise from 20 m in fog |
| Rigid moving parts and small motion (shaders, sway, turning, a head that nods) | Animals and figures whose legs or body must move: rigged and animated in Meshy (section 6) |
| Simple shapes: cairns, stone walls, fences, logs, posts | |

Rule of thumb: Meshy when the object is seen within about 40 m of a song's stop, its outline is what makes the place, and getting that outline in code would take more than a page of geometry. Otherwise code. When unsure, ask Damir instead of spending.

Rigid moving parts are separate models, each from its own picture, animated in code: the mill wheel is its own model, turned with `useWorldFrame`. Motion a shader can do stays in the shader: the herd's grazing heads (`graze` on `ModelScatter`) cost nothing per sheep. An animal or figure whose legs or body must really move is rigged and animated in Meshy, as section 6 says (Damir's decision, 2026-12-18).

## 2. Before spending

- Check the ledger for something to reuse.
- Tell Damir, in one message for the whole batch: the objects, the steps below with their credits, the total if everything works first time and the most it can cost. Wait for a yes. The Meshy tools' own cost prompts do not replace this.
- The flow has a stop after the pictures (step 2). A yes for the batch is a yes for the pictures; the shapes and textures wait until Damir has seen the pictures.

## 3. The flow

| # | What | Tool and settings | Credits |
| --- | --- | --- | --- |
| 1 | **Picture** of the object, one per object | `text_to_image`, default model, `aspect_ratio` `1:1`, prompt from the template below | 9 |
| 2 | **Stop. Show Damir all the pictures of the batch** in one page and wait. He drops or redoes the ones he does not like (another step 1). Nothing else is generated before he answers. | | 0 |
| 3 | **Back picture**, only for a simple solid object the camera sees from both sides close up (a bridge it flies under). It made the bridge better and the chapel ruin worse: two made-up views of a complicated shape do not agree, and the shape gets squashed. When unsure, leave it out | `image_to_image` on the approved picture: "the same <object>, seen from the opposite side, same light, same background, same style" | 12 |
| 4 | **Shape** from the picture, at full detail | one picture: `image_to_3d` with `image_url`; with a back picture: `multi_image_to_3d` with `image_urls`, the front first. Both: `ai_model` `meshy-7.5` (the newest; if the tool lists a newer one, use that), `should_texture: false`, **`should_remesh: false`**, **`geometry_resolution: "2k"`**, no `target_polycount`. Comes back with about a million triangles | 25 |
| 5 | **Download the shape** and **reduce it here**, to the budget below | `download_model` on the shape task to `assets-src/<name>-full.glb`; `npm run optimize-model -- assets-src/<name>-full.glb <name> --tris <budget> --for-meshy` writes `assets-src/<name>.upload.glb` | 0 |
| 6 | **Check the reduced shape** from four sides and from above, next to the full one: openings open, nothing filled in, inside walls not torn. Torn means too few triangles: step 5 again with more. Wrong in the full shape too: one more step 4; if that is wrong too, show Damir. | | 0 |
| 7 | **Upload** the reduced shape | `create_upload` (purpose `model`, format `glb`, the exact size), then the PUT it describes | 0 |
| 8 | **Texture** it from the same picture | `texture_model` with `model_upload_id`, `ai_model` `meshy-7`, `texture_image_url` the approved picture, `texture_resolution` `4k`, `enable_pbr: true`, no `texture_prompt`. Meshy lays out the surfaces itself | 10 |
| 9 | **Download** the textured model | `download_model` with the texture task's id, `glb`, saved to `assets-src/<name>.glb` | 0 |

One object costs 44 credits, 56 with a back picture. A redo costs that step again. Budget a batch at "first time" and at "most", with one redo of the picture and of the shape per object.

Why these settings, so nobody "improves" them back:
- **Never Meshy's remesh.** Its remesh to a low triangle count fills hollows and closes openings. Tested on the chapel ruin, 2026-12-17: remeshed to 8,000 triangles, twice a solid block with a rim of stone on top and a blind window; at full detail from the same picture, hollow, with an open window, doorway and bell arch and every stone modelled. Reduced here to 80,000 it still looked the same; at 40,000 the inside walls began to tear, at 20,000 they ripped. Here we see what the reduction does and choose; Meshy's remesh decides blind.
- **The texture goes on the reduced shape.** Meshy paints the mesh that ships, so nothing smears. It takes an uploaded model and lays out its surfaces by itself.
- **Shape and texture are separate calls.** `image_to_3d` textures only at 2K; `texture_model` gives 4K with PBR maps (normal, roughness, metallic). The site scales textures down to 2048 px, which keeps them crisp.
- **The texture takes the picture alone.** `texture_model` takes a picture or a `texture_prompt`, not both. Everything the texture needs, palette included, has to be in the picture.
- **`meshy-7.5`, not smart topology.** Meshy's own tool notes recommend smart topology (`meshy-t3-preview`) for a triangle budget. Tested on the mill house: it made the wrong building, a tidy townhouse with a porch. `meshy-7.5` keeps the character of the picture.
- **Links expire within about a day.** Before using a picture's URL in a later step, call `get_task` on the picture again for a fresh one.

## 4. The picture prompt

Everything the model will look like is decided here. Use this template, filled in:

> Photorealistic reference picture of one single **&lt;object&gt;**, the whole object fully in frame with space around it, seen from slightly above eye level at a three-quarter angle that shows **&lt;the sides that matter&gt;**. **&lt;Shape and age: its parts, what it is made of, the wear: moss in the joints, damp patches, worn edges&gt;**. **&lt;What the scene needs: an arch open right through, a bare wall for the wheel, a lit window towards the camera&gt;**. **&lt;What must not be there: a part that will be a separate model&gt;**. Muted cold palette: grey, grey-green, dark slate, weathered brown wood, nothing saturated. Completely flat, even overcast studio light, no cast shadows, no sun, no highlights. Plain uniform light grey background, no ground, no grass, no plants, no people, no text.

- The last three sentences are what make it work. **Flat light**: a shadow in the picture is painted into the texture and fights the world's own light. **No ground**: a ground becomes part of the model. **Plain background**: anything around the object leaks into the shape.
- The palette sentence is Foggy Valley's. For another world, write that world's palette, still muted: the fog does the rest. A palette is the world's one colour plus black, white and greys, never a second colour of its own (see "Colour" in `ai/knowledge/content-model.md`).
- An animal: side three-quarter view, standing in the pose the code will move (a sheep grazing, head down), legs apart so they come out separate.

Check each picture before showing it: the outline reads at 40 m; nothing is cut off at the edges; no shadows on the ground, no ground. Meshy hands the picture back cut out, on a transparent background: an opening that must stay open (an arch, a window) is transparent in the picture's alpha channel, so test that pixel by pixel instead of judging by eye. Show the pictures on a page, not in a contact sheet pasted on black, where the soft cut-out edge looks like a dark outline that is not there.

Damir's own photos beat any generated picture. Clean them into the format above with `image_to_image` (12) and continue at step 3. Photos from the web only when public domain (CC0), and cleaned the same way.

## 5. Into the site

1. `npm run optimize-model -- assets-src/<name>.glb <name> --tris <budget>`, the same budget as in step 5. The shape is already at the budget, so it only welds, turns textures into webp at most 2048 px (`--texture-size 1024` for objects never seen up close), compresses, writes `public/models/<name>.glb` in this repository wherever it is run from, and fails when over budget.
2. In the scene, inside the stop's zone:
   - one object: `<Model url="/models/<name>.glb" position={...} rotation={...} scale={...} />`
   - many copies: `<ModelScatter url="/models/<name>.glb" spots={useSpots(...)} />`
   Always through these: the files are meshopt-compressed and a plain `GLTFLoader` cannot read them.
3. Scale it to the world (metres: a door about 2 m) and set it on the ground with the height function. Meshy models come about 2 units across, centred on their middle.
4. Keep the model's own textures; that is what they were made for. `color` (one flat colour) only for objects too far away to show a texture.
5. Look at it from the stop's `view`. A texture nobody can see is wasted: if the object is only an outline in the fog from there, move the object or the camera closer.
6. Add a ledger row in `ai/knowledge/models.md`, and the picture prompt under Prompts there, so the look can be made again.
7. **Label everything the batch made "Aktabya" on meshy.ai**, so Damir can filter for it (filter, My Labels): every picture, shape, texture, rig and clip, the failed tries too. The Meshy tools take no label, so it is done in the website: on each card, the `...` menu, Add Label, Aktabya. Check it with the filter set to Aktabya. If a label does not stick (on 2026-12-18 the chip closed the menu and saved nothing for the rigged sheep's tasks), end the work with the list of task ids still unlabelled, so Damir can label them himself. Never put the band's name in a picture prompt to make it searchable: the picture paints what the prompt says.

## 6. Rigging and animating (animals, figures)

For an animal or figure whose legs or body must move: walking, grazing with a step now and then, turning, lying down. A head nod alone is cheaper in the shader (`graze`).

| # | What | Tool and settings | Credits |
| --- | --- | --- | --- |
| 1 | The model, made by sections 3 and 4 as always, **meant for rigging from the picture on**: a figure in a T-pose; an animal standing square on all four legs, head level, every leg clear of the body and of the others all the way up, no fleece, fur or tail hanging over them. A model made for standing still usually cannot be rigged: the grazing sheep, head down, fleece over its legs, was refused (`limbs_not_separated`, 2026-12-18). Rig the **textured, reduced** model (its `texture_model` task): what gets rigged is what ships, and `rig_model` takes at most 300,000 faces | | |
| 2 | **Check** it can be rigged, and as what | `check_rigging` on that task; its answer gives `animation_type` (`quadruped` for an animal) | 1 |
| 3 | **Rig** it | `rig_model` with that `animation_type`. Comes with walking and running | 5 |
| 4 | **Pick the actions**: a quadruped rig plays only quadruped actions | `list_animations` with `rig_type` `quadruped` (or `biped`); look at the previews | 0 |
| 5 | **Animate**: one clip per call, the actions played one after another | `animate_model` with the rig task and up to 10 `action_ids` | 3 per action |
| 6 | **Download** the rigged model and each clip | `download_model`, `glb`, to `assets-src/<name>-rigged.glb` and `assets-src/<name>-<action>.glb` | 0 |

Tell Damir the actions and credits first, as in section 2 (a sheep with three actions: 1 + 5 + 9 = 15 credits).

Into the site:
- A rigged model is a skinned mesh, and a skinned mesh cannot be instanced: one draw call per animal, over the frame budget for a herd. So the clips are baked into a texture and played in the vertex shader of the instanced herd: `npm run bake-vat -- <name> 15 assets-src/<name>-<clip>.glb ...` (one file per clip, as `animate_model` gives them) writes `public/models/<name>.vat.bin` and `.vat.json` and `assets-src/<name>-vat-source.glb`; then `npm run optimize-model -- assets-src/<name>-vat-source.glb <name> --tris <budget> --texture-size 1024` makes the model, keeping each vertex's number (`_VATINDEX`). In the scene: `<ModelScatter url="/models/<name>.glb" spots={...} animate={{ clips: { graze: 3, idle: 1 } }} />`, the weights saying how often each clip is picked; every animal plays one after another at its own pace, crossfaded (`src/kit/vat.ts`). The sheep: 204 animals, 2 clips, one draw call, 977 KB of texture.
- A few clips played whole, start to end, read as a routine the whole herd rehearsed: Damir saw it at once. `Choreography` therefore plays random stretches of each clip at a pace of their own, holds some poses for seconds, and the scene mixes in still animals of another model (the meadow: a third `sheep-still`). `test/vat.test.ts` checks the herd stays varied and never reads frames outside a clip.
- Bake only the clips the scene plays (15 frames a second is smooth, the shader blends between frames). A clip whose last frame is not its first (Fawn-Sniff ends standing, starts with the head half down) is fine: every hand-over is a crossfade.
- An action that walks plays on the spot (the root does not move): an animal that walks needs its place moved along with it, which the herd does not do yet.
- A single animal close up may be a plain clone with an `AnimationMixer` instead; one is cheap, a herd is not.
- Ledger: the rig and animation tasks and their credits go in the model's row, and they get the "Aktabya" label like everything else (section 5, step 7).

## Budgets

What a graphics card struggles with is the whole picture: the frame budget is about 1.5 million triangles (`ai/knowledge/engine.md`), and terrain and forest take most of it. One object at a stop is a small part of that, so spend triangles where the camera looks: the reduction in step 5 shows where a shape starts to suffer, and the budget is the lowest count that still looks like the full shape.

| Object | Triangles |
| --- | --- |
| Building or ruin at a stop, the camera close by or inside | 30,000-80,000 |
| Bridge | 20,000-40,000 |
| Boat, cart, well, statue, mill wheel | 10,000-20,000 |
| Animal repeated 100+ times: the herd counts, keep it under 300,000 | 1,500-2,500 |
| Small prop | under 2,000 |

Each file at most 4 MB (the script enforces it), all of `public/models/` at most 40 MB: it ships with the site, which has 250 MB in total. Textures 2048 px for objects at a stop, 1024 for everything else. Check the stop's triangles in the browser after adding a model.

## Check

`npm run build`, then look at the stop in `npm run dev` from its `view` and along the glide to it. With `renderer.info`, the stop stays within the frame budget in `ai/knowledge/engine.md` and the plan.
