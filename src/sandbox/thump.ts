import type { Note } from './notes';

/** Plain drum sounds for the sandbox's notes: as loud as the velocity, as long as the note. */
export class Thump {
  private ctx = new AudioContext();
  private noise = this.hiss();
  on = true;

  /** Plays the notes that start within the `dt` seconds from `clock`. */
  play(notes: Note[], loop: number, clock: number, dt: number) {
    if (!this.on) return;
    void this.ctx.resume();
    const from = clock % loop;
    for (const n of notes) {
      const wait = (n.start - from + loop) % loop;
      if (wait < dt) this.hit(this.ctx.currentTime + wait, n);
    }
  }

  private hiss() {
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
    const values = buffer.getChannelData(0);
    for (let i = 0; i < values.length; i++) values[i] = Math.random() * 2 - 1;
    return buffer;
  }

  private hit(at: number, note: Note) {
    if (note.drum === 'kick' || note.drum === 'snare') this.tone(at, note);
    if (note.drum !== 'kick') this.rattle(at, note);
  }

  /** The snare's wires, or the whole crash or ride. */
  private rattle(at: number, { drum, velocity, length }: Note) {
    const crash = drum === 'crash';
    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = drum === 'ride' ? 7500 : crash ? 4500 : 1400;
    const level = this.ctx.createGain();
    const end = at + (crash ? Math.max(1.6, length) : Math.max(0.16, length));
    level.gain.setValueAtTime((crash ? 0.25 : 0.4) * (velocity / 127) ** 1.5, at);
    level.gain.exponentialRampToValueAtTime(0.0005, end);
    source.connect(filter).connect(level).connect(this.ctx.destination);
    source.start(at);
    source.stop(end + 0.02);
  }

  private tone(at: number, { drum, velocity, length }: Note) {
    const snare = drum === 'snare';
    const tone = this.ctx.createOscillator();
    const level = this.ctx.createGain();
    const end = at + (snare ? 0.12 : Math.max(0.15, length));
    tone.frequency.setValueAtTime(snare ? 260 : 150, at);
    tone.frequency.exponentialRampToValueAtTime(snare ? 180 : 52, at + 0.07);
    level.gain.setValueAtTime(0.0001, at);
    level.gain.exponentialRampToValueAtTime((snare ? 0.35 : 0.7) * (velocity / 127) ** 1.5 + 0.001, at + 0.004);
    level.gain.exponentialRampToValueAtTime(0.0005, end);
    tone.connect(level).connect(this.ctx.destination);
    tone.start(at);
    tone.stop(end + 0.02);
  }
}
