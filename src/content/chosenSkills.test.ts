import { expect, it } from 'vitest';
import { getSkillDef } from '../sim/content.ts';
import { listChoosableSkills } from '../sim/skillChoice.ts';
import { content } from './gameContent.ts';

it.each(Object.keys(content.classes))('puts every skill of %s in a section of the list', (kind) => {
    const skills = listChoosableSkills(content, { kind });
    expect(skills.filter((skill) => getSkillDef(content, skill).section === undefined)).toEqual([]);
});
