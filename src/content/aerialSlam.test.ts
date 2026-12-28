import { SKILLED_LEVEL } from '../../tests/support/skilledLevel.ts';
import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { ActorDef, Content, ItemDef } from '../sim/api.ts';
import { giveBuff } from '../sim/buffs.ts';
import type { EventOf, SimEvent } from '../sim/events.ts';
import { getExperienceAt } from '../sim/levels.ts';
import { createSimulation } from '../sim/simulation.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { HEAVY } from './attacks/weaponAttacks.ts';
import { content as game } from './gameContent.ts';
import { aerialSlam } from './skills/aerialSlam.ts';
import type { WeaponKind } from './weaponKinds.ts';

/** Stands still and takes everything, but can be pushed. */
const post: ActorDef = {
    ...{ radius: 0.45, moveSpeed: 0, acceleration: 1, maxHealth: 1e9 },
    ...{ team: 'monsters', skills: [] },
};
const make = (kind: WeaponKind, damage: number, speed = 1): ItemDef => {
    const found = Object.values<ItemDef>(game.items).find(({ weapon }) => weapon?.kind === kind);
    if (!found?.weapon) throw new Error(`No weapon is a ${kind}`);
    const weapon = { ...found.weapon, damage: { min: damage, max: damage }, speed };
    return { ...found, weapon, stats: {} };
};
const { warden } = game.classes;
// Numbers of its own, so that balance changes don't matter here. Nothing is critical, so that hits can be compared.
const values = {
    ...{ damage: 1, sap: 4, heavySap: 9, beside: 0.5, radius: 1.2 },
    ...{ nudge: 0.2, push: 0.6, knock: 1.5 },
};
const content: Content = {
    ...game,
    actors: { ...game.actors, post },
    items: {
        ...game.items,
        ...{ sword: make('sword', 10), heavySword: make('sword', 30, 0.5) },
        ...{ pistol: make('handgun', 20), spear: make('spear', 40) },
        maul: make('maul', 40),
    },
    classes: {
        ...game.classes,
        warden: { ...warden, skills: ['aerialSlam', 'guardiansFury'], stats: { spellPower: 0 } },
    },
    skills: {
        ...game.skills,
        ...Object.fromEntries(
            Object.entries(aerialSlam).map(([name, skill]) => [name, { ...skill, values }]),
        ),
    },
};
/** How far the heavy attack of a spear pushes by itself, whatever the skill does. */
const SWEPT = 2;
const [BUILDER, FURY] = [0, 1];

function setUp(held: readonly string[], spots: readonly (readonly [number, number])[]) {
    const world = createWorld(1);
    // Only what the skill does itself. What every weapon does is tested in `knocks.test.ts`.
    world.handling = { knock: { light: 0, heavy: 0 } };
    const simulation = createSimulation(content, world, strictHost);
    const briar = spawnActor(world, content, 'warden', { x: 0, y: 0 }, { body: 'human' });
    briar.experience = getExperienceAt(game.levels, SKILLED_LEVEL);
    const [mainHand, offHand] = held.map((kind, index) => ({ id: 900 + index, kind }));
    briar.inventory = {
        bag: [],
        worn: { ...(mainHand && { mainHand }), ...(offHand && { offHand }) },
    };
    const posts = spots.map(([x, y]) => spawnActor(world, content, 'post', { x, y }));
    /** Attacks once, and returns what came of it until everything had landed, without the sap that rises by itself. */
    const attack = async (slot = BUILDER) => {
        const events: SimEvent[] = [];
        const before = posts.map(({ position }) => position.x);
        briar.buffs = Object.fromEntries(
            Object.entries(briar.buffs).filter(([name]) => name !== 'sap' && name !== 'rising'),
        );
        if (slot === FURY) giveBuff(content, briar, 'sap', briar.id, { stacks: 100 });
        const thrown = new Set<number>();
        let [ticks, sap] = [0, 0];
        for (let tick = 0; tick < 75; tick++) {
            const input = { move: { x: 0, y: 0 }, aim: { x: 5, y: 0 } };
            const asked = tick === 0 ? { ...input, skill: slot } : input;
            events.push(...(await simulation.step(new Map([[briar.id, asked]]))));
            if (briar.action) ticks++;
            for (const { id, buffs } of posts) if (buffs.airborne) thrown.add(id);
            // Before any more has risen, which takes a second.
            if (tick === 50) sap = briar.buffs.sap?.stacks ?? 0;
        }
        const hits = events.filter((event): event is EventOf<'hit'> => event.type === 'hit');
        return {
            ticks,
            sap,
            hits: posts.map(({ id }) =>
                hits.flatMap(({ target, amount }) => (target === id ? [Math.round(amount)] : [])),
            ),
            pushed: posts.map(({ position }, index) => position.x - (before[index] ?? 0)),
            areThrown: posts.map(({ id }) => thrown.has(id)),
        };
    };
    return { attack };
}

