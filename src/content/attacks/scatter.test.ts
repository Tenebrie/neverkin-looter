import { beforeEach, describe, expect, it } from 'vitest';
import { strictHost } from '../../../tests/support/host.ts';
import type { ItemDef, PelletsDef, WeaponDef } from '../../sim/api.ts';
import type { EventOf } from '../../sim/events.ts';
import { createSimulation } from '../../sim/simulation.ts';
import { getFanNow } from '../../sim/stats.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import type { AttackHit } from '../defineWeaponSkill.ts';
import { defineWeaponSkill } from '../defineWeaponSkill.ts';
import { content } from '../gameContent.ts';
import { ballastGun } from '../items/ballastGun.ts';
import { HEAVY } from './weaponAttacks.ts';

const DAMAGE = 100;
/** Guns with numbers of their own, so that balance changes don't matter here. */
const make = (pellets?: PelletsDef, life = 0): ItemDef => {
    const weapon: WeaponDef = { ...ballastGun.weapon! };
    delete weapon.pellets;
    return {
        ...ballastGun,
        types: { life },
        weapon: {
            ...weapon,
            damage: { min: DAMAGE, max: DAMAGE },
            speed: 1,
            ...(pellets && { pellets }),
        },
    };
};
const items = {
    six: make({ count: 6, less: 0.75 }),
    ten: make({ count: 10, less: 0.8 }),
    plain: make(),
    healing: make({ count: 6, less: 0.75 }, 1),
};

let heard: AttackHit[] = [];
beforeEach(() => void (heard = []));
const { warden } = content.classes;
const fixed = {
    ...content,
    items: { ...content.items, ...items },
    skills: {
        ...content.skills,
        ...defineWeaponSkill('trial', 'sword', {
            name: 'Trial',
            description: () => '',
            icon: 'M0 0 Z',
            theme: { hot: 0, main: 0, deep: 0 },
            category: 'basic',
            scales: { damage: 'weapon' },
            pace: { windup: 0.2, recovery: 0.2 },
            combo: { lights: 1, buff: 'drawing' },
            values: { damage: 1 },
            onHit: (_, hit) => heard.push(hit),
        }),
    },
    classes: { ...content.classes, warden: { ...warden, stats: {}, skills: ['trial'] } },
};

function setup(kind: keyof typeof items) {
    const world = createWorld(1);
    const simulation = createSimulation(fixed, world, strictHost);
    const player = spawnActor(world, fixed, 'warden', { x: 0, y: 0 }, { body: 'human' });
    player.inventory = { bag: [], worn: { mainHand: { id: 900, kind } } };
    /** Shoots once, and returns every hit and heal. */
    const shoot = async (ally?: number) => {
        const hits: EventOf<'hit'>[] = [];
        const heals: EventOf<'heal'>[] = [];
        for (let tick = 0; tick < 70; tick++) {
            const input = {
                move: { x: 0, y: 0 },
                aim: { x: 9, y: 0 },
                ...(ally !== undefined && { ally }),
                ...(tick === 0 && { skill: 0 }),
            };
            for (const event of await simulation.step(new Map([[player.id, input]])))
                if (event.type === 'hit') hits.push(event);
                else if (event.type === 'heal') heals.push(event);
        }
        const count = (target?: number) =>
            hits
                .filter((hit) => target === undefined || hit.target === target)
                .reduce((sum, { shots = 1 }) => sum + shots, 0);
        // Without the critical ones, so that chance doesn't matter.
        const each = hits.flatMap(({ amount, shots = 1, critical }) =>
            critical ? [] : [amount / shots],
        );
        return { hits, heals, count, each };
    };
    const add = (x: number, y = 0) => spawnActor(world, fixed, 'targetDummy', { x, y });
    return { world, player, shoot, add };
}

