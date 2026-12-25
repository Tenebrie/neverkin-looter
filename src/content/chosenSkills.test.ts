import { expect, it } from 'vitest';
import { getSkillDef } from '../sim/content.ts';
import { listChoosableSkills } from '../sim/skillChoice.ts';
import { content } from './gameContent.ts';

it.each(Object.keys(content.classes))('puts every skill of %s in a category', (kind) => {
    const skills = listChoosableSkills(content, { kind });
    expect(skills.filter((skill) => getSkillDef(content, skill).category === undefined)).toEqual(
        [],
    );
});
