import type { SkillDef } from '../sim/api.ts';
import { claw } from './skills/claw.ts';
import { dodgeRoll } from './skills/dodgeRoll.ts';
import { eruption } from './skills/eruption.ts';
import { fabulousDraw } from './skills/fabulousDraw.ts';
import { judgement } from './skills/judgement.ts';
import { jumpingGrenade } from './skills/jumpingGrenade.ts';
import { leechBomb } from './skills/leechBomb.ts';
import { recall } from './skills/recall.ts';
import { slam } from './skills/slam.ts';
import { strike } from './skills/strike.ts';
import { theDevil } from './skills/theDevil.ts';
import { theSpread } from './skills/theSpread.ts';
import { wither } from './skills/wither.ts';

export const skills = {
    strike,
    jumpingGrenade,
    leechBomb,
    fabulousDraw,
    theSpread,
    wither,
    judgement,
    theDevil,
    dodgeRoll,
    recall,
    claw,
    slam,
    eruption,
} satisfies Record<string, SkillDef>;
