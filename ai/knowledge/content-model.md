# Content model: albums and songs

## Files

```
src/releases/foggy-valley/        folder name = album slug = link #foggy-valley
  release.ts                      defineRelease({...})
  Scene.tsx                       default export: the 3D world
  songs/01-arrival.ts             defineSong({...}); 01 = track number, arrival = link #foggy-valley/arrival
  songs/01-arrival.drums.mid      optional: the song's strikes, from the DAW (the world's rhythm, see Reacting to music)
  songs/01-arrival.music.json     made by `npm run music` (and in CI): the song's envelope, read by the site
  cover.jpg                       optional: the band's artwork on the start page, square (.png, .webp too)
  snapshot.jpg                    still of the world, `npm run snapshots`; the start page's cover until there is a cover.jpg
public/audio/foggy-valley/01-arrival.mp3
```

- Discovery is by glob in `src/engine/releases.ts`. There is no list to update.
- A leading underscore hides a folder (`_foggy-valley/`) or a song file (`songs/_04-draft.ts`). `add-song` still counts hidden files when it picks the next number.
- Song files must match `NN-slug.ts`, or the site throws at startup with the file name.
- Albums are ordered by `date` (`band.order` in `src/site.config.ts`), songs by track number. The start page's covers and Play all follow the same order.
- Covers are found by glob in `src/ui/covers.ts`: `cover.*` before `snapshot.*`. Neither: the world's sky. A snapshot or the sky gets the band's kolovrat and the title, small, over it (`Cover` in `src/ui/Start.tsx`: the band's font and the release's `ink`, on a band of `scrimOf` its sky); a `cover.*` is shown untouched.

## Colour

AKTABYA's look is deliberate, and colour is the strictest part of it: **one colour, plus black, white and greys.** That is the rule in nearly every picture. Two colours (still with black, white and greys) is the very rare maximum, never more. Black, white and greys never count as colours and may always stand next to the one colour.

- It holds for everything in a picture: sky, sun, fog, ground, water, models and their textures, glows and lanterns, particles, the texts' `ink`.
- Each picture keeps to it: a stop, every moment of the glide and of a jump, the start page's covers. An album may move its colour along the way with songs' `atmosphere`, as long as no picture ends up with more.
- When something is brightened it must stay its own colour. Too bright goes towards white, never into another colour (amber must not become yellow). Nothing that reacts to the music ever changes a colour, only brightness, density and movement.
- Muted, not saturated: the fog does the rest.
- **Departure (`src/releases/departure/`) is relaxed** (Damir, 2026-12-21): a painted-anime voyage cannot carry its skies in one colour. There, two colours in a picture is the normal case, not the rare one; more than two only at a stop Damir signs off by name. The deck's interior is dark greys and steel (Damir chose dark over white on 2026-12-21), so it never uses up a colour: both go to what is outside the window. The exceptions are in the picture Damir chose for the towers (2026-12-23, replacing "no screens"): a brass rail, amber lamps, hazard stripes, teal screens and the astronaut's red and blue straps, all of it out of the normal view. Every other world keeps the rule above, and Departure is no precedent for them.

## Paintings outside Departure's window

Each place is a square painting Damir makes in Gemini (2048 px: no window, ship, people or text, few stars, two colours, a dark gap in the middle to fly into). `python tools/pictures/bake.py nebula <painting> <name>` writes `public/pictures/departure/<name>.webp` and `<name>-map.png`, how it flows (along the brush strokes) and what is near. `Outside.tsx` moves it: gas flowing in two overlapping turns, near parts growing faster, the zoom driven by the song. `unfilmed` cancels the compositor's film curve, so it shows as painted. Earth leaves by pitching up: a painting has an edge at its sides, but only dark sky at its top. About 0.3-0.6 MB and 25 MB of graphics memory each: with many places, load only the neighbours.

