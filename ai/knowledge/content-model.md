# Content model: albums and songs

## Files

```
src/releases/foggy-valley/        folder name = album slug = link #foggy-valley
  release.ts                      defineRelease({...})
  Scene.tsx                       default export: the 3D world
  songs/01-first-light.ts         defineSong({...}); 01 = track number, first-light = link #foggy-valley/first-light
public/audio/foggy-valley/01-first-light.mp3
```

- Discovery is by glob in `src/engine/releases.ts`. There is no list to update.
- A leading underscore hides a folder (`_foggy-valley/`) or a song file (`songs/_04-draft.ts`). `add-song` still counts hidden files when it picks the next number.
- Song files must match `NN-slug.ts`, or the site throws at startup with the file name.
- Albums are ordered by `date` (`band.order` in `src/site.config.ts`), songs by track number.

## Album (`Release` in `src/engine/types.ts`)

Texts (`title`, `type` single|ep|lp, `date`, `tagline`, `links`), looks (`ink`, `align`, `lettering`, `atmosphere`), `arrival` transition, `pace`, `sound.ambience`, `scene`, and the camera's way through: `arrive: View[]` and `leave: View[]`, each at least one view.

## Song (`Song`)

`title`, `date`, `tagline`, `links`, `audio` (path under `public/`), `length` (`'3:42'`; only used while the mp3 cannot tell, default 3:30), `view` (where the camera stops), `via` (views passed on the way from the stop before).

- A song with a future `date` shows "Out <date>" and its audio does not play.
- A song without `view` is placed on the straight line between the stops around it, evenly spaced (`fillViews` in `layout.ts`). Fine to start with; straight lines can pass through hills, so place it properly before release.

## Scroll layout (`src/engine/layout.ts`, numbers in `SCREENS`)

Per world, in screens of scroll, times `pace`: album title 1.25, then for each song travel 1 (+0.4 per `via` point) and a stop of 1, then leave 1. Half a screen on each side of a world belongs to the transition to its neighbour.

- Adding a song makes its world longer and does not move the stops before it. Links to songs stay valid.
- Text shows only while the camera is at the album title or at a song; nothing shows while travelling.
- At a stop the camera creeps 5% (at most 5 m) towards its target, so it is never dead still. While the song plays (with sound off or without an mp3, on a clock of its length) it also glides on towards the next song's `view`, arriving as the song ends; so a song's `view` is where the previous song's glide ends too. See `ai/knowledge/engine.md`.

## Placing a view

`npm run dev`, open the song (`/#album/song`), press F to fly (WASD, Q/E, Shift, drag), K copies `{ position, target, fov: 55 }` to the clipboard. Paste as the song's `view`, or into `arrive`/`leave`. Keep the camera path clear of trees: scenes keep a free corridor (see each `Scene.tsx`, e.g. `Math.abs(x - 4) < 16` in foggy-valley).
