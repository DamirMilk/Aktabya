// Pure maths for terrain in pieces. No Three.js, so it can be tested with plain node.

/** Metres along one side of a chunk. */
export const CHUNK = 400;
/** Grid cells along one side of a chunk, at full detail. */
const CELLS = 240;
/** Metres between two points of the ground, at full detail. */
export const CELL = CHUNK / CELLS;
const STEP = CELL;
/** How far the edge of a chunk hangs down, to cover the gap next to a coarser neighbour. */
const SKIRT = 6;

export interface ChunkData {
  position: Float32Array;
  normal: Float32Array;
  index: Uint16Array;
  /** Vertices in one row; the first row * row of them are the ground, the rest is the skirt. */
  row: number;
}

/** Metres from a point on the map to a chunk: 0 inside it. */
export const toChunk = ([cx, cz]: [x: number, z: number], x: number, z: number) =>
  Math.hypot(Math.max(cx * CHUNK - x, 0, x - (cx + 1) * CHUNK), Math.max(cz * CHUNK - z, 0, z - (cz + 1) * CHUNK));

/**
 * One square of ground: chunk [0, 0] runs from 0 to CHUNK in x and z, [-1, 2] from -CHUNK to 0 and
 * from 2 * CHUNK to 3 * CHUNK. All chunks take their points from one grid over the whole world, and
 * their normals from the height function instead of from their own triangles, so two neighbours
 * agree exactly along the edge they share. `skip` 2 takes every second point, at a quarter of the work
 * (4: every fourth, a sixteenth), and still has the full grid's light along its edges.
 *
 * Yields now and then, for the build queue.
 */
export function* buildChunk(
  height: (x: number, z: number) => number,
  [cx, cz]: [x: number, z: number],
  skip: 1 | 2 | 4 = 1,
): Generator<void, ChunkData> {
  const cells = CELLS / skip;
  const ground = (i: number, k: number) => height((cx * CELLS + i) * STEP, (cz * CELLS + k) * STEP);

  // Heights of this chunk's own points, with one more all around for the normals at the edge.
  const wide = cells + 3;
  const heights = new Float64Array(wide * wide);
  for (let k = 0; k < wide; k++) {
    for (let i = 0; i < wide; i++) heights[k * wide + i] = ground((i - 1) * skip, (k - 1) * skip);
    yield;
  }
  const own = (i: number, k: number) => heights[(k / skip + 1) * wide + i / skip + 1];
  const row = cells + 1;
  const count = row * row + row * 4;
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  const index = new Uint16Array((cells * cells + cells * 4) * 6);

  const put = (v: number, i: number, k: number, drop = 0) => {
    position[v * 3] = (cx * CELLS + i) * STEP;
    position[v * 3 + 1] = own(i, k) - drop;
    position[v * 3 + 2] = (cz * CELLS + k) * STEP;
    const edge = skip > 1 && (i === 0 || k === 0 || i === CELLS || k === CELLS);
    const at = edge ? ground : own;
    const step = edge ? 1 : skip;
    const nx = at(i - step, k) - at(i + step, k);
    const ny = 2 * step * STEP;
    const nz = at(i, k - step) - at(i, k + step);
    const length = Math.hypot(nx, ny, nz);
    normal[v * 3] = nx / length;
    normal[v * 3 + 1] = ny / length;
    normal[v * 3 + 2] = nz / length;
  };

  let n = 0;
  const quad = (a: number, b: number, c: number, d: number) => {
    index[n++] = a;
    index[n++] = b;
    index[n++] = d;
    index[n++] = b;
    index[n++] = c;
    index[n++] = d;
  };

  for (let k = 0; k < row; k++) {
    for (let i = 0; i < row; i++) {
      const v = k * row + i;
      put(v, i * skip, k * skip);
      if (i < cells && k < cells) quad(v, v + row, v + row + 1, v + 1);
    }
    if (k % 8 === 0) yield;
  }

  // Each side's points once more, a few metres lower, with the same light on them. Wound so the
  // wall faces out of the chunk.
  const sides = [
    (j: number) => [j, 0],
    (j: number) => [cells, j],
    (j: number) => [cells - j, cells],
    (j: number) => [0, cells - j],
  ];
  sides.forEach((side, s) => {
    const start = row * row + s * row;
    for (let j = 0; j < row; j++) {
      const [i, k] = side(j);
      put(start + j, i * skip, k * skip, SKIRT);
      if (j === cells) continue;
      const [i2, k2] = side(j + 1);
      quad(k * row + i, k2 * row + i2, start + j + 1, start + j);
    }
  });

  return { position, normal, index, row };
}

/**
 * The ground as a full-detail chunk really draws it: flat triangles between the grid's points, which can
 * lie a hand's breadth off `height` itself. For what is laid on the ground closely (a patch of mud).
 * Remembers the points it has asked for.
 */
export function drawnGround(height: (x: number, z: number) => number): (x: number, z: number) => number {
  const known = new Map<string, number>();
  const at = (i: number, k: number) => {
    const key = `${i} ${k}`;
    let y = known.get(key);
    if (y === undefined) known.set(key, (y = height(i * STEP, k * STEP)));
    return y;
  };
  return (x, z) => {
    const i = Math.floor(x / STEP);
    const k = Math.floor(z / STEP);
    const u = x / STEP - i;
    const v = z / STEP - k;
    // Each square is cut from its (0, 1) to its (1, 0) corner, as in buildChunk.
    const b = at(i, k + 1);
    const d = at(i + 1, k);
    if (u + v <= 1) {
      const a = at(i, k);
      return a + (d - a) * u + (b - a) * v;
    }
    const c = at(i + 1, k + 1);
    return c + (b - c) * (1 - u) + (d - c) * (1 - v);
  };
}
