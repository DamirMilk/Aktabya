/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the audio files in production, e.g. https://aktabyaaudio.blob.core.windows.net. Empty locally. */
  readonly VITE_AUDIO_BASE?: string;
}
