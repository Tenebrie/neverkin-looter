import { describe, expect, it } from 'vitest';
import { BYSTANDER, createSmallFight } from '../../../tests/support/smallFight.ts';
import { vendling } from '../actors/vendling.ts';
import { shakenCan } from './shakenCan.ts';

const NUMBERS = { damage: 10, radius: 2, roll: 0.5, fuse: 1, kick: 4, shove: 2 };

/** As in `shakenCan.test.ts`: a machine at (0, 0) rolls one can to (5.5, 0), where it bursts a second later. */
function meet() {
    const fight = createSmallFight({
        actors: {
            vendling: { ...vendling, skills: ['shakenCan'], onFriendHurt: () => undefined },
            friend: { ...BYSTANDER, team: 'monsters', maxHealth: 100 },
        },
        skills: { shakenCan: { ...shakenCan, windup: 0.3, values: NUMBERS } },
    });
    const hero = fight.spawn('bystander', [7, 0]);
    const machine = fight.spawn('vendling', [0, 0]);
    machine.facing = 0;
    const friend = fight.spawn('friend', [2.2, 0]);
    let isUsed = false;
    fight.control(machine, () => {
        const wish = isUsed ? {} : { skill: 0 as const };
        isUsed = true;
        return { aim: { x: 7, y: 0 }, ...wish };
    });
    return { ...fight, hero, friend };
}

/** How long a can rolls that is kicked this long after it came to rest, in ticks. */
async function timeKick(after: number) {
    const { run, world, events, hero, friend, control } = meet();
    const isResting = () => events.filter(({ type }) => type === 'telegraph').length === 2;
    await run(3, isResting);
    await run(after);
    control(hero, () => ({ move: { x: hero.position.x > 6 ? -1 : 0, y: 0 }, aim: { x: 0, y: 0 } }));
    const isKicked = () =>
        events.some((one) => one.type === 'telegraph' && one.variant === 'kicked');
    expect(await run(1, isKicked)).toBe(true);
    const kicked = world.tick;
    expect(await run(1, () => friend.drag !== undefined)).toBe(true);
    return world.tick - kicked;
}

describe('a shaken can', () => {
    it('rolls as long as it is shown to when it is kicked, however long it lay there', async () => {
        const times = [];
        for (const after of [0, 0.3, 0.7]) times.push(await timeKick(after));
        const shown = NUMBERS.roll * 60;
        expect(times).toEqual(times.map(() => shown));
    });
});
