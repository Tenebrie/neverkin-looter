import type { ObjectLook } from '../../renderer.ts';
import { bonfire, brazier, crate, lantern, log, stall, tent } from './camp.ts';
import { mushrooms, tree } from './nature.ts';
import type { PropModel } from './parts.ts';
import { portal } from './portal.ts';
import { riftstone } from './riftstone.ts';
import { crystal, pillar, rubble } from './ruins.ts';
import { statue } from './statue.ts';

export const models: Record<ObjectLook['model'], PropModel> = {
  riftstone,
  portal,
  statue,
  bonfire,
  brazier,
  log,
  tent,
  stall,
  crate,
  lantern,
  tree,
  mushrooms,
  pillar,
  crystal,
  rubble,
};
