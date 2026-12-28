import { SKILLED_LEVEL } from '../../tests/support/skilledLevel.ts';
import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { NO_STEPS } from '../../tests/support/noSteps.ts';
import type { ActorDef, Content, ItemDef, SkillDef } from '../sim/api.ts';
import type { EventOf, SimEvent } from '../sim/events.ts';
import { getExperienceAt } from '../sim/levels.ts';
import { createSimulation } from '../sim/simulation.ts';
import type { ActorInput, Vec2 } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { weaponAttacks } from './attacks/weaponAttacks.ts';
import { content as game } from './gameContent.ts';
import { RIBBONS } from './ribbons.ts';
import { heartstrings } from './skills/heartstrings.ts';
import { naturalNuisance } from './skills/naturalNuisance.ts';
import { pirouette } from './skills/pirouette/pirouette.ts';
import { ribbonLash } from './skills/ribbonLash.ts';
import type { WeaponKind } from './weaponKinds.ts';

const KINDS = Object.keys(weaponAttacks) as WeaponKind[];
/** Stands still and takes everything. */
const post: ActorDef = {
    ...{ radius: 0.45, moveSpeed: 0, acceleration: 1, maxHealth: 1e9 },
    ...{ team: 'monsters', fixed: true, skills: [] },
};
const make = (kind: WeaponKind): ItemDef => {
    const found = Object.values<ItemDef>(game.items).find(({ weapon }) => weapon?.kind === kind);
    if (!found?.weapon) throw new Error(`No weapon is a ${kind}`);
    const weapon = { ...found.weapon, damage: { min: 20, max: 20 }, speed: 1 };
    // Only hits, without what their types leave behind.
    return { ...found, weapon, stats: {}, types: {}, weakType: 'physical' };
};
const withValues = (skills: Readonly<Record<string, SkillDef>>, values: Record<string, number>) =>
    Object.fromEntries(
        Object.entries(skills).map(([name, def]) => [name, { ...def, values, adds: {} }]),
    );
const plain = { attackDamage: 0, spellPower: 0, criticalChance: 0 };

// Numbers of its own, so that balance changes don't matter here.
const content: Content = {
    ...game,
    actors: { ...game.actors, post },
    items: { ...game.items, ...Object.fromEntries(KINDS.map((kind) => [kind, make(kind)])) },
    classes: {
        ...game.classes,
        dancer: {
            ...game.classes.dancer,
            stats: { ...plain, attackDamage: 10 },
            skills: ['ribbonLash', 'pirouette', 'heartstrings'],
            opensAt: {},
        },
        warden: {
            ...game.classes.warden,
            stats: { ...plain, attackDamage: 10 },
            skills: ['naturalNuisance'],
            opensAt: {},
        },
    },
    skills: {
        ...game.skills,
        ...withValues(ribbonLash, { damage: 1, beside: 0.5, radius: 1.2 }),
        ...withValues(heartstrings, { damage: 1, cut: 2, torn: 1, beside: 0.5, radius: 1.2 }),
        ...withValues(pirouette, { damage: 1, cut: 2, seconds: 0.2 }),
        ...withValues(naturalNuisance, { damage: 1, roots: 3, bleed: 1, radius: 4 }),
    },
};
const [LASH, PIROUETTE, HEARTSTRINGS, NUISANCE] = [0, 1, 2, 0];

type Spot = readonly [x: number, y: number];

