import { describe, expect, it } from 'vitest';
import { BYSTANDER, createSmallFight } from '../../../tests/support/smallFight.ts';
import type { ActorDef, SkillDef } from '../../sim/content.ts';
import { giveBuff } from '../../sim/buffs.ts';
import { vendling } from '../actors/vendling.ts';
import { tin } from '../entities/tin.ts';
import { askedFor, refreshments } from './refreshments.ts';

/** Stands around and is a friend of the Vendling's. */
const PATIENT: ActorDef = {
    ...{ team: 'monsters', radius: 0.5, moveSpeed: 0, acceleration: 1000 },
    ...{ maxHealth: 100, skills: [] },
};

const poke: SkillDef = {
    ...{ windup: 0.1, recovery: 0.3, moveFactor: 0, area: { range: 2, arc: 1 } },
    execute(ctx) {
        for (const target of ctx.targets()) void ctx.damage(target, 1);
    },
};

/** A Vendling at (0, 0) and someone 7 units away along x, whom it faces. */
function meet({ walks = false } = {}) {
    const fight = createSmallFight({
        actors: {
            attacker: { ...BYSTANDER, skills: ['poke'] },
            vendling: { ...vendling, maxHealth: 65 },
            patient: { ...PATIENT, ...(walks && { moveSpeed: 6 }) },
        },
        skills: { poke, refreshments: { ...refreshments, windup: 1, cooldown: 8 } },
        buffs: { askedFor: { ...askedFor, seconds: 4 } },
        entities: { tin: { ...tin, treat: { ...tin.treat!, take: (ctx) => ctx.heal(0.25) } } },
    });
    const hero = fight.spawn('bystander', [7, 0]);
    const machine = fight.spawn('vendling', [0, 0]);
    machine.facing = 0;
    const listTins = () => fight.world.plainEntities.filter(({ kind }) => kind === 'tin');
    const ask = () => giveBuff(fight.content, machine, 'askedFor', machine.id);
    return { ...fight, hero, machine, listTins, ask };
}

describe('Refreshments', () => {
    it('come only once a friend was hurt', async () => {
        const { spawn, control, run, listTins } = meet();
        expect(await run(4, () => listTins().length > 0)).toBe(false);
        spawn('patient', [3, 4]);
        control(spawn('attacker', [3, 5.5]), () => ({ aim: { x: 3, y: 4 }, skill: 0 }));
        expect(await run(4, () => listTins().length > 0)).toBe(true);
    });

    it('roll out 2 units ahead, and only one lies there for each machine', async () => {
        const { run, control, machine, listTins, ask } = meet();
        let most = 0;
        ask();
        await run(3, () => listTins().length > 0);
        expect(listTins()[0]?.position.x).toBeCloseTo(machine.position.x + 2, 1);
        control(machine, () => ({ aim: { x: 9, y: 9 }, skill: 1 }));
        await run(20, () => {
            ask();
            most = Math.max(most, listTins().length);
            return false;
        });
        expect(most).toBe(1);
    });

    it('give a hurt friend a quarter of its health', async () => {
        const { run, spawn, ask, listTins } = meet({ walks: true });
        const friend = spawn('patient', [3, 3]);
        friend.health = 40;
        ask();
        await run(4, () => friend.health > 40);
        expect(friend.health).toBe(65);
        expect(listTins()).toEqual([]);
    });

    it('go to a player who is there first', async () => {
        const { run, spawn, hero, ask, listTins } = meet({ walks: true });
        const friend = spawn('patient', [3, 6]);
        friend.health = 40;
        hero.health = 500;
        ask();
        await run(3, () => listTins().length > 0);
        hero.position = { ...listTins()[0]!.position };
        await run(0.05);
        expect(hero.health).toBe(750);
        expect(friend.health).toBe(40);
    });

    it.each(['airborne', 'dead'])('stay inside if it is %s before they come', async (what) => {
        const { content, run, hero, machine, listTins, ask } = meet();
        ask();
        await run(3, () => machine.action?.skill === 'refreshments');
        await run(0.5);
        if (what === 'dead') machine.health = 0;
        else giveBuff(content, machine, 'airborne', hero.id);
        expect(await run(0.9, () => listTins().length > 0)).toBe(false);
    });
});
