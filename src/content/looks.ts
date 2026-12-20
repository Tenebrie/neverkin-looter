import type { Look } from '../client/render/renderer.ts';
import type { actors } from './actors.ts';

/** How things look. Separate from the gameplay content, so a server never needs to load it. */
export const looks: Record<keyof typeof actors, Look> = {
  player: {
    color: 0x4fd8ff,
    height: 1.8,
    light: { color: 0x9fdcff, intensity: 30, range: 12 },
  },
  grunt: { color: 0xff5a4f, height: 1.3 },
};
