import type { ActorDef } from '../../sim/api.ts';
import { grunt } from './grunt.ts';
import { player } from './player.ts';
import { targetDummy } from './targetDummy.ts';
import { unhugged } from './unhugged.ts';

export const actors = { player, grunt, unhugged, targetDummy } satisfies Record<string, ActorDef>;
