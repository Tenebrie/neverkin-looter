import { expect, it } from 'vitest';
import { createSmallFight } from '../../tests/support/smallFight.ts';
import type { SkillDef } from './content.ts';
import type { EventOf } from './events.ts';

const SHOTS = 6;
/** Where the pellets of each use set off and go. */
const seen: string[] = [];
const blast: SkillDef = {
    ...{ windup: 0.05, recovery: 0.1, moveFactor: 0, area: { range: 7, arc: 0.2 } },
    ...{ attack: 'light', followsAim: true },
    fanBy: () => ({ shots: SHOTS, arc: 0.2, bunch: { wide: 0.5 } }),
    execute(ctx) {
        seen.push(ctx.shots.map(({ heading, aside }) => `${heading} ${aside}`).join(', '));
    },
};

it('no two blasts of a shotgun fly the same way, as each rolls its own luck', async () => {
    seen.length = 0;
    const fight = createSmallFight({
        actors: {
            gunner: {
                ...{ team: 'players', radius: 0.5, moveSpeed: 6, acceleration: 100 },
                ...{ maxHealth: 100, skills: ['blast'] },
            },
        },
        skills: { blast },
    });
    const gunner = fight.spawn('gunner', [0, 0]);
    // Far away, so that they always face exactly the same way.
    fight.control(gunner, () => ({ aim: { x: 100, y: 0 }, skill: 0 }));
    await fight.run(3);
    const rolled = fight.events
        .filter((event): event is EventOf<'skill'> => event.type === 'skill')
        .map(({ fan }) => fan?.bunch?.luck);
    expect(seen.length).toBeGreaterThan(10);
    // Each blast rolls something else ...
    expect(new Set(rolled).size).toBe(seen.length);
    // ... and flies by it.
    expect(new Set(seen).size).toBe(seen.length);
});
