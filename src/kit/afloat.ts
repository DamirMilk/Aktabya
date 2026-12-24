/**
 * How a boat rides the water: the waves lift its bow, its stern and its sides one after another, and the hull,
 * which has weight, follows late, swings past and rolls on for a while. Pure maths; `LanternBoat` uses it.
 */

/** Something that is pulled to where it should be and swings round it: how fast (radians a second) and how soon it calms. */
export interface Swing {
  at: number;
  speed: number;
}

export const swing = (): Swing => ({ at: 0, speed: 0 });

/** Moves it on by `dt` seconds. `every` is the seconds of one swing, `calm` 0 (for ever) to 1 (no swinging). */
export function pull(s: Swing, to: number, dt: number, every: number, calm: number): number {
  const w = (Math.PI * 2) / every;
  // Small steps: a slow frame would otherwise throw it further each time.
  const steps = Math.max(1, Math.ceil(dt / 0.02));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    s.speed += (w * w * (to - s.at) - 2 * calm * w * s.speed) * h;
    s.at += s.speed * h;
  }
  return s.at;
}

/** The river's own waves, calm (Damir, 2026-12-24: twice as much was too wild), [metres high, metres long, turned off the wind], each at the speed such a wave has. */
const WAVES = [
  [0.062, 10, 0.4],
  [0.024, 6.5, -0.5],
  [0.062, 16, 0.2],
];

/** How high the wind's waves stand at a point: they run with `heading`, bigger and smaller in sets. */
export function chop(x: number, z: number, time: number, [hx, hz]: [number, number]): number {
  const wind = Math.atan2(hz, hx);
  const set = 0.8 + 0.35 * Math.sin(time * 0.21) * Math.sin(time * 0.13 + 1);
  return WAVES.reduce((sum, [high, long, turn]) => {
    const k = (Math.PI * 2) / long;
    const along = x * Math.cos(wind + turn) + z * Math.sin(wind + turn);
    return sum + high * Math.sin(k * along - Math.sqrt(9.81 * k) * time + long);
  }, 0) * set;
}

export interface Afloat {
  heave: Swing;
  /** Bow up, radians. */
  pitch: Swing;
  /** Starboard up, radians. */
  roll: Swing;
}

export const afloat = (): Afloat => ({ heave: swing(), pitch: swing(), roll: swing() });

/**
 * One frame of a boat at (x, z), its bow turned by `heading` from -z, `length` and `beam` in metres.
 * `heightAt` is the height of the water at a point of the world.
 */
export function float(boat: Afloat, dt: number, at: { x: number; z: number; heading: number; length: number; beam: number }, heightAt: (x: number, z: number) => number): void {
  const [cos, sin] = [Math.cos(at.heading), Math.sin(at.heading)];
  const water = (right: number, back: number) => heightAt(at.x + right * cos + back * sin, at.z - right * sin + back * cos);
  // Not from the very ends: the middle carries most of it.
  const [half, side] = [at.length * 0.35, at.beam * 0.4];
  const [bow, stern, left, right] = [water(0, -half), water(0, half), water(-side, 0), water(side, 0)];
  pull(boat.heave, (bow + stern + left + right) / 4, dt, 2.4, 0.5);
  pull(boat.pitch, Math.atan((bow - stern) / (2 * half)), dt, 2.8, 0.45);
  pull(boat.roll, Math.atan((right - left) / (2 * side)), dt, 3.3, 0.2);
}
