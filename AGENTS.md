# AGENTS.md

AKTABYA is a band website. Every album is a 3D world (Three.js through React Three Fiber), every song a stop inside it, and scrolling flies the camera from song to song and from one world into the next. It is a static Vite build: no server, no database, no API. The site is hosted on Azure Static Web Apps and the mp3s on Azure Blob Storage, and every push to `main` publishes both through the GitHub Actions workflow `.github/workflows/site.yml`; every pull request gets a preview site of its own.

## Before you change anything

Read the one file that matches the task, then the code you are about to change:

| Task | Read first |
| --- | --- |
| Adding or editing a song or an album, placing the camera | `ai/knowledge/content-model.md`, and use the `add-song` or `new-album` skill |
| Engine: scroll, camera path, transitions, sound, texts, timeline | `ai/knowledge/engine.md` |
| A 3D object for a scene (building, bridge, boat, animal, prop), anything with Meshy or a .glb | `ai/knowledge/models.md`, and use the `meshy-model` skill |
| Hosting, deploy workflow, Azure resources, costs | `ai/knowledge/azure.md`, `infra/README.md` |
| Anything that failed in a surprising way | `ai/memory/gotchas.md` |

`README.md` is the guide for the people adding songs. Keep it true when you change how that works.

## Map

- `src/releases/<album>/` content: `release.ts` (album, sky, way in and out), `Scene.tsx` (the world), `songs/NN-slug.ts` (one per song)
- `src/kit/` building blocks for scenes: terrain (whole or in chunks), water, waterfalls, trees, rocks, walls, fog, clouds, light, models, scatter, and `Zone` and `Within` for big worlds (list in `README.md`)
- `src/engine/` everything else: `layout.ts` and `route.ts` are pure maths with tests, `Stage.tsx` renders, `sound.ts` plays
- `src/ui/` the HTML on top: gate, header, album and song texts, timeline
- `scripts/` `new-album` and `add-song`
- `public/audio/<album>/` the mp3s. Served locally from here; on the deployed site from storage
- `public/fonts/` the band's own font, Aktabya; `tools/font/` the Python that builds it from the band's drawings (`tools/font/README.md`)
- `infra/main.bicep` the Azure resources; `.github/workflows/site.yml` the deploy
- `ai/plans/` plans for bigger pieces of work, written to be handed to a session as they are
- `ai/` this AI setup: `knowledge/` facts, `memory/gotchas.md` surprises, `skills/` step-by-step workflows (`add-song`, `new-album`, `meshy-model`). Tools that cannot load skills can read `ai/skills/*/SKILL.md` directly. `npm run sync-ai` copies skills and settings into `.claude/` for Claude Code

## Rules

- Content changes stay in `src/releases/`, `public/audio/` and `src/site.config.ts`. Touch `src/engine/` only when the task is about the engine.
- Use the scripts to create albums and songs; they get the numbering, links and audio paths right.
- Never put mp3s in the site build: the Static Web Apps Free plan caps the site at 250 MB. Audio goes through `audioUrl()` in `src/engine/releases.ts`.
- No server, database or paid Azure resource beyond what `infra/main.bicep` makes without asking first. The subscription is a $50 a month practice credit, and AKTABYA runs there as a free practice deployment: keep it on Free plans.
- 3D objects: code first. Meshy only as the `meshy-model` skill says, and always picture first (Meshy draws a picture, Damir approves it, shape and texture are made from it); never a Meshy call that costs credits before telling Damir what and how much, and every model recorded in the ledger in `ai/knowledge/models.md`.
- New npm dependencies need a reason the existing ones cannot cover.
- Colour: one colour plus black, white and greys in any picture; two colours at the very rare most, never more. Anything brightened stays its own colour. See "Colour" in `ai/knowledge/content-model.md`.
- Every world must keep working without WebGL and with reduced motion (see `ai/knowledge/engine.md`).

## Done means

1. `npm test` and `npm run build` pass.
2. Anything visual (a scene, a camera view, a text, the timeline) has been looked at in the browser: `npm run dev`, open `/#album/song`. Code that compiles can still be a black screen or a camera inside a hill.
3. Knowledge written back: a new durable fact goes into the matching `ai/knowledge/` file, a surprise that cost time into `ai/memory/gotchas.md` (dated, newest first, the file stays under 150 lines; merge or drop stale entries rather than letting it grow). Skip it when nothing durable was learned.

## Style

Direct and technically accurate. Answer first, then why. Push back on a flawed request instead of going along with it. Say "I do not know" rather than guess. No emojis.
