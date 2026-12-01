// VOIDPULSE — a small seeded random source, so a staged screenshot scene
// plays the same way every time it is run from the same seed.

/** Mulberry32: a tiny deterministic generator from one 32-bit seed. */
export function makeRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A number in [min, max) from `rng`. */
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

/** One of `list`, picked by `rng`. */
export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}
