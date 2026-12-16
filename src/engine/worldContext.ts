import { createContext } from 'react';

/** Set by World for everything inside a release scene. */
export const WorldContext = createContext<{ index: number } | null>(null);