- **It must move all the time** (Damir, 2026-12-22: a still nebula is "static and dull"). Judge a place by frames seconds apart, not by one still. The nebula has `alive` (gas banks cut from the painting rushing past, wandering light, flashes, a slow roll). Earth starts at 2.6 times its painted size and shrinks to 1 with the song and with the clock; below 1 the window would show the painting's edge, so its face also draws together towards the horizon without end.
- **Not every place is a painting.** Song 2 is the album's first world in real 3D (`RingedWorld.tsx`: clouds; `PaintedPlanet.tsx`: planet, ring, moon; `Belt.tsx`: asteroids), drawn as an anime background: flat tones with hard edges, warm brown night and violet-grey shadows instead of black, ink around the 200 big rocks. The target was a picture Gemini painted over a screenshot of it (2026-12-23). Its colours go through `asPainted` / `unfilmed` (`paint.ts`), so they show as picked; keep the palest ones under about 95% white, or their glow spills onto the dark rocks in front. Damir asked for that picture back by name (2026-12-22), so its sand, pink and blue stand although they are more than two colours. Whatever flies past must stay in front of the wall (z below -14) and outside the window's radius, or it comes into the hall.
- The hall's floor is full of people (`People.tsx`), seen only when dragging: groups that talk in turns, loners at the window, walkers. Three draw calls (figures, ink, shadows), none while the floor is out of sight; the limbs move in the vertex shader. `GROUPS` and `WALKERS` set how many.
- **The deck is painted like an anime background** (`steel.ts`; Damir's Gemini pictures of 2026-12-23): no scene lights, everything uses `useSteel` (three flat tones, brushed, inked seams through a `pattern` in GLSL) and `useOutline` with `forOutline` hulls. `uWindow`, worked out in `Deck.tsx` from what is outside, lights all of it. A new thing on the deck uses these, never a standard or toon material.
- **The astronaut** (`Astronaut.tsx`) stands for the whole album on a short bridge between two towers with desks (`Tower.tsx`, places in `TOWER` in `window.ts`), back to us, breathing and looking round. **The normal view is the window alone** (Damir, 2026-12-23): bridge, astronaut, desks and crowd all lie under its lower edge and show only when the visitor drags. Check that with the mouse in the lower corners (the camera sways with it). Phones held upright get a wider lens and see a little more. The way out passes 3 m over her head.
- A song may turn the sun for its place (`atmosphere.sun`); the steel is then darkened in `Deck.tsx`, or the interior goes white.

## Album (`Release` in `src/engine/types.ts`)

Texts (`title`, `type` single|ep|lp, `date`, `tagline`, `links`), looks (`ink`, `align`, `atmosphere`), `arrival` transition, `pace`, `glide`, `sound.ambience`, `scene`, and the camera's way through: `arrive: View[]` and `leave: View[]`, each at least one view.

Two fonts for titles (Damir, 2026-12-22). The band name, every album title (in the worlds and, small, on the covers) and the kolovrat (U+E000) are in the band's own font, Aktabya (`public/fonts/`, built by `tools/font/`). Song titles are in Anybody, narrow (width 72%, weight 640: Foggy Valley's old cut), the same for every album: no per-album lettering.

- `pace` scales all of the world's scrolling: 1 normal, below 1 less, above 1 more. Foggy Valley uses 0.85, because twelve songs and 23 `via` points made 36 screens.
- `react` (`{ fog, motion }`, each 0 to 1, default none): how much the world answers its songs' strikes. `fog`: each kick drives a wall of fog at us; `motion`: a gust bends the pines, the birds are scared, waves roll over the water. Foggy Valley has both at 1.
- `atmosphere.paint` (0 to 1, default 0) paints the picture over (a Kuwahara filter, see "Painted look" in `ai/knowledge/engine.md`); `atmosphere.paintNear` is its share on near things (default 0.35). No world uses it now.
- `atmosphere.fog.base` is the height where the fog is at full `density`; it thins with `height` above it and thickens below. Default 0. Worlds that climb move it up per song (see Song).

## Song (`Song`)

`title`, `date`, `tagline`, `links`, `audio` (path under `public/`), `length` (`'3:42'`, default 3:30: the song's width on the timeline, and the camera's clock while the mp3 cannot tell; with an mp3 it must match it, `npm test` checks), `view` (where the camera stops), `via` (views passed on the way from the stop before), `atmosphere`, `ink`.

