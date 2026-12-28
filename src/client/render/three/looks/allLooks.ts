import type { ElementLook } from '../../renderer.ts';
import type { Stage } from '../stage.ts';
import { createColdLook } from './coldLook.ts';
import { createDents } from './dents.ts';
import type { Look } from './elementLook.ts';
import { createFireLook } from './fireLook.ts';
import { createForceLook } from './forceLook.ts';
import { createKineticLook } from './kineticLook.ts';
import { createLifeLook } from './lifeLook.ts';
import { createNatureLook } from './natureLook.ts';
import { createDarkLook } from './darkLook.ts';
import { createPhysicalLook } from './physicalLook.ts';
import { createPlainLook } from './plainLook.ts';
import { createSpiritLook } from './spiritLook.ts';
import { createStaticLook } from './staticLook.ts';

export type Looks = Record<ElementLook | 'plain', Look>;

/** Every look by its name. `plain` is for whatever only has its colours. */
export const createLooks = (stage: Stage): Looks => {
    const layDent = createDents(stage);
    return {
        plain: createPlainLook(stage, layDent),
        fire: createFireLook(stage),
        static: createStaticLook(stage),
        cold: createColdLook(stage),
        physical: createPhysicalLook(stage, layDent),
        dark: createDarkLook(stage),
        nature: createNatureLook(stage),
        force: createForceLook(stage),
        spirit: createSpiritLook(stage),
        kinetic: createKineticLook(stage, layDent),
        life: createLifeLook(stage),
    };
};

/** A look, but with the parts that something brings along itself. */
export const getLook = (
    looks: Looks,
    name: keyof Looks = 'plain',
    own: Partial<Look> = {},
): Look => ({
    ...looks[name],
    ...own,
});
