import type { SkillDef } from '../../sim/api.ts';
import { claw } from './claw.ts';
import { eruption } from './eruption.ts';
import { jumpingGrenade } from './jumping-grenade.ts';
import { leechBomb } from './leech-bomb.ts';
import { recall } from './recall.ts';
import { slam } from './slam.ts';
import { strike } from './strike.ts';

export const skills = {
  strike,
  jumpingGrenade,
  leechBomb,
  recall,
  claw,
  slam,
  eruption,
} satisfies Record<string, SkillDef>;
