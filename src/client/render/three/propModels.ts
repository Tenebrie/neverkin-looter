import type { ObjectLook } from '../renderer.ts';
import { bonfire, crate, lantern, log, stall, tent, torch } from './props/camp.ts';
import { mushrooms, tree } from './props/nature.ts';
import type { PropModel } from './propParts.ts';
import { portal } from './props/portal.ts';
import { riftstone } from './props/riftstone.ts';
import { crystal, pillar, rubble } from './props/ruins.ts';
import { statue } from './props/statue.ts';

export const models: Record<ObjectLook['model'], PropModel> = {
    riftstone,
    portal,
    statue,
    bonfire,
    torch,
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