describe('Aerial Slam', () => {
    it.each([
        ['spear', SWEPT],
        ['sword', values.push],
        ['maul', values.push],
    ])(
        'nudges with the light attacks of a %s, and pushes with the heavy one',
        async (weapon, push) => {
            const { attack } = setUp([weapon], [[2, 0]]);
            const pushes = [await attack(), await attack(), await attack()];
            const expected = [values.nudge, values.nudge, push];
            pushes.forEach(({ pushed }, index) =>
                expect(pushed[0]).toBeCloseTo(expected[index]!, 1),
            );
        },
    );

    it('splashes with light shots, and knocks back with the heavy one', async () => {
        const { attack } = setUp(
            ['pistol'],
            [
                [4, 0],
                [4.4, 1.1],
            ],
        );
        for (let light = 0; light < 2; light++) {
            const { hits, pushed, areThrown } = await attack();
            expect(areThrown).toEqual([false, false]);
            expect(hits).toEqual([[20], [10]]);
            expect(pushed).toEqual([0, 0]);
        }
        const { pushed, areThrown } = await attack();
        expect(pushed[0]).toBeCloseTo(values.knock, 1);
        expect(areThrown).toEqual([true, true]);
    });

    it('slams with both weapons, in full, but pushes and brings sap only once', async () => {
        const [one, two] = [
            setUp(['sword'], [[2.5, 0]]),
            setUp(['sword', 'heavySword'], [[2.5, 0]]),
        ];
        for (const { attack } of [one, two]) for (let light = 0; light < 2; light++) await attack();
        const [single, both] = [await one.attack(), await two.attack()];
        expect(single.hits).toEqual([[10 * HEAVY.damage]]);
        expect(both.hits).toEqual([[10 * HEAVY.damage, 30 * HEAVY.damage]]);
        expect(both.pushed[0]).toBeCloseTo(single.pushed[0]!);
        expect([single.sap, both.sap]).toEqual([values.heavySap, values.heavySap]);
    });

    it('throws up whoever either of two weapons hits', async () => {
        const { attack } = setUp(
            ['maul', 'maul'],
            [
                [2.5, 3.6],
                [2.5, -3.6],
            ],
        );
        await attack();
        await attack();
        const { hits, areThrown } = await attack();
        expect(areThrown).toEqual([true, true]);
        expect(hits).toEqual([[40 * HEAVY.damage], [40 * HEAVY.damage]]);
    });
});

it('slashes in turns in Guardian’s Fury, each as fast as its own weapon', async () => {
    const { attack } = setUp(['sword', 'heavySword'], [[2, 0]]);
    const slashes = [await attack(FURY), await attack(FURY), await attack(FURY)];
    const [quick = 0, slow = 0, again = 0] = slashes.map(({ ticks }) => ticks);
    expect(Math.abs(slow - 2 * quick)).toBeLessThanOrEqual(2);
    expect(Math.abs(again - quick)).toBeLessThanOrEqual(1);
    for (const { hits } of slashes) expect(hits[0]).toHaveLength(1);
});