- `atmosphere` changes the album's light and air at this song, only what it names (`{ fog: { base: 145 }, sun: { color: '#efc4a0' } }`). It blends with the stops around it as the camera moves, so neighbouring songs should not differ wildly. Use it to keep the fog with a camera that climbs, and to move the light along an album (Foggy Valley goes from morning to dusk to cold blue to a low sun above the clouds).
- `ink` is the text colour at this song, where the album's would not read against the place: light ink for a dark song. Check the contrast behind the title (at least 4.5 to 1); in Foggy Valley the woods, the chapel and the gorge need it.

- `drums` (`{ bpm, firstNote }`): how the song's `.drums.mid` sits on its mp3, when the file's own tempo or start is off: `bpm` replaces the file's tempo, `firstNote` is where its first strike falls in the song (seconds). Hungry Soil has `bpm: 123.5` (FL Studio writes its 6/8 at 247 as 247 quarter notes, see gotchas).
- A song with a future `date` shows "Out <date>" and its audio does not play.
- A song without `view` is placed on the straight line between the stops around it, evenly spaced (`fillViews` in `layout.ts`). Fine to start with; straight lines can pass through hills, so place it properly before release.

## Scroll layout (`src/engine/layout.ts`, numbers in `SCREENS`)

Per world, in screens of scroll, times `pace`: album title 1.25, then for each song travel 1 (+0.4 per `via` point) and a stop of 1, then leave 1. Half a screen on each side of a world belongs to the transition to its neighbour.

- Adding a song makes its world longer and does not move the stops before it. Links to songs stay valid.
- Text shows only while the camera is at the album title or at a song; nothing shows while travelling.
- At a stop the camera creeps 5% (at most 5 m) towards its target, so it is never dead still. While the song plays (with sound off or without an mp3, on a clock of its length) it also glides on towards the next song's `view`, setting off and arriving gently, and reaches it as the song ends; so a song's `view` is where the previous song's glide ends too. See Glide in `ai/knowledge/engine.md`.

## Placing a view

A song's `view` is where its **subject** is seen best (the open grave, the mill, the chapel window), not where the song starts. The engine (`centred` in `layout.ts`) puts each song's checkpoint (where its title shows and its glide begins) on the way from the subject before it, so the camera passes each subject in the middle of its song and always looks ahead along the way. Place `view`s at the subjects, `via`s only where the straight flight between them would cut through something; the checkpoints follow.

- **How fast a song flies** is its way divided by its length: a `view` close to the ones around it makes a long song stand still. Arrival (3:31) once covered 20 m, 0.09 m/s, and Damir asked for travel (2026-12-23); it now starts 500 m up the river from the lantern boat and flies 409 m at 1.9 m/s. Aim for 1-3 m/s with the real length. The 40-second placeholders fly at 3-12 m/s and slow down by themselves when their mp3 comes.
- **`startsAt`** (0.05 to 0.95): how far along the way from the subject before to its own a song starts, when the automatic balance is wrong. The balance ignores lengths, so a short song next to a long one can take half of a long stretch: without `startsAt: 0.75` Lantern (0:40) took 420 m and Arrival ended before the lantern was in sight.


`npm run dev`, open the song (`/#album/song`), press F to fly (WASD, Q/E, Shift, drag), K copies `{ position, target, fov: 55 }` to the clipboard. Paste as the song's `view`, or into `arrive`/`leave`.

Keep the camera's way clear. Small worlds keep a free corridor in their `Scene.tsx`. Big ones derive it from the songs' views: Foggy Valley's `corridor.ts` (`toCamera(x, z)`, metres to the camera's way) keeps trees, stones and sheep off it, and moves with any view that is moved. Its tests check the whole way stays 2 m above the ground (`terrain.ts`) and the water, and 1 m from every model placed in `places.ts`; a view or `via` that cuts through a hill or a wall fails `npm test` with the place and the song.

## A big world (Foggy Valley as the example)

