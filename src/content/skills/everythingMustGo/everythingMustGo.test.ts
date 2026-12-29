import { describe, expect, it } from 'vitest';
import { createSmallFight } from '../../../../tests/support/smallFight.ts';
import { giveBuff } from '../../../sim/buffs.ts';
import { getMoveFactor } from '../../../sim/actorStats.ts';
import type { Actor } from '../../../sim/world.ts';
import { browser } from '../../actors/browser.ts';
import { bagSwing } from '../bagSwing.ts';
import { clearanceBuffs, everythingMustGo } from './everythingMustGo.ts';

/** A Browser with 100 health right in front of someone, whose bags deal 10 and whose special deals 20. */
function meet(distance = 1.2) {
    const fight = createSmallFight({
        actors: { browser: { ...browser, maxHealth: 100 } },
        skills: {
            bagSwing: { ...bagSwing, values: { damage: 10 } },
            everythingMustGo: { ...everythingMustGo, windup: 0.9, values: { damage: 20 } },
        },
        buffs: { ...clearanceBuffs, emptyHanded: { moveFactor: 1.5, damageDealt: 0.5 } },
    });
    const hero = fight.spawn('bystander', [0, 0]);
    const shopper = fight.spawn('browser', [distance, 0]);
    shopper.facing = Math.PI;
    const isLettingGo = () => shopper.action?.skill === 'everythingMustGo';
    const countUses = () =>
        fight.events.filter((one) => one.type === 'skill' && one.skill === 'everythingMustGo')
            .length;
    const hitsOn = ({ id }: Actor) =>
        fight.events.flatMap((one) =>
            one.type === 'hit' && one.target === id ? [Math.round(one.amount)] : [],
        );
    return { ...fight, hero, shopper, isLettingGo, countUses, hitsOn };
}

describe('Everything Must Go', () => {
    it('only comes once half of its health is gone, all around, and once', async () => {
        const { run, spawn, shopper, isLettingGo, countUses, hitsOn } = meet();
        const behind = spawn('bystander', [3.5, 0]);
        const away = spawn('bystander', [6, 0]);
        shopper.health = 51;
        expect(await run(3, isLettingGo)).toBe(false);
        shopper.health = 50;
        expect(await run(3, isLettingGo)).toBe(true);
        await run(8);
        expect(countUses()).toBe(1);
        expect(hitsOn(behind)).toEqual([20]);
        expect(hitsOn(away)).toEqual([]);
    });

    it('leaves it faster, and with less to hit with', async () => {
        const { content, run, hero, shopper, hitsOn } = meet();
        await run(2);
        expect(new Set(hitsOn(hero))).toEqual(new Set([10]));
        const before = getMoveFactor(content, { ...shopper, action: null }, 'now');
        shopper.health = 50;
        await run(5);
        expect(hitsOn(hero)).toContain(20);
        expect(hitsOn(hero).at(-1)).toBe(5);
        expect(getMoveFactor(content, { ...shopper, action: null }, 'now')).toBeCloseTo(
            before * 1.5,
        );
    });

    it('hits nobody if it dies on the way', async () => {
        const { run, hero, shopper, isLettingGo, countUses } = meet();
        shopper.health = 50;
        await run(3, isLettingGo);
        await run(0.5);
        const { health } = hero;
        shopper.health = 0;
        await run(2);
        expect(countUses()).toBe(0);
        expect(hero.health).toBe(health);
    });

    it('starts over once it is back on the ground, if it was thrown into the air on the way', async () => {
        const { content, run, hero, shopper, isLettingGo, countUses } = meet();
        shopper.health = 50;
        await run(3, isLettingGo);
        await run(0.5);
        giveBuff(content, shopper, 'airborne', hero.id);
        await run(0.1);
        expect(shopper.action).toBeNull();
        expect(countUses()).toBe(0);
        // Still with everything in its arms.
        expect('emptyHanded' in shopper.buffs).toBe(false);
        await run(6);
        expect(countUses()).toBe(1);
        expect('emptyHanded' in shopper.buffs).toBe(true);
    });
});
