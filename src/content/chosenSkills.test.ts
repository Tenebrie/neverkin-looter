import { expect, it } from 'vitest';
import { getActorDef, getSkillDef } from '../sim/content.ts';
import { getSkillChoice, listChoosableSkills } from '../sim/skillChoice.ts';
import { content } from './gameContent.ts';

it.each(Object.keys(content.classes))('puts every skill of %s in a category', (kind) => {
    const skills = listChoosableSkills(content, { kind });
    expect(skills.filter((skill) => getSkillDef(content, skill).category === undefined)).toEqual(
        [],
    );
});

/** What every class has once it is finished, without the dodge that comes with a body. */
const KIT = {
    categories: [
        ...['basic', 'basic', 'secondary', 'secondary', 'offense', 'offense', 'support', 'support'],
        ...['movement', 'utility'],
    ],
    /** The levels at which they open. */
    levels: [1, 1, 1, 1, 1, 2, 3, 4, 6, 8],
};

/** What a list lacks of what is wanted, as often as it lacks it. */
function findMissing<One>(wanted: readonly One[], list: readonly One[]): One[] {
    const left = [...list];
    return wanted.filter((one) => {
        const index = left.indexOf(one);
        if (index >= 0) left.splice(index, 1);
        return index < 0;
    });
}

// Unfinished skills count towards it, as they are what the class has until something takes their place. Then a class may
// have more than the kit for a while.
it.each(Object.keys(content.classes))('gives %s a whole kit, and no more once finished', (kind) => {
    const { opensAt = {}, dodge } = getActorDef(content, { kind });
    const skills = listChoosableSkills(content, { kind }).filter((skill) => skill !== dodge);
    const defs = skills.map((skill) => getSkillDef(content, skill));
    const categories = defs.map(({ category }) => category);
    const levels = skills.map((skill) => opensAt[skill] ?? 1);
    expect(findMissing<string | undefined>(KIT.categories, categories)).toEqual([]);
    expect(findMissing(KIT.levels, levels)).toEqual([]);
    if (!defs.some(({ isUnfinished }) => isUnfinished))
        expect(skills).toHaveLength(KIT.categories.length);
});

it.each(Object.keys(content.classes))(
    'starts %s with an unfinished skill only where no finished one does the same',
    (kind) => {
        const getDef = (skill: string) => getSkillDef(content, skill);
        const finished = listChoosableSkills(content, { kind })
            .map(getDef)
            .filter(({ isUnfinished }) => !isUnfinished);
        const avoidable = Object.values(getSkillChoice(content, { kind })).filter(
            (skill) =>
                getDef(skill).isUnfinished &&
                finished.some(({ category }) => category === getDef(skill).category),
        );
        expect(avoidable, 'Swap them in the list of the class').toEqual([]);
    },
);

it.each(Object.keys(content.classes))('gives no two skills of %s quite the same colour', (kind) => {
    const { theme } = getActorDef(content, { kind });
    const colours = listChoosableSkills(content, { kind }).map(
        (skill) => (getSkillDef(content, skill).theme ?? theme)?.main,
    );
    expect(new Set(colours).size).toBe(colours.length);
});
