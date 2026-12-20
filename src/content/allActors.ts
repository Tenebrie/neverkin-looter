import type { ActorDef } from '../sim/api.ts';
import { briar } from './actors/briar.ts';
import { grunt } from './actors/grunt.ts';
import { hexdealer } from './actors/hexdealer.ts';
import { player } from './actors/player.ts';
import { targetDummy } from './actors/targetDummy.ts';
import { unhugged } from './actors/unhugged.ts';

export const actors = { player, hexdealer, briar, grunt, unhugged, targetDummy } satisfies Record<
    string,
    ActorDef
>;
