import type { ActorDef } from '../sim/api.ts';
import { briar } from './actors/briar.ts';
import { brute } from './actors/brute.ts';
import { emberSpitter } from './actors/emberSpitter.ts';
import { grunt } from './actors/grunt.ts';
import { hexdealer } from './actors/hexdealer.ts';
import { moire } from './actors/moire.ts';
import { mender } from './actors/mender.ts';
import { player } from './actors/player.ts';
import { flurryRat } from './actors/flurryRat.ts';
import { quillRat } from './actors/quillRat.ts';
import { rimeling } from './actors/rimeling.ts';
import { runt } from './actors/runt.ts';
import { spitter } from './actors/spitter.ts';
import { swarmRat } from './actors/swarmRat.ts';
import { targetDummy } from './actors/targetDummy.ts';
import { unhugged } from './actors/unhugged.ts';

export const actors = {
    player,
    hexdealer,
    moire,
    briar,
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
    targetDummy,
} satisfies Record<string, ActorDef>;
