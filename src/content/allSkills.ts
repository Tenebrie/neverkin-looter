import type { SkillDef } from '../sim/api.ts';
import { claw } from './skills/claw.ts';
import { dodgeRoll } from './skills/dodgeRoll.ts';
import { eruption } from './skills/eruption.ts';
import { jumpingGrenade } from './skills/jumpingGrenade.ts';
import { leechBomb } from './skills/leechBomb.ts';
import { recall } from './skills/recall.ts';
import { slam } from './skills/slam.ts';
import { strike } from './skills/strike.ts';

export const skills = {
    strike,
    jumpingGrenade,
    leechBomb,
    dodgeRoll,
    recall,
    claw,
    slam,
    eruption,
} satisfies Record<string, SkillDef>;