function setUp(held: readonly string[], spots: readonly Spot[], kind = 'dancer') {
    const world = createWorld(1);
    world.handling = NO_STEPS;
    const simulation = createSimulation(content, world, strictHost);
    const player = spawnActor(world, content, kind, { x: 0, y: 0 }, { body: 'human' });
    player.experience = getExperienceAt(game.levels, SKILLED_LEVEL);
    const [mainHand, offHand] = held.map((one, index) => ({ id: 900 + index, kind: one }));
    player.inventory = {
        bag: [],
        worn: { ...(mainHand && { mainHand }), ...(offHand && { offHand }) },
    };
    const posts = spots.map(([x, y]) => spawnActor(world, content, 'post', { x, y }));
    const events: SimEvent[] = [];
    const run = async (seconds: number, input: Partial<ActorInput> = {}) => {
        for (let tick = 0; tick < Math.round(seconds * 60); tick++) {
            const all = { move: { x: 0, y: 0 }, aim: { x: 5, y: 0 }, ...input };
            events.push(...(await simulation.step(new Map([[player.id, all]]))));
        }
    };
    /** Uses a skill once, and waits until everything has landed. */
    const use = async (skill: number, aim: Vec2 = { x: 5, y: 0 }) => {
        await run(1 / 60, { skill, aim });
        await run(1.2, { aim });
    };
    /** Ties ribbons to these, one after another. */
    const send = async (...targets: readonly { id: number }[]) => {
        world.ties = targets.map(({ id }) => ({
            ...{ id: world.nextId++, kind: 'held', owner: player.id },
            ...{ from: { actor: player.id }, to: { actor: id } },
            ...{ since: world.tick, until: world.tick + 6000 },
        }));
        await run(1 / 60);
    };
    const of = <Type extends SimEvent['type']>(type: Type) =>
        events.filter((event): event is EventOf<Type> => event.type === type);
    const listUsed = () =>
        of('skill').flatMap(({ actor, skill, hand }) =>
            actor === player.id ? [hand === undefined ? skill : `${skill} ${hand}`] : [],
        );
    /** Each hit on someone, but for what only follows from it, by a ribbon or by the weapon. */
    const hitsOn = (target: { id: number } | undefined, by: 'ribbon' | 'weapon') =>
        of('hit').filter(
            ({ target: hit, cause, unforeseen = false }) =>
                hit === target?.id && !cause && unforeseen === (by === 'ribbon'),
        );
    /** How many ribbons hold on to each of them. */
    const countTies = () =>
        posts.map(
            ({ id }) =>
                (world.ties ?? []).filter(({ to }) => 'actor' in to && to.actor === id).length,
        );
    return { world, player, posts, run, use, send, of, listUsed, hitsOn, countTies };
}

const nameWith = (skill: string, main: string, kind: string | undefined) => {
    if (kind === main) return skill;
    const suffix = kind ?? 'bareHands';
    return `${skill}${suffix.charAt(0).toUpperCase()}${suffix.slice(1)}`;
};
const EVERY_KIND = [...KINDS, undefined];
const inHands = (kind: string | undefined) => (kind === undefined ? [] : [kind]);

describe('Ribbon Lash', () => {
    it.each(EVERY_KIND)(
        'ties one ribbon with a light attack and two with the heavy one, with %s',
        async (kind) => {
            const { use, listUsed, countTies } = setUp(inHands(kind), [[1.8, 0]]);
            const counts = [];
            for (let attack = 0; attack < 3; attack++) {
                await use(LASH);
                counts.push(...countTies());
            }
            const name = nameWith('ribbonLash', 'needle', kind);
            expect(listUsed()).toEqual([name, name, `${name}Heavy`]);
            expect(counts).toEqual([1, 2, 4]);
        },
    );

    it.each(EVERY_KIND)('ties nothing if it hits nobody, with %s', async (kind) => {
        const { player, use, world } = setUp(inHands(kind), []);
        for (let attack = 0; attack < 3; attack++) await use(LASH);
        expect(world.ties ?? []).toEqual([]);
        expect(player.buffs['dressed']?.stacks).toBe(RIBBONS);
    });

    it('ties as many however many it hits, first to those without one', async () => {
        const { use, countTies } = setUp(
            ['sword'],
            [
                [2, -1],
                [2.4, 0],
                [2, 1],
            ],
        );
        await use(LASH);
        // The furthest.
        expect(countTies()).toEqual([0, 1, 0]);
        await use(LASH);
        expect(countTies().toSorted()).toEqual([0, 1, 1]);
        await use(LASH);
        expect(countTies().toSorted()).toEqual([1, 1, 2]);
    });

    it.each([
        ['two swords', ['sword', 'sword']],
        ['two pistols', ['handgun', 'handgun']],
        ['a sword and a pistol', ['sword', 'handgun']],
    ])('ties two with a heavy attack of %s, which hits twice', async (_, held) => {
        const { use, listUsed, hitsOn, posts, countTies } = setUp(held, [[2.2, 0]]);
        await use(LASH);
        await use(LASH);
        expect(countTies()).toEqual([2]);
        expect(hitsOn(posts[0], 'weapon').map(({ hand }) => hand)).toEqual([0, 1]);
        await use(LASH);
        expect(listUsed()).toHaveLength(4);
        expect(hitsOn(posts[0], 'weapon')).toHaveLength(4);
        expect(countTies()).toEqual([4]);
    });

    it('cuts those next to whoever a light shot hits, and not themselves again', async () => {
        const { posts, use, hitsOn } = setUp(
            ['handgun'],
            [
                [4, 0],
                [4, 1.3],
                [4, 3],
            ],
        );
        await use(LASH);
        const [hit, beside, far] = posts.map((one) => hitsOn(one, 'weapon'));
        expect(hit).toHaveLength(1);
        expect(beside?.[0]?.amount).toBeCloseTo((hit?.[0]?.amount ?? 0) / 2);
        expect(far).toEqual([]);
    });
});

