import { expect, it } from 'vitest';
import { content } from '../../content/gameContent.ts';
import type { SkillName } from '../../sim/names.ts';
import { describeEventEffects } from './eventEffects.ts';
import { createRecentHits } from './recentHits.ts';

/** What is seen of an attack, by its styles. */
const show = (skill: SkillName) =>
    describeEventEffects(
        content,
        {
            ...{ type: 'skill', actor: 1, kind: 'dancer', skill },
            ...{ position: { x: 0, y: 0 }, facing: 0 },
        },
        new Map(),
        createRecentHits(content),
    ).map(({ style }) => style);

it('shows the attacks of her weapon as anyone else does', () => {
    expect(show('ribbonLashSword')).toEqual(['slash']);
    expect(show('ribbonLashHandgun')).toEqual(['shot']);
    expect(show('ribbonLashHandgunHeavy')).toEqual(['shot']);
});

it('shows her skirt fly open in a Pirouette, beside what her weapon does', () => {
    expect(show('pirouetteSword')).toEqual(['slash', 'custom pirouette']);
});
