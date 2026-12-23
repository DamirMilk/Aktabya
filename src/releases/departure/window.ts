/** The window's radius and the height of its middle above the main floor, metres. */
export const WINDOW = { radius: 24, middle: 24 };

/**
 * Where the astronaut stands (Tower.tsx), metres: a short bridge just in front of the camera and well
 * below it, stairs down on both sides to two decks, each on its own foot. All of it stays under the
 * lower edge of the normal view, which is the window alone; it shows when the visitor drags the view
 * down, with the hall and its people beyond the rail. Raising it or moving it forward brings it into
 * the normal view.
 */
export const TOWER = {
  /** The bridge's height, half its width, and where it begins and ends. */
  top: 19.2,
  half: 2.6,
  front: 27.85,
  back: 31.25,
  /** The decks: height, from where to where outward, front and back, and their feet: where outward, half as wide, front, back. */
  side: { top: 17.6, from: 5.6, to: 13.3, front: 26.2, back: 33.2, foot: { at: 9.5, half: 1.6, front: 28.2, back: 31.7 } },
};
