import type { SkillDef } from '../sim/api.ts';
import { bite } from './skills/bite.ts';
import { claw } from './skills/claw.ts';
import { dodgeRoll } from './skills/dodgeRoll.ts';
import { eruption } from './skills/eruption.ts';
import { fabulousDraw } from './skills/fabulousDraw.ts';
import { hindKick } from './skills/hindKick.ts';
import { judgement } from './skills/judgement.ts';
import { jumpingGrenade } from './skills/jumpingGrenade.ts';
import { leap } from './skills/leap.ts';
import { leechBomb } from './skills/leechBomb.ts';
import { nip } from './skills/nip.ts';
import { pinningSpear } from './skills/pinningSpear.ts';
import { quillShot } from './skills/quillShot.ts';
import { quillVolley } from './skills/quillVolley.ts';
import { recall } from './skills/recall.ts';
import { relief } from './skills/relief.ts';
import { sapflow } from './skills/sapflow.ts';
import { shieldFriends } from './skills/shieldFriends.ts';
import { slam } from './skills/slam.ts';
import { smash } from './skills/smash.ts';
import { spearLunge } from './skills/spearLunge.ts';
import { spearThrust } from './skills/spearThrust.ts';
import { spit } from './skills/spit.ts';
import { splitApart } from './skills/splitApart.ts';
import { stampede } from './skills/stampede.ts';
import { stormStrikes } from './skills/stormStrikes.ts';
import { strike } from './skills/strike.ts';
import { theDevil } from './skills/theDevil.ts';
import { theSpread } from './skills/theSpread.ts';
import { verdict } from './skills/verdict.ts';
import { volatileBurst } from './skills/volatileBurst.ts';
import { wardFriends } from './skills/wardFriends.ts';
import { wither } from './skills/wither.ts';

export const skills = {
    strike,
    jumpingGrenade,
    leechBomb,
    fabulousDraw,
    theSpread,
    wither,
    judgement,
    verdict,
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
    bite,
    nip,
    quillShot,
    quillVolley,
    slam,
    eruption,
    spit,
    smash,
    shieldFriends,
    volatileBurst,
    splitApart,
    stormStrikes,
    wardFriends,
    relief,
} satisfies Record<string, SkillDef>;
