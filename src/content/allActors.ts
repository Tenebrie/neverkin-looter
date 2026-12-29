import type { ActorDef } from '../sim/api.ts';
import { loudspeaker } from './actors/loudspeaker.ts';
import { fountainDiva } from './actors/fountainDiva/fountainDiva.ts';
import { browser } from './actors/browser.ts';
import { doorbuster } from './actors/doorbuster.ts';
import { brute } from './actors/brute.ts';
import { emberSpitter } from './actors/emberSpitter.ts';
import { fools } from './actors/fools.ts';
import { grunt } from './actors/grunt.ts';
import { mender } from './actors/mender.ts';
import { player } from './actors/player.ts';
import { flurryRat } from './actors/flurryRat.ts';
import { practiceFriend } from './actors/practiceFriend.ts';
import { quillRat } from './actors/quillRat.ts';
import { rimeling } from './actors/rimeling.ts';
import { runt } from './actors/runt.ts';
import { spitter } from './actors/spitter.ts';
import { vendling } from './actors/vendling.ts';
import { floorModel } from './actors/floorModel.ts';
import { stray } from './actors/stray.ts';
import { waiter } from './actors/waiter.ts';
import { couple } from './actors/couple.ts';
import { steamerTrunk } from './actors/steamerTrunk.ts';
import { footsteps } from './actors/footsteps.ts';
import { swarmRat } from './actors/swarmRat.ts';
import { targetDummy } from './actors/targetDummy.ts';
import { unhugged } from './actors/unhugged.ts';

export const actors = {
    loudspeaker,
    fountainDiva,
    player,
    grunt,
    runt,
    swarmRat,
    quillRat,
    flurryRat,
    rimeling,
    spitter,
    emberSpitter,
    brute,
    mender,
    unhugged,
    browser,
    doorbuster,
    stray,
    floorModel,
    vendling,
    waiter,
    couple,
    steamerTrunk,
    footsteps,
    targetDummy,
    practiceFriend,
    ...fools,
} satisfies Record<string, ActorDef>;
