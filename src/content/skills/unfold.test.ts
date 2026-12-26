import { describe, expect, it } from 'vitest';
import { createSmallFight } from '../../../tests/support/smallFight.ts';
import { giveBuff } from '../../sim/buffs.ts';
import type { Actor } from '../../sim/world.ts';
import { floorModel } from '../actors/floorModel.ts';
import { stray } from '../actors/stray.ts';
import { inTheWay, toppled } from '../obstacles.ts';
import { checkout } from './checkout.ts';
import { unfold } from './unfold.ts';

/** A sofa at (0, 0) that looks along x, and unfolds as soon as someone is close enough. It deals 20. */
function meet() {
    const fight = createSmallFight({
        actors: {
            floorModel: { ...floorModel, maxHealth: 200 },
            stray: { ...stray, maxHealth: 100 },
        },
        skills: {
            unfold: { ...unfold, windup: 1, recovery: 1.5, values: { damage: 20 } },
            checkout: { ...checkout, windup: 0.8 },
        },
        buffs: { inTheWay: { ...inTheWay, seconds: 1.5 }, toppled },
    });
    const sofa = fight.spawn('floorModel', [0, 0]);
    sofa.facing = 0;
    const hitsOn = ({ id }: Actor) =>
        fight.events.flatMap((one) =>
            one.type === 'hit' && one.target === id ? [Math.round(one.amount)] : [],
        );
    return { ...fight, sofa, hitsOn, isDown: () => sofa.action?.executed === true };
}

describe('Unfold', () => {
    it('hits everyone in front of it, and nobody beside or behind it', async () => {
        const { spawn, run, hitsOn, isDown } = meet();
        const near = spawn('bystander', [2, 0]);
        const far = spawn('bystander', [4.6, 0.5]);
        const beside = spawn('bystander', [0, 3]);
        const behind = spawn('bystander', [-3, 0]);
        await run(3, isDown);
        expect([near, far, beside, behind].map(hitsOn)).toEqual([[20], [20], [], []]);
    });

    it('takes a while to fold up again, during which it goes nowhere', async () => {
        const { spawn, run, sofa, isDown } = meet();
        const hero = spawn('bystander', [2, 0]);
        await run(3, isDown);
        const { position } = structuredClone(sofa);
        hero.position = { x: -8, y: 0 };
        await run(1.4);
        expect(sofa.position).toEqual(position);
        expect('inTheWay' in sofa.buffs).toBe(true);
        await run(1);
        expect(sofa.position).not.toEqual(position);
        expect('inTheWay' in sofa.buffs).toBe(false);
    });

    it('hurts nobody and is in nobody’s way if it is thrown into the air while it rears up', async () => {
        const { content, spawn, run, sofa, hitsOn } = meet();
        const hero = spawn('bystander', [2, 0]);
        await run(3, () => (sofa.action?.elapsed ?? 0) > 30);
        // It is heavy, so it takes more than one attempt.
        for (let count = 0; count < 9 && !('airborne' in sofa.buffs); count++)
            giveBuff(content, sofa, 'airborne', hero.id);
        expect('airborne' in sofa.buffs).toBe(true);
        await run(0.8);
        expect(sofa.action?.executed ?? false).toBe(false);
        expect(hitsOn(hero)).toEqual([]);
        expect('inTheWay' in sofa.buffs).toBe(false);
    });

    it.each([
        ['trips', true],
        ['folded up, lets past', false],
    ])('%s a Stray that rolls into it', async (_name, isOut) => {
        const { spawn, control, run, sofa, isDown } = meet();
        const hero = spawn('bystander', [2, 0]);
        if (isOut) await run(3, isDown);
        else sofa.asleep = true;
        hero.position = { x: 20, y: 20 };
        control(sofa, () => ({}));
        const cart = spawn('stray', [-5, 0]);
        cart.facing = 0;
        cart.action = { skill: 'checkout', elapsed: 40, executed: false, aim: { x: 9, y: 0 } };
        control(cart, () => ({ aim: { x: 9, y: 0 } }));
        await run(1.2);
        expect('toppled' in cart.buffs).toBe(isOut);
    });
});