```
src/releases/foggy-valley/
  terrain.ts    the height function for the whole world, pure (no Three.js), so tests can use it
  places.ts     where each model stands: position, turn, scale; level ground under buildings (PADS)
  corridor.ts   the camera's way, from the songs' views
  Scene.tsx     ground in 400 m chunks, water, forest, one Zone per stop
  zones/        one file per stop: Bridge.tsx, Mill.tsx, Meadow.tsx, ...
```

A new stop is a song (`add-song`), a `view` and `via`, a zone file, and a line in `PLACES` in `Scene.tsx` with its centre and reach.

## Crows

`<Crows>` (`src/kit/Crows.tsx` draws them, `src/kit/crowLife.ts` is what each does, pure, tested). Damir, 2026-12-25: they looked "like wooden figures nailed" and must not move in step. Taken from film of wild crows (Wikimedia Commons: "Bois de Vincennes, Carrion crow cawing and bowing", "... Carrion crows vocalizing", and the hooded crow on a treetop of 2022-10-01, Ljubljana), measured frame by frame:

- **Stillness is most of it.** The head jumps to a new place in 0.07 to 0.2 s (also the measured range for pigeons, chickadees and peafowl) and is then held dead still for 1 to 4 s, against the horizon, whatever the body does. A head that glides slowly looks like a toy.
- **A call is a bow of the whole body**, from about 38 degrees up to 4, every 0.71 s (0.4 s down, 0.3 s up), the bill open on the way down, the tail fanned on the way up, the last bow held. No sound goes with it.
- **Most acts end in a wing shuffle:** wings half open and back within 0.3 s.
- Ten acts (`ACTS`: preen, shuffle, peer, tall, call, hop, rouse, wipe, stretch, bow). Each crow has its own taste for them, its own pace, breath and sleepiness, all from its seed; none begins what another began in the last 1.2 s (`APART`). About a third of them are busy at any moment.
- After a crash they stay on their guard: only looking, stretching tall, hopping and shuffling for 5 to 16 s after landing.
- A new act is a function of the time since it began that starts and ends at nothing (`during`), so it can be laid over any pose; the test fails if any part of a crow ever jumps.
- `flat: true` on a perch for a wall or roof: the tail lies along the top instead of going into the stones.

## Reacting to music

Damir's rules (2026-12-20): the world answers only the rhythm, the strikes he chooses, at once (within 10 ms of being heard), never the loudness, never the light, and no colour changes. There is no flash limit: he rejected the 3% rule and WCAG; the visitor's reduced-motion setting still turns it all off.

