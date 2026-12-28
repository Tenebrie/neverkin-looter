import type { SkillDef } from '../sim/api.ts';
import { lastDance } from './skills/lastDance.ts';
import { callAndAnswer } from './skills/callAndAnswer.ts';
import { fountainShow } from './skills/fountainShow.ts';
import { bagBump } from './skills/bagBump.ts';
import { bagSwing } from './skills/bagSwing.ts';
import { bite } from './skills/bite.ts';
import { charge } from './skills/charge.ts';
import { checkout } from './skills/checkout.ts';
import { claw } from './skills/claw.ts';
import { dodgeRoll } from './skills/dodgeRoll.ts';
import { everythingMustGo } from './skills/everythingMustGo.ts';
import { eruption } from './skills/eruption.ts';
import { fabulousDraw } from './skills/fabulousDraw.ts';
import { hindKick } from './skills/hindKick.ts';
import { judgement } from './skills/judgement.ts';
import { jumpingGrenade } from './skills/jumpingGrenade.ts';
import { leap } from './skills/leap.ts';
import { leechBomb } from './skills/leechBomb.ts';
import { nip } from './skills/nip.ts';
import { conjuredSpear, pinningSpear } from './skills/pinningSpear.ts';
import { quillShot } from './skills/quillShot.ts';
import { quillVolley } from './skills/quillVolley.ts';
import { recall } from './skills/recall.ts';
import { relief } from './skills/relief.ts';
import { ribbonLash } from './skills/ribbonLash.ts';
import { chasse } from './skills/chasse.ts';
import { costumeChange } from './skills/costumeChange.ts';
import { fanDance } from './skills/fanDance.ts';
import { heartstrings } from './skills/heartstrings.ts';
import { thirdBeat } from './skills/thirdBeat.ts';
import { stitch } from './skills/stitch.ts';
import { pirouette } from './skills/pirouette.ts';
import { pasDeDeux } from './skills/pasDeDeux.ts';
import { waltzCut } from './skills/waltzCut.ts';
import { curtainCall } from './skills/curtainCall.ts';
import { glissade } from './skills/glissade.ts';
import { glideBack } from './skills/glideBack.ts';
import { sapflow } from './skills/sapflow.ts';
import { shieldFriends } from './skills/shieldFriends.ts';
import { silence } from './skills/silence.ts';
import { unfold } from './skills/unfold.ts';
import { refreshments } from './skills/refreshments.ts';
import { shakenCan } from './skills/shakenCan.ts';
import { shove } from './skills/shove.ts';
import { slam } from './skills/slam.ts';
import { smash } from './skills/smash.ts';
import { aerialSlamFinish } from './skills/aerialSlamFinish.ts';
import { aerialCut } from './skills/aerialCut.ts';
import { aerialSlam } from './skills/aerialSlam.ts';
import { aerialVolley } from './skills/aerialVolley.ts';
import { aerialVolleyFinish } from './skills/aerialVolleyFinish.ts';
import { guardiansFury } from './skills/guardiansFury.ts';
import { guardiansFuryVolley } from './skills/guardiansFuryVolley.ts';
import { hoofboop } from './skills/hoofboop.ts';
import { hoofboxing } from './skills/hoofboxing.ts';
import { naturalNuisance } from './skills/naturalNuisance.ts';
import { natureReserve } from './skills/natureReserve.ts';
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
import { pickACard } from './skills/pickACard.ts';
import { fiftyTwoPickup } from './skills/fiftyTwoPickup.ts';
import { houseOfCards } from './skills/houseOfCards.ts';
import { jumpingCard } from './skills/jumpingCard.ts';
import { stackTheDeck } from './skills/stackTheDeck.ts';
import { theWorld } from './skills/theWorld.ts';
import { theFool } from './skills/theFool.ts';
import { youFool } from './skills/youFool.ts';

export const skills = {
    lastDance,
    callAndAnswer,
    fountainShow,
    youFool,
    strike,
    jumpingGrenade,
    leechBomb,
    ...fabulousDraw,
    theSpread,
    pickACard,
    fiftyTwoPickup,
    houseOfCards,
    jumpingCard,
    stackTheDeck,
    theWorld,
    theFool,
    judgement,
    verdict,
    theDevil,
    aerialSlam,
    aerialCut,
    aerialSlamFinish,
    aerialVolley,
    aerialVolleyFinish,
    hoofboop,
    hoofboxing,
    guardiansFury,
    guardiansFuryVolley,
    naturalNuisance,
    natureReserve,
    sapflow,
    pinningSpear,
    conjuredSpear,
    hindKick,
    stampede,
    dodgeRoll,
    leap,
    ribbonLash,
    chasse,
    heartstrings,
    fanDance,
    costumeChange,
    thirdBeat,
    stitch,
    pirouette,
    pasDeDeux,
    waltzCut,
    curtainCall,
    glissade,
    glideBack,
    recall,
    claw,
    bite,
    charge,
    nip,
    quillShot,
    quillVolley,
    slam,
    eruption,
    spit,
    smash,
    shieldFriends,
    silence,
    volatileBurst,
    splitApart,
    stormStrikes,
    wardFriends,
    relief,
    bagBump,
    bagSwing,
    everythingMustGo,
    shove,
    checkout,
    unfold,
    refreshments,
    shakenCan,
} satisfies Record<string, SkillDef>;
