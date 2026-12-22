import { expect, it } from 'vitest';
import type { Content } from '../sim/content.ts';
import { describeExperience } from './experienceBar.ts';

const content: Pick<Content, 'levels'> = {
    levels: { thresholds: [100, 300], worth: { ordinary: 1, ranks: {} } },
};

it('shows the way from this level to the next', () => {
    const at = (experience: number) => describeExperience(content, { experience });
    expect(at(0)).toMatchObject({ level: 1, part: 0 });
    expect(at(25.7)).toMatchObject({ level: 1, text: '25 of 100 experience to level 2' });
    expect(at(150)).toMatchObject({ level: 2, part: 0.25 });
    // Full at the highest, where there is nothing left to gain.
    expect(at(300)).toMatchObject({ level: 3, part: 1 });
});

it('shows nothing in a game without levels', () => {
    expect(describeExperience({}, { experience: 5 })).toBeUndefined();
});
