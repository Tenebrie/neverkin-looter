import type { ActorDef } from '../sim/api.ts';
import { chase } from '../sim/api.ts';
import type { skills } from './skills.ts';

type Def = ActorDef & { skills: readonly (keyof typeof skills)[] };

export const actors = {
  player: {
    team: 'players',
    radius: 0.5,
    moveSpeed: 8,
    acceleration: 120,
    maxHealth: 100,
    // The last two are here to try out longer skills.
    skills: ['strike', 'jumpingGrenade', 'leechBomb'],
    respawnTime: 2,
  },
  grunt: {
    team: 'monsters',
    radius: 0.45,
    moveSpeed: 4.5,
    acceleration: 40,
    maxHealth: 30,
    skills: ['claw'],
    spreads: true,
    think: chase,
  },
} satisfies Record<string, Def>;