describe('Heartstrings', () => {
    it.each(EVERY_KIND)('pulls one ribbon home with each light attack with %s', async (kind) => {
        const { player, posts, run, send, listUsed, hitsOn, countTies } = setUp(inHands(kind), [
            [1.8, 0],
        ]);
        await send(posts[0]!, posts[0]!, posts[0]!);
        await run(3, { skill: HEARTSTRINGS });
        const name = nameWith('heartstrings', 'needle', kind);
        // Held for longer than the ribbons last.
        expect(listUsed()).toEqual([name, name, name]);
        expect(hitsOn(posts[0], 'ribbon')).toHaveLength(3);
        expect(hitsOn(posts[0], 'weapon').length).toBeGreaterThanOrEqual(3);
        expect(countTies()).toEqual([0]);
        expect(player.buffs['dressed']?.stacks).toBe(RIBBONS);
    });

    it('pulls also if the weapon hits nobody', async () => {
        const { posts, use, send, hitsOn, countTies } = setUp(['sword'], [[-6, 0]]);
        await send(posts[0]!);
        await use(HEARTSTRINGS);
        expect(countTies()).toEqual([0]);
        expect(hitsOn(posts[0], 'ribbon')).toHaveLength(1);
        expect(hitsOn(posts[0], 'weapon')).toHaveLength(0);
    });

    it('takes turns with two weapons, one ribbon for each', async () => {
        const { posts, run, send, listUsed } = setUp(['sword', 'handgun'], [[1.8, 0]]);
        await send(posts[0]!, posts[0]!, posts[0]!, posts[0]!);
        await run(3, { skill: HEARTSTRINGS });
        const [sword, gun] = ['heartstringsSword 0', 'heartstringsHandgun 1'];
        expect(listUsed()).toEqual([sword, gun, sword, gun]);
    });
});

