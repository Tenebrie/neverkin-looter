import type { Mix, MixName } from '../../mixes.ts';
import { nameMix } from '../../mixes.ts';
import type { ElementLook } from '../../renderer.ts';
import type { Stage } from '../stage.ts';
import { createAstralLook } from './astralLook.ts';
import { createColdLook } from './coldLook.ts';
import { createDents } from './dents.ts';
import type { Look, LookPath } from './elementLook.ts';
import { createFireLook } from './fireLook.ts';
import { createForceLook } from './forceLook.ts';
import type { GroundLook } from './groundLook.ts';
import { createKineticLook } from './kineticLook.ts';
import { createLifeLook } from './lifeLook.ts';
import { mixLooks } from './mixedLook.ts';
import { createNatureLook } from './natureLook.ts';
import { createDarkLook } from './darkLook.ts';
import { createPhysicalLook } from './physicalLook.ts';
import { createPlainLook } from './plainLook.ts';
import { createSpiritLook } from './spiritLook.ts';
import { createStaticLook } from './staticLook.ts';

/** Those of a single element, and the mixes that content asks for. */
export type Looks = Record<ElementLook | 'plain', Look> & Partial<Record<MixName, Look>>;

/**
 * How each is made. With a path, it breaks out along that, in a mix with what has it. So far only fire goes by it, and all others stay
 * straight.
 */
const CREATORS: Record<
    ElementLook | 'plain',
    (stage: Stage, layDent: GroundLook['leave'], path?: LookPath) => Look
> = {
    plain: createPlainLook,
    fire: (stage, _, path) => createFireLook(stage, path),
    static: createStaticLook,
    cold: createColdLook,
    physical: createPhysicalLook,
    dark: createDarkLook,
    nature: createNatureLook,
    force: createForceLook,
    spirit: createSpiritLook,
    astral: createAstralLook,
    kinetic: createKineticLook,
    life: createLifeLook,
};

/** Those of a single element. */
export const LOOK_NAMES = Object.keys(CREATORS) as (keyof typeof CREATORS)[];

/** Every look by its name, with these mixes. `plain` is for whatever only has its colours. */
export const createLooks = (stage: Stage, mixes: readonly Mix[]): Looks => {
    const layDent = createDents(stage);
    const looks = Object.fromEntries(
        Object.entries(CREATORS).map(([name, create]) => [name, create(stage, layDent)]),
    ) as Looks;
    for (const mix of mixes) {
        const strike = looks[mix.strikes];
        const left = CREATORS[mix.leaves](stage, layDent, strike.path);
        looks[nameMix(mix)] = mixLooks(strike, left, mix.theme);
    }
    return looks;
};

/** A look, but with the parts that something brings along itself. */
export const getLook = (
    looks: Looks,
    name: keyof Looks = 'plain',
    own: Partial<Look> = {},
): Look => ({
    ...(looks[name] ?? looks.plain),
    ...own,
});
