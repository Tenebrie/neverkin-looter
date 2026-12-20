import type { Content } from '../sim/api.ts';
import { actors } from './actors.ts';
import { skills } from './skills.ts';

export const content = {
  room: { width: 30, height: 30 },
  actors,
  skills,
  spawner: {
    kind: 'grunt' satisfies keyof typeof actors,
    interval: 0.1,
    limit: 150,
    minDistance: 8,
  },
} satisfies Content;
