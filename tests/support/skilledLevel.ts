import { content } from '../../src/content/gameContent.ts';
import { getActorDef } from '../../src/sim/content.ts';
import { getOpeningLevel } from '../../src/sim/levels.ts';
import { listChoosableSkills } from '../../src/sim/skillChoice.ts';

/** The level at which every class has all of its skills, for tests that are about those and not about levels. */
export const SKILLED_LEVEL = Math.max(
    ...Object.keys(content.classes).flatMap((kind) =>
        listChoosableSkills(content, { kind }).map((skill) =>
            getOpeningLevel(getActorDef(content, { kind }), skill),
        ),
    ),
);