describe('Pirouette', () => {
    const AROUND = Array.from({ length: 7 }, (_, index): Spot => {
        const angle = 0.4 + (index / 7) * Math.PI * 2;
        return [Math.cos(angle) * 2.2, Math.sin(angle) * 2.2];
    });

    it.each(EVERY_KIND)('hits everyone around her with one attack with %s', async (kind) => {
        const { player, posts, use, listUsed, hitsOn } = setUp(inHands(kind), AROUND);
        await use(PIROUETTE);
        expect(listUsed()).toEqual([nameWith('pirouette', 'needle', kind)]);
        for (const one of posts) {
            const hits = hitsOn(one, 'weapon');
            expect(hits.length).toBeGreaterThan(0);
            // Only pellets count one by one, each with its share.
            if (kind !== 'shotgun') expect(hits).toHaveLength(1);
        }
        expect(Object.keys(player.cooldowns)).toEqual(['pirouette']);
        await use(PIROUETTE);
        expect(listUsed()).toHaveLength(1);
    });

    it('hits someone right in front of her once, though many shots meet them', async () => {
        for (const kind of ['needle', 'handgun', 'staff', 'tarotDeck']) {
            const { posts, use, hitsOn } = setUp([kind], [[0.9, 0]]);
            await use(PIROUETTE);
            expect(hitsOn(posts[0], 'weapon'), kind).toHaveLength(1);
        }
    });

    it('always sends one shot straight to where she aims', async () => {
        for (const kind of ['needle', 'handgun', 'staff', 'tarotDeck']) {
            const { posts, use, hitsOn } = setUp([kind], [[3.6, 4.8]]);
            await use(PIROUETTE, { x: 3, y: 4 });
            expect(hitsOn(posts[0], 'weapon'), kind).toHaveLength(1);
        }
    });

    it('uses one of two weapons, and winds in every ribbon once', async () => {
        const { player, posts, use, send, listUsed, hitsOn, countTies } = setUp(
            ['sword', 'sword'],
            [
                [2, 0],
                [-2, 0],
            ],
        );
        await send(posts[0]!, posts[1]!);
        await use(PIROUETTE);
        expect(listUsed()).toEqual(['pirouetteSword 0']);
        for (const one of posts) {
            expect(hitsOn(one, 'weapon')).toHaveLength(1);
            expect(hitsOn(one, 'ribbon')).toHaveLength(1);
        }
        expect(countTies()).toEqual([0, 0]);
        expect(player.buffs['dressed']?.stacks).toBe(RIBBONS);
    });
});

describe('Natural Nuisance', () => {
    const listRoots = (explosions: readonly EventOf<'explosion'>[]) =>
        explosions.filter(({ variant }) => variant === 'roots');

    it.each(EVERY_KIND)('sends its roots out from where %s lands', async (kind) => {
        // The other is far beside the way, and close enough only for the last wave.
        const { posts, use, of, listUsed, hitsOn } = setUp(
            inHands(kind),
            [
                [1.8, 0],
                [2.4, 4],
            ],
            'warden',
        );
        await use(NUISANCE);
        expect(listUsed()).toEqual([nameWith('naturalNuisance', 'spear', kind)]);
        const waves = listRoots(of('explosion'));
        expect(waves).toHaveLength(3);
        expect(new Set(waves.map(({ position }) => position.x)).size).toBe(1);
        const [at] = waves;
        expect(at?.position.y).toBeCloseTo(0);
        // Shots end at the first one in their way, and blows a little further on.
        const isShot = weaponAttacks[kind ?? 'sword'].style === 'shot';
        if (isShot) expect(at?.position.x).toBeLessThan(2);
        else expect(at?.position.x).toBeGreaterThan(1.5);
        for (const { buffs } of posts.slice(0, kind === 'rapier' ? 1 : 2)) {
            expect(buffs).toHaveProperty('immobilized');
            expect(buffs).toHaveProperty('wounded');
        }
        // By the weapon, once for each shot that meets them, and by the roots.
        expect(hitsOn(posts[0], 'weapon').length).toBeGreaterThanOrEqual(2);
        // A lunge ends further on, so they are out of its reach.
        if (kind !== 'rapier') expect(hitsOn(posts[1], 'weapon')).toHaveLength(1);
    });

    it.each(EVERY_KIND)('also bursts out where %s meets nobody', async (kind) => {
        const { use, of } = setUp(inHands(kind), [], 'warden');
        await use(NUISANCE);
        expect(listRoots(of('explosion'))).toHaveLength(3);
    });

    it('strikes with both of two weapons, and wakes the roots once', async () => {
        for (const held of [
            ['sword', 'sword'],
            ['handgun', 'sword'],
        ]) {
            const { posts, use, of, listUsed, hitsOn } = setUp(held, [[2.4, 0]], 'warden');
            await use(NUISANCE);
            expect(listUsed()).toHaveLength(2);
            expect(listRoots(of('explosion'))).toHaveLength(3);
            // One of each weapon, and one of the roots.
            expect(hitsOn(posts[0], 'weapon')).toHaveLength(3);
        }
    });
});
