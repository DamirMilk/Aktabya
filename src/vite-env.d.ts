/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the audio files in production, e.g. https://aktabyaaudio.blob.core.windows.net. Empty locally. */
  readonly VITE_AUDIO_BASE?: string;
}

declare module 'virtual:release-models' {
  /** The model files each album's folder names, by album slug. Made by scripts/release-models.mjs. */
  const models: Record<string, string[]>;
  export default models;
}
