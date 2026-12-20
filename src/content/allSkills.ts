import type { SkillDef } from '../sim/api.ts';
import { claw } from './skills/claw.ts';
import { dodgeRoll } from './skills/dodgeRoll.ts';
import { eruption } from './skills/eruption.ts';
import { fabulousDraw } from './skills/fabulousDraw.ts';
import { hindKick } from './skills/hindKick.ts';
import { judgement } from './skills/judgement.ts';
import { jumpingGrenade } from './skills/jumpingGrenade.ts';
import { leap } from './skills/leap.ts';
import { leechBomb } from './skills/leechBomb.ts';
import { pinningSpear } from './skills/pinningSpear.ts';
import { recall } from './skills/recall.ts';
import { sapflow } from './skills/sapflow.ts';
import { slam } from './skills/slam.ts';
import { spearLunge } from './skills/spearLunge.ts';
import { spearThrust } from './skills/spearThrust.ts';
import { stampede } from './skills/stampede.ts';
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
    spearThrust,
    spearLunge,
    sapflow,
    pinningSpear,
    hindKick,
    stampede,
    dodgeRoll,
    leap,
    recall,
    claw,
    slam,
    eruption,
} satisfies Record<string, SkillDef>;