describe('a bunch of pellets', () => {
    it('is as many as the weapon says, each dealing as much less', async () => {
        for (const [kind, count, each] of [
            ['six', 6, 25],
            ['ten', 10, 20],
            ['plain', 1, 100],
        ] as const) {
            const { player, shoot, add } = setup(kind);
            expect(getFanNow(fixed, player, 'trialShotgun')?.shots).toBe(count);
            add(1.2);
            const light = await shoot();
            expect(light.count(), kind).toBe(count);
            for (const amount of light.each) expect(amount).toBeCloseTo(each);
        }
    });

    it('is twice as many from both barrels, which share the damage of a heavy attack', async () => {
        const { player, shoot, add } = setup('six');
        const [light, heavy] = ['trialShotgun', 'trialShotgunHeavy'].map((skill) =>
            getFanNow(fixed, player, skill),
        );
        expect(heavy?.shots).toBe(12);
        expect(heavy?.arc).toBeGreaterThan(light?.arc ?? Infinity);
        add(1.1);
        await shoot();
        const both = await shoot();
        expect(both.count()).toBe(12);
        for (const amount of both.each) expect(amount).toBeCloseTo((25 * HEAVY.damage) / 2);
    });

    it('hits one enemy with all of them up close, and with fewer the further away they are', async () => {
        const counts = [];
        for (const far of [1.2, 6.5]) {
            const { shoot, add } = setup('six');
            add(far);
            // Each shot is messy in its own way.
            let sum = 0;
            for (let time = 0; time < 8; time++) sum += (await shoot()).count() / 8;
            counts.push(sum);
        }
        const [close = 0, end = 0] = counts;
        expect(close).toBeGreaterThan(5.9);
        expect(end).toBeLessThan(close * 0.9);
        expect(end).toBeGreaterThan(close * 0.3);
        const { shoot, add } = setup('six');
        add(9);
        expect((await shoot()).count()).toBe(0);
    });

    it('lands as one hit where they get there at the same moment', async () => {
        const { shoot, add } = setup('six');
        add(1.2);
        const { hits } = await shoot();
        expect(hits.length).toBeLessThanOrEqual(2);
    });

    it('spreads over several enemies, and none is hit through another', async () => {
        const { shoot, add } = setup('six');
        const front = [add(3, -0.45), add(3, 0.45)];
        const behind = add(4.4);
        const { count } = await shoot();
        for (const { id } of front) expect(count(id)).toBeGreaterThan(0);
        expect(count(behind.id)).toBe(0);
        expect(count()).toBe(6);
    });

    it('tells the skill of each enemy once, however many hit them and when', async () => {
        const { shoot, add } = setup('six');
        // Far enough that they don't all arrive together.
        const dummies = [add(3.5, -0.6), add(3.5, 0.6)];
        for (let time = 0; time < 2; time++) {
            heard = [];
            const { count } = await shoot();
            expect(count()).toBeGreaterThan(2);
            const met = heard.flatMap(({ targets }) => targets.map(({ id }) => id));
            expect(met.toSorted()).toEqual(dummies.map(({ id }) => id).toSorted());
            expect(heard.filter(({ isFirst }) => isFirst)).toHaveLength(1);
        }
    });

    it('never misses whoever is straight ahead, with one from each barrel', async () => {
        const { shoot, add } = setup('plain');
        add(6);
        expect((await shoot()).count()).toBe(1);
        expect((await shoot()).count()).toBe(2);
    });

    it('heals an ally close by with all of them, and one far away with no more', async () => {
        const healed = [];
        for (const far of [1.2, 6.5]) {
            const { world, shoot } = setup('healing');
            const ally = spawnActor(world, fixed, 'warden', { x: far, y: 0 }, { body: 'human' });
            ally.health = 1;
            const { heals } = await shoot(ally.id);
            expect(heals).toHaveLength(1);
            healed.push(heals[0]?.amount ?? 0);
        }
        const [close = 0, away = 0] = healed;
        expect(away).toBeGreaterThan(0);
        expect(close).toBeGreaterThanOrEqual(away);
    });
});
