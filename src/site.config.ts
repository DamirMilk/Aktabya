import type { Band } from './engine/types';

export const band: Band = {
  name: 'AKTABYA',
  intro: 'Every release is a place. Scroll to travel between them.',
  /** 'newest-first' opens the site on your latest release. */
  order: 'newest-first',
  /** Shown top right. Leave empty to hide. Example: { label: 'Instagram', href: 'https://...' } */
  links: [],
};
