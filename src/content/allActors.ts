import type { ActorDef } from '../sim/api.ts';
import { briar } from './actors/briar.ts';
import { brute } from './actors/brute.ts';
import { grunt } from './actors/grunt.ts';
import { hexdealer } from './actors/hexdealer.ts';
import { mender } from './actors/mender.ts';
import { player } from './actors/player.ts';
import { spitter } from './actors/spitter.ts';
import { targetDummy } from './actors/targetDummy.ts';
import { unhugged } from './actors/unhugged.ts';

export const actors = {
    player,
    hexdealer,
    briar,
    grunt,
    spitter,
    brute,
    mender,
    unhugged,
    targetDummy,
} satisfies Record<string, ActorDef>;
