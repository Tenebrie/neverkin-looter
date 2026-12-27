import { describe, expect, it } from 'vitest';
import { BYSTANDER, createSmallFight } from '../../../tests/support/smallFight.ts';
import { vendling } from '../actors/vendling.ts';
import { shakenCan } from './shakenCan.ts';

const NUMBERS = { damage: 10, radius: 2, roll: 0.5, fuse: 1, kick: 4, shove: 2 };

/** A machine at (0, 0) that rolls one can at someone 7 units away along x, and a friend of its beside the way. */
function meet(friendAt: [number, number] = [2.2, 0]) {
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
    const friend = fight.spawn('friend', friendAt);
    let isUsed = false;
    fight.control(machine, () => {
        const wish = isUsed ? {} : { skill: 0 as const };
        isUsed = true;
        return { aim: { x: 7, y: 0 }, ...wish };
    });
    return { ...fight, hero, friend, full: hero.health };
}

describe('a shaken can', () => {
    it('stops short of someone, and hurts them if they stay', async () => {
        const { run, hero, full } = meet();
        await run(1.6);
        expect(hero.health).toBe(full);
        await run(0.6);
        expect(hero.health).toBe(full - NUMBERS.damage);
    });

    it('does nothing to whoever walks away from it', async () => {
        const { run, hero, full, control } = meet();
        control(hero, () => ({ move: { x: 1, y: 0 }, aim: { x: 0, y: 0 } }));
        await run(3);
        expect(hero.health).toBe(full);
    });

    it('is kicked back by whoever walks into it, and sends the machine’s friends flying', async () => {
        const { run, hero, friend, full, control } = meet();
        await run(0.9);
        control(hero, () => ({
            move: { x: hero.position.x > 6 ? -1 : 0, y: 0 },
            aim: { x: 0, y: 0 },
        }));
        await run(2.5);
        expect(hero.health).toBe(full);
        expect(Math.abs(friend.position.x - 2.2)).toBeGreaterThan(1);
        expect(friend.health).toBe(100);
    });
});
