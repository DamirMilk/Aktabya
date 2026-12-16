import type { TransitionName } from './types';

/**
 * A transition is just numbers for the compositor shader. Add an entry here (and its name to
 * TransitionName in types.ts) to get a new one.
 */
export interface Transition {
  /** Camera lens zoom while leaving: 0 none, 1 extreme. */
  zoom: number;
  /** Radial streaks, like speed. */
  streak: number;
  /** Detail of the cloud pattern that eats the old world. Higher is finer. */
  detail: number;
  /** Softness of that edge. */
  softness: number;
  /** How much the veil covers at the midpoint. */
  veil: number;
  /** Leave out to blend the horizons of both worlds. */
  veilColor?: string;
  /** Glowing rim on the edge between worlds. */
  rim: number;
  rimColor: string;
}

export const transitions: Record<TransitionName, Transition> = {
  /** Into a fog bank and out the other side. */
  mist: { zoom: 0.55, streak: 0.12, detail: 2.2, softness: 0.55, veil: 0.85, rim: 0, rimColor: '#ffffff' },
  /** Blinded by the sun for a moment. */
  flare: { zoom: 0.6, streak: 0.45, detail: 1.2, softness: 0.7, veil: 0.6, veilColor: '#ffedc4', rim: 0.35, rimColor: '#ffe2a8' },
  /** Leaving the atmosphere at speed. */
  warp: { zoom: 0.8, streak: 1, detail: 3.5, softness: 0.35, veil: 0.25, rim: 0.25, rimColor: '#9fc4ff' },
  /** Falling into an atmosphere, the edge on fire. */
  burn: { zoom: 0.75, streak: 0.6, detail: 2.6, softness: 0.4, veil: 0.3, veilColor: '#7a2413', rim: 0.75, rimColor: '#ff5a1f' },
};
