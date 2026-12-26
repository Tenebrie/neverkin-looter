import type { ElementLook } from '../../renderer.ts';
import type { Stage } from '../stage.ts';
import { createColdLook } from './coldLook.ts';
import type { Look } from './elementLook.ts';
import { createFireLook } from './fireLook.ts';
import { createPhysicalLook } from './physicalLook.ts';
import { createPlainLook } from './plainLook.ts';
import { createStaticLook } from './staticLook.ts';

export type Looks = Record<ElementLook | 'plain', Look>;

/** Every look by its name. `plain` is for whatever only has its colours. */
export const createLooks = (stage: Stage): Looks => ({
    plain: createPlainLook(stage),
    fire: createFireLook(stage),
    static: createStaticLook(stage),
    cold: createColdLook(stage),
    physical: createPhysicalLook(stage),
});

/** A look, but with the parts that something brings along itself. */
export const getLook = (
    looks: Looks,
    name: keyof Looks = 'plain',
    own: Partial<Look> = {},
): Look => ({
    ...looks[name],
    ...own,
});
