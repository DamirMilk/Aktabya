import { useEffect, useState } from 'react';
import type * as THREE from 'three';
import { journey, snapshotMode } from '../engine/journey';

/**
 * Big landscapes take a few hundred milliseconds to compute. Doing that in one go freezes the
 * picture, so they are built a few milliseconds per frame, one after the other.
 */
type Build = Generator<void, THREE.BufferGeometry>;

interface Job {
  build: Build;
  done: (geometry: THREE.BufferGeometry) => void;
}

const jobs: Job[] = [];
let running = false;

export const isBuilding = () => jobs.length > 0;

function work() {
  // Hurry when somebody is waiting for it: at the entry screen and during a jump.
  const { entered, leaving } = journey.snapshot();
  // A snapshot has nobody to keep smooth, and software WebGL draws only a few frames a second.
  const deadline = performance.now() + (snapshotMode ? 250 : entered && leaving === null ? 5 : 14);
  while (jobs.length > 0 && performance.now() < deadline) {
    const job = jobs[0];
    const step = job.build.next();
    if (step.done) {
      jobs.splice(jobs.indexOf(job), 1);
      job.done(step.value);
    }
  }
  running = jobs.length > 0;
  if (running) requestAnimationFrame(work);
}

/** Like useGeometry, for a generator that yields now and then. Null until it is ready. */
export function useBuiltGeometry(create: () => Build, deps: unknown[]): THREE.BufferGeometry | null {
  const [geometry, setGeometry] = useState<THREE.BufferGeometry | null>(null);
  useEffect(() => {
    let built: THREE.BufferGeometry | null = null;
    const job: Job = {
      build: create(),
      done: (g) => {
        built = g;
        setGeometry(g);
      },
    };
    jobs.push(job);
    if (!running) {
      running = true;
      requestAnimationFrame(work);
    }
    return () => {
      const i = jobs.indexOf(job);
      if (i >= 0) jobs.splice(i, 1);
      built?.dispose();
    };
  }, deps);
  return geometry;
}
