---
name: add-song
description: Add a song to an AKTABYA album, with its audio and its camera stop in the album's world. Use when the user wants to add, release, announce or tease a song, change a song's text, links or date, or move where the camera stops for a song.
---

# Add a song

Read `ai/knowledge/content-model.md` first.

1. **Pin down the facts.** Album folder (`ls src/releases`), song title, release date. A future date is fine: the song shows as "Out <date>" and its audio stays silent until then. Ask for what is missing; do not invent titles or dates.

2. **Create the file.**
   ```
   npm run add-song -- <album> "<Title>" <YYYY-MM-DD>
   ```
   It picks the next track number and prints where the mp3 goes. If the track belongs earlier in the album, rename the file's number prefix; the link is the part after the number and does not change.

3. **Audio.** The mp3 goes at `public/audio/<album>/<NN-slug>.mp3` with exactly that name. If the user gave a file with another name, copy it to that name. Uncomment the `audio:` line in the song file. Never put audio anywhere else. Set `length` to the mp3's length (`'3:42'`): the timeline draws each song as wide as it is long, and `npm test` fails when `length` and the mp3 differ by more than 2 seconds. `add-song` fills it in when the mp3 is already in place. For the world to answer the song's drums, ask the user for its drum part exported from the DAW as MIDI, from the same start as the mp3, and put it at `src/releases/<album>/songs/<NN-slug>.drums.mid`; without it the world does not move to that song. The workflow makes the envelope (`<NN-slug>.music.json`) from the mp3 and the drums file. To see it locally, run `npm run music <album>/<slug>`: it prints the drum notes it found and whether the MIDI lines up with the mp3 (a warning names the offset); commit the envelope with the mp3.

4. **Texts and links.** Fill `tagline` and `links` from what the user gave. A link without `href` shows as a dimmed button, which is right for "coming soon".

5. **Camera view.** A song's `view` is where its subject is seen best; the camera passes it in the middle of the song, and the song's checkpoint (where its title shows) is placed on the way to it by the engine (`centred`). Without `view` it sits on the straight line between its neighbours, which can cut through a hill. Place it:
   - `npm run dev`, open `/#<album>/<slug>`, look at the stop.
   - If you can drive a browser: fly with F (WASD, Q/E, drag), press K, read the copied view from the console (`[camera] {...}`), paste it as `view:`.
   - If you cannot: propose a `view` from the neighbouring songs' views and the scene's free corridor in `Scene.tsx`, then ask the user to check it with F and K.
   - Add `via` points only when the straight flight from the previous stop crosses terrain or objects.
   - In a big world with a camera test (Foggy Valley), `npm test` tells you if the new way cuts through the ground or a model.

5b. **Light and text colour** (optional). If the album's light changes along it, give the song its `atmosphere`: only what differs, close to its neighbours, since it blends. If the place behind the title is dark, give it a light `ink` (contrast at least 4.5 to 1).

6. **Check.** `npm test`, `npm run build`, then look at `/#<album>/<slug>`: the text reads against the sky, the camera is not inside anything, the previous and next stops still look right, and the glide from the song before arrives without a jolt.

7. **Publish.** Commit the song file and the mp3 together and push to `main`. The workflow (`.github/workflows/site.yml`) uploads the audio before it publishes the site.
