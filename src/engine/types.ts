import type { ComponentType } from 'react';

export type Vec3 = [number, number, number];

/** A camera position. In development, fly there with F and press K to copy it. */
export interface View {
  position: Vec3;
  target: Vec3;
  /** Vertical field of view in degrees. Default 55. */
  fov?: number;
  /** Camera tilt in degrees. Default 0. */
  roll?: number;
}

/** A view on the camera's path. `at` runs from 0 (arriving) to 1 (leaving) within a world. The engine works these out. */
export interface Shot extends View {
  at: number;
}

/** Everything the sky, the fog and the light need. Every material in a world picks this up by itself. */
export interface Atmosphere {
  sky: {
    zenith: string;
    horizon: string;
    /** Colour below the horizon. Defaults to `horizon`. */
    ground?: string;
    /** How fast horizon turns into zenith. Low is hazy, high is crisp. Default 3. */
    falloff?: number;
    /** 0 = none, 1 = full night sky. */
    stars?: number;
    /** 0 = clear, 1 = overcast. */
    clouds?: number;
  };
  sun: {
    /** Direction from the viewer towards the sun. Does not have to be normalised. */
    direction: Vec3;
    color: string;
    /** Strength of the light on objects. Default 2. */
    intensity?: number;
    /** Size of the visible disc, 0 hides it. Default 1. */
    disc?: number;
    /** Glow around the disc, also tints the fog. Default 1. */
    glow?: number;
  };
  fog?: {
    /** 0.001 = clear day, 0.02 = thick. 0 turns it off. Default 0.004. */
    density?: number;
    /** Metres over which fog thins out with height. Default 40. */
    height?: number;
    /** Height at which fog has its full `density`: thinner above, thicker below. Default 0. */
    base?: number;
    /** 0 = even, 1 = broken, drifting banks. Default 0. */
    drift?: number;
  };
  /** Fill light from the sky. Default 1. */
  ambient?: number;
  /** Final brightness. Default 1. */
  exposure?: number;
  /** Film grain. Default 0.05. */
  grain?: number;
}

/** What one song changes about its album's atmosphere. Anything left out stays the album's. */
export interface AtmosphereChange {
  sky?: Partial<Atmosphere['sky']>;
  sun?: Partial<Atmosphere['sun']>;
  fog?: Atmosphere['fog'];
  ambient?: number;
  exposure?: number;
  grain?: number;
}

export type TransitionName = 'mist' | 'flare' | 'warp' | 'burn';
export type Ambience = 'wind' | 'sea' | 'void' | 'storm';

export interface ReleaseLink {
  label: string;
  /** Leave out until you have it: the label shows dimmed and is not clickable. */
  href?: string;
}

/** One song: a place inside its album's world where the camera stops. */
export interface Song {
  title: string;
  /** ISO date. A future date shows as "Out 12 March 2027" and its audio does not play yet. */
  date: string;
  tagline?: string;
  links?: ReleaseLink[];
  /** Path in public/, e.g. '/audio/foggy-valley/01-arrival.mp3'. Plays while you are at this song. */
  audio?: string;
  /**
   * How long the camera takes to glide on to the next song when the mp3 cannot tell: no mp3 yet,
   * or not out yet. Like '3:42'. Once the mp3 is there its own length is used. Default 3:30.
   */
  length?: string;
  /**
   * Where this song's subject is seen best. The camera passes it in the middle of the song; its
   * checkpoint (where its title shows) is placed on the way to it (`centred`). Leave it out and it goes
   * between its neighbours.
   */
  view?: View;
  /** Places the camera passes on its way here from the stop before. */
  via?: View[];
  /** Light and air at this song, where they differ from the album's. Blends with the stops around it as the camera moves. */
  atmosphere?: AtmosphereChange;
  /** Colour of the text at this song, where the album's would not read: light ink for a dark place. */
  ink?: string;
  /** false: the camera ignores the quakes `npm run music` found in this song (where it picked wrong). */
  quakes?: false;
}

/**
 * How much a world answers its songs while they play, each 0 (not at all, the default) to 1. Only
 * brightness, density and movement: the music never changes a colour.
 */
export interface Reaction {
  /** Sun and sky glow on the song's loudness. */
  light?: number;
  /** Fog: thinner as the song opens up, drifting with its phrases. */
  air?: number;
  /** Glows (lanterns, lit windows) and light shafts. */
  glow?: number;
  /** Mist, smoke, flowing fog, the cloud sea, birds: each kit piece's own `react` says on what. */
  motion?: number;
  /** Exposure and grain of the whole picture. */
  picture?: number;
  /** The camera, only at the rare strong sub-bass quakes, and only by a fraction of a degree. */
  camera?: number;
}

/** An album (or EP, or single): one world, with its songs as stops inside it. */
export interface Release {
  title: string;
  type: 'single' | 'ep' | 'lp';
  /** ISO date. A future date shows as "Out 12 March 2027". */
  date: string;
  tagline?: string;
  links?: ReleaseLink[];
  /** Colour and placement of the text over the world. */
  ink: string;
  align?: 'left' | 'center' | 'right';
  /** Title lettering: width 50-150, weight 100-900. */
  lettering?: { width?: number; weight?: number };
  atmosphere: Atmosphere;
  /** The way in, in order. The first view is where the zoom from the previous world lands. */
  arrive: View[];
  /** The way out after the last song, in order. The last view is where it zooms into the next world. */
  leave: View[];
  /** How you get here from the previous world. Default 'mist'. */
  arrival?: TransitionName;
  /** How much scrolling the world takes. 1 is normal, 1.5 is slower. Default 1. */
  pace?: number;
  sound?: {
    /** Generated background under the songs, no file needed. */
    ambience?: Ambience;
  };
  /** How much the world answers its songs while they are heard. Leave out and it does not react. */
  react?: Reaction;
  /** The 3D scene: () => import('./Scene') */
  scene: () => Promise<{ default: ComponentType }>;
}

/** A song on the site: its file name gives the link and the track number, its view is filled in. */
export interface SongStop extends Song {
  slug: string;
  number: number;
  view: View;
}

/** A world on the site. Its folder name is its link: yoursite.com/#foggy-valley */
export interface Stop extends Release {
  slug: string;
  songs: SongStop[];
}

/** Only here for type checking and autocomplete. */
export const defineRelease = (release: Release): Release => release;
export const defineSong = (song: Song): Song => song;

export interface Band {
  name: string;
  intro: string;
  order: 'newest-first' | 'oldest-first';
  links: ReleaseLink[];
}
