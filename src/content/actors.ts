import type { ActorDef } from '../sim/api.ts';
import { chase } from '../sim/api.ts';
import type { skills } from './skills/index.ts';

type Skill = keyof typeof skills;
type Def = ActorDef & { skills: readonly Skill[]; recall?: Skill };

export const actors = {
  player: {
    team: 'players',
    radius: 0.5,
    moveSpeed: 8,
    acceleration: 120,
    maxHealth: 100,
    // The last two are here to try out longer skills.
    skills: ['strike', 'jumpingGrenade', 'leechBomb'],
    recall: 'recall',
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
  /** Guards the end of a rift. Nobody ever took it to the hug zone. */
  unhugged: {
    team: 'monsters',
    title: 'The Unhugged',
    radius: 1.2,
    moveSpeed: 3.4,
    acceleration: 25,
    maxHealth: 800,
    skills: ['slam', 'eruption'],
    wakeDistance: 13,
    spreads: true,
    think: chase,
  },
} satisfies Record<string, Def>;
