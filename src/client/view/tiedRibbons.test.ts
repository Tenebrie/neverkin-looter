import { expect, it } from 'vitest';
import { content } from '../../content/gameContent.ts';
import type { Fan } from '../../sim/api.ts';
import type { SkillName } from '../../sim/names.ts';
import { describeEventEffects } from './eventEffects.ts';
import { createRecentHits } from './recentHits.ts';

/** What is seen of an attack, by its styles, with how many ribbons each has. */
const show = (skill: SkillName, fan?: Fan) =>
    describeEventEffects(
        content,
        {
            ...{ type: 'skill', actor: 1, kind: 'dancer', skill },
            ...{ position: { x: 0, y: 0 }, facing: 0, ...(fan && { fan }) },
        },
        new Map(),
        createRecentHits(),
    ).map(({ style, ribbons = 0 }) => [style, ribbons] as const);

it('hangs ribbons on a blade, as many as it ties', () => {
    expect(show('ribbonLashSword')).toEqual([
        ['lash', 1],
        ['slash', 0],
    ]);
    expect(show('ribbonLashSwordHeavy')).toEqual([
        ['lash', 2],
        ['slash', 0],
    ]);
    // It comes down, with nothing to see of its own but where it lands.
    expect(show('ribbonLashMaulHeavy')).toEqual([['fallingLash', 2]]);
});

it('ties them to what is shot, and to only as many of many shots', () => {
    expect(show('ribbonLashHandgun')).toEqual([['shot', 1]]);
    expect(show('ribbonLashHandgunHeavy')).toEqual([['shot', 2]]);
    expect(show('ribbonLashHeavy')).toEqual([['needle', 2]]);
    const pellets = show('ribbonLashShotgunHeavy', { shots: 12, arc: 1 });
    expect(pellets).toHaveLength(12);
    expect(pellets.filter(([, ribbons]) => ribbons > 0)).toEqual([
        ['pellets', 1],
        ['pellets', 1],
    ]);
});

it('shows her skirt fly open in a Pirouette, beside what her weapon does', () => {
    expect(show('pirouetteSword').map(([style]) => style)).toEqual(['slash', 'custom pirouette']);
});