- **The strikes come from a MIDI file per song**, `songs/<NN-slug>.drums.mid`, exported from the project the mp3 was bounced from. Only its notes count (markers were tried and dropped on 2026-12-21: too much work in the DAW for what a note already says): each drum has its own part of the world (Damir, 2026-12-23): **kick 35/36 the fog**, **snare 38/40 the trees**, **crash 49/57 the birds**, **ride 51/53/59 a wave over the water** (its own note since 2026-12-24; hi-hats, china and splash do nothing: a hi-hat would move it all the time). **No drum stands in for another** (Damir, 2026-12-24): a song without snares leaves the trees still, so he can make one that moves nothing but the fog, in one chosen place. Hungry Soil's pivotal snares are still on 36, from when only kicks counted: its trees stand still until its file is exported again with them on 38. Velocity is the strength; a kick's length times 10 (`FOG_LENGTH`) is how long the fog takes to come back. A song without the file does not move its world.
- **Everything comes from ahead at us** (Damir, 2026-12-24: "the force that opposes the subject, the entire album is about struggle"). Each strike remembers where the camera stood and looked when it was heard (`startOf` in `atmosphere.ts`) and keeps its way through the world. **Every strike starts somewhere else**, by chance between a nearest and a furthest (`near` and `from`: fog 35 to 80 m, trees 25 to 90, water 20 to 55), near, middle and far as often, never twice in a row at about the same place, and the same each time a song is played (`placeOf`, `startAt`; Damir, 2026-12-25: all of them from the furthest away, 110, 120 and 75 m, was too far and always the same). It shows there on the beat; the gust reaches us within 0.3 s, the wave after 1.5 to 4 s, and no longer at a time a note can be set for. The strike itself is the moment that counts. Before, the fog and the trees made way for us, which says the opposite.
- **What a strike does** (`src/engine/music.ts`, `atmosphere.ts`, `kit/Pines.tsx`, `kit/Water.tsx`): a wall of fog that stands up on the beat, hides what is behind it and leaves clear air until the fog flows back, and rolls at us but drowns as it comes: half of it is gone every 9 m, and it gets wider and softer (`FRONT.fade`; Damir, 2026-12-25: walls that kept their strength outshone the next strikes, because a wall covers more of the picture the nearer it is, so the fog no longer followed the rhythm; for the same reason one that starts nearer is thinner by as much and drowns sooner, `frontShape`, or its place would count for more than its velocity). A kick at velocity 127, nothing less, is the big one (`LIFT`; Damir, 2026-12-25, for the last kick of Hungry Soil): no wall, but nearly all the fog cleared on all sides from above, the mountain tops at once, down to us in 0.18 s, the ground last; it comes back over the note's length times 10 like after any kick; a gust through the pines that bends each one our way as it gets there, fanning out to the sides, because a tree bending straight at the camera hardly seems to move (`SWAY`, `speed`); every bird of `<Birds>` bolting its own way, then the flock gathering again (`SCARE`: back in 7 s plus 10 times the note's length, 20 s at most; crashes within 2.5 s of the one that scared them add nothing); `<Crows>` live their own lives on their perches until then (see Crows), then bolt in all directions, each its own, darting about in fright, and land again (Damir, 2026-12-24: "they are afraid and run erratically"; Hungry Soil: on crosses and the wall, `CROWS` in `zones/Graveyard.tsx`). Every crash is also a blow (`BLAST`): it shoves each bird of the flock away from the listener and each crow any way at all (`scatter`), off its course and without turning it, tumbles it and throws its wings up, before it works its way back (Damir, 2026-12-24: pushed by an invisible force, not just scared). Birds in the air finish their flight through a pause, a seek or the song's end (`fly` in `music.ts`), and the waves roll on; on water each stroke of the ride starts one long crest somewhere ahead of the camera that rolls towards us and past, really lifting the surface, as high as the velocity, broader for a longer note (`SURGE`). It replaced rings spreading from points (Damir, 2026-12-24: "pebbles thrown in a small puddle, not a force moving water in a large lake"). Trees, water, birds and fog each keep their own list of latest strokes, so busy hi-hats cannot push a snare out while the trees still swing.
- `npm run music` reads the file into the envelope and prints the strikes and where they fall in the song. Tuning numbers, all in `music.ts`: `FRONT`, `LIFT`, `FOG_LENGTH`, `SWAY`, `SURGE` and `SCARE`.
- **Tree sandbox** (`npm run dev`, `/sandbox.html`; `src/sandbox/`, not in the build): draw kick, snare, crash and ride notes with a length and a velocity on a looping timeline and see fog, pines, birds and a lake answer, drawn by the site's own Stage. The picked drum has its own dials (kick `FRONT`; `LIFT` has none, a note at 127 shows it; snare `SWAY`, ride `SURGE`; the crash has none yet), which change them as it runs; "Copy notes and settings" gives the text Damir pastes back, and its JSON lines go into `SWAY`, `SURGE` and `FRONT` as they are. Damir's settings of 2026-12-24: a small throw (5%) that takes 0.26 s to lean out, a quick shiver (1.85 a second) that goes on for up to 20 s, hard notes far more than soft ones (`curve` 3.4), the tree held for the whole note (`hold` 100%), the gust fast (320 m/s). They replaced a heavy, slow swing (throw 23%, 0.55 a second, settling 0.45, `hold` 5%). `chaos` was his objection to the version where all trees swung alike: the strike stays together, then every tree has its own speed (tall ones slower), settling, wobble and sideways drift.

