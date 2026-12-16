import { createContext } from 'react';
import type { Atmosphere } from './types';

/** Set by World for everything inside a release scene. */
export const WorldContext = createContext<{ index: number; atmosphere: Atmosphere } | null>(null);
