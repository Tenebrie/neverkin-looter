import { expect, it } from 'vitest';
import { getActorDef, getSkillDef } from '../sim/content.ts';
import { listChoosableSkills } from '../sim/skillChoice.ts';
import { content } from './gameContent.ts';

it.each(Object.keys(content.classes))('puts every skill of %s in a category', (kind) => {
    const skills = listChoosableSkills(content, { kind });
    expect(skills.filter((skill) => getSkillDef(content, skill).category === undefined)).toEqual(
        [],
    );
});

/** How many skills of each category open at each level, without the dodge that comes with a body. */
function describeKit(kind: string) {
    const { opensAt = {}, dodge } = getActorDef(content, { kind });
    const skills = listChoosableSkills(content, { kind }).filter((skill) => skill !== dodge);
    const categories = skills.map((skill) => getSkillDef(content, skill).category).sort();
    const levels = skills.map((skill) => opensAt[skill] ?? 1).sort();
    return { categories, levels };
}

it('gives every class as many skills of each category, which open at the same levels', () => {
    const [first, ...others] = Object.keys(content.classes).map(describeKit);
    expect(first?.categories).toHaveLength(10);
    for (const kit of others) expect(kit).toEqual(first);
});

it.each(Object.keys(content.classes))('gives no two skills of %s quite the same colour', (kind) => {
    const { theme } = getActorDef(content, { kind });
    const colours = listChoosableSkills(content, { kind }).map(
        (skill) => (getSkillDef(content, skill).theme ?? theme)?.main,
    );
    expect(new Set(colours).size).toBe(colours.length);
});
