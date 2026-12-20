import type { Look } from '../client/render/renderer.ts';
import type { Content } from '../sim/content.ts';

export const content = {
  room: { width: 30, height: 30 },
  actors: {
    player: { radius: 0.5, moveSpeed: 8, acceleration: 120 },
  },
} satisfies Content;

export const looks: Record<keyof typeof content.actors, Look> = {
  player: {
    color: 0x4fd8ff,
    height: 1.8,
    light: { color: 0x9fdcff, intensity: 30, range: 12 },
  },
};
