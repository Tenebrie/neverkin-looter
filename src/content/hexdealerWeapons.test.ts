import { SKILLED_LEVEL } from '../../tests/support/skilledLevel.ts';
import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { NO_STEPS } from '../../tests/support/noSteps.ts';
import type { ActorDef, Content, ItemDef, SkillDef } from '../sim/api.ts';
import { giveBuff } from '../sim/buffs.ts';
import type { EventOf, SimEvent } from '../sim/events.ts';
import { getExperienceAt } from '../sim/levels.ts';
import { createSimulation } from '../sim/simulation.ts';
import type { ActorInput, Vec2 } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { weaponAttacks } from './attacks/weaponAttacks.ts';
import { content as game } from './gameContent.ts';
import { fiftyTwoPickup } from './skills/fiftyTwoPickup.ts';
import { judgement } from './skills/judgement.ts';
import type { Card } from './tarotCards.ts';
import { CARDS } from './tarotCards.ts';
import type { WeaponKind } from './weaponKinds.ts';

const KINDS = Object.keys(weaponAttacks) as WeaponKind[];
/** Stands still and takes everything. */
const post: ActorDef = {
    ...{ radius: 0.45, moveSpeed: 0, acceleration: 1, maxHealth: 1e9 },
    ...{ team: 'monsters', skills: [] },
};
const make = (kind: WeaponKind, damage: number): ItemDef => {
    const found = Object.values<ItemDef>(game.items).find(({ weapon }) => weapon?.kind === kind);
    if (!found?.weapon) throw new Error(`No weapon is a ${kind}`);
    const weapon = { ...found.weapon, damage: { min: damage, max: damage }, speed: 1 };
    // Only hits, without what their types leave behind.
    return { ...found, weapon, stats: {}, types: {}, weakType: 'physical' };
};
const withValues = (skills: Readonly<Record<string, SkillDef>>, values: Record<string, number>) =>
    Object.fromEntries(Object.entries(skills).map(([name, def]) => [name, { ...def, values }]));

// Numbers of its own, so that balance changes don't matter here.
const content: Content = {
    ...game,
    actors: { ...game.actors, post },
    items: {
        ...game.items,
        ...Object.fromEntries(KINDS.map((kind) => [kind, make(kind, 20)])),
        otherSword: make('sword', 50),
    },
    classes: {
        ...game.classes,
        hexdealer: {
            ...game.classes.hexdealer,
            stats: { attackDamage: 1, spellPower: 40 },
            skills: ['fiftyTwoPickup', 'judgement', 'theWorld', 'stackTheDeck', 'houseOfCards'],
        },
    },
    skills: {
        ...game.skills,
        ...withValues(fiftyTwoPickup, { damage: 1, tower: 0.25, radius: 0.6, reach: 1 }),
        ...withValues(judgement, { damage: 2, blast: 1 }),
    },
};
const [PICKUP, JUDGEMENT, WORLD, STACK, HOUSE] = [0, 1, 2, 3, 4];

type Spot = readonly [x: number, y: number, health?: number];

function setUp(
    held: readonly string[],
    hand: Partial<Record<Card, number>>,
    spots: readonly Spot[],
) {
    const world = createWorld(1);
    world.handling = NO_STEPS;
    const simulation = createSimulation(content, world, strictHost);
    const witch = spawnActor(world, content, 'hexdealer', { x: 0, y: 0 }, { body: 'human' });
    witch.experience = getExperienceAt(game.levels, SKILLED_LEVEL);
    const [mainHand, offHand] = held.map((kind, index) => ({ id: 900 + index, kind }));
    witch.inventory = {
        bag: [],
        worn: { ...(mainHand && { mainHand }), ...(offHand && { offHand }) },
    };
    for (const card of CARDS)
        if (hand[card]) giveBuff(content, witch, card, witch.id, { stacks: hand[card] });
    const posts = spots.map(([x, y, health = 1e9]) => {
        const one = spawnActor(world, content, 'post', { x, y });
        one.health = health;
        return one;
    });
    const events: SimEvent[] = [];
    const run = async (seconds: number, input: Partial<ActorInput> = {}) => {
        for (let tick = 0; tick < Math.round(seconds * 60); tick++) {
            // So that she never draws a card by herself.
            giveBuff(content, witch, 'fighting', witch.id);
            const all = { move: { x: 0, y: 0 }, aim: { x: 5, y: 0 }, ...input };
            events.push(...(await simulation.step(new Map([[witch.id, all]]))));
        }
    };
    /** Uses a skill once, and waits until everything has landed. */
    const use = async (skill: number, aim: Vec2 = { x: 5, y: 0 }) => {
        await run(1 / 60, { skill, aim });
        await run(1.3, { aim });
    };
    const of = <Type extends SimEvent['type']>(type: Type) =>
        events.filter((event): event is EventOf<Type> => event.type === type);
    const listUsed = () =>
        of('skill').flatMap(({ actor, skill, hand }) =>
            actor === witch.id ? [hand === undefined ? skill : `${skill} ${hand}`] : [],
        );
    const countCards = () => CARDS.reduce((sum, card) => sum + (witch.buffs[card]?.stacks ?? 0), 0);
    /** How often a card went off, or was seen to. */
    const countShown = (card: Card) => of('explosion').filter((one) => one.variant === card).length;
    return { world, witch, posts, run, use, of, listUsed, countCards, countShown };
}

const nameWith = (skill: string, kind: string | undefined) => {
    if (kind === 'tarotDeck') return skill;
    const suffix = kind ?? 'bareHands';
    return `${skill}${suffix.charAt(0).toUpperCase()}${suffix.slice(1)}`;
};
const EVERY_KIND = [...KINDS, undefined];
const inHands = (kind: string | undefined) => (kind === undefined ? [] : [kind]);

describe('52 Pickup', () => {
    it.each(EVERY_KIND)('spends one card for each light attack with %s', async (kind) => {
        const { posts, run, listUsed, countCards, countShown } = setUp(
            inHands(kind),
            { tower: 1, moon: 2 },
            [[1.8, 0]],
        );
        await run(3, { skill: PICKUP });
        // Held for longer than the cards last.
        const name = nameWith('fiftyTwoPickup', kind);
        expect(listUsed()).toEqual([name, name, name]);
        expect(countCards()).toBe(0);
        // Each goes off once, whatever number of shots hit.
        expect([countShown('tower'), countShown('moon')]).toEqual([1, 2]);
        expect(posts[0]?.buffs['slowed']?.stacks).toBeGreaterThan(0);
    });

    it.each(EVERY_KIND)('can’t be used without cards with %s', async (kind) => {
        const { run, listUsed } = setUp(inHands(kind), {}, [[1.8, 0]]);
        await run(1, { skill: PICKUP });
        expect(listUsed()).toEqual([]);
    });

    it('spends a card that hits nobody, without setting it off', async () => {
        const { use, countCards, countShown } = setUp(['sword'], { moon: 2 }, []);
        await use(PICKUP);
        expect([countCards(), countShown('moon')]).toEqual([1, 0]);
    });

    it('sticks one card for each attack in someone Judged, whatever hits them', async () => {
        for (const kind of ['shotgun', 'tarotDeck', 'sword']) {
            const { witch, posts, use } = setUp([kind], { tower: 2 }, [[1.8, 0]]);
            giveBuff(content, posts[0]!, 'judged', witch.id);
            await use(PICKUP);
            expect(posts[0]?.buffs['stuckTower']?.stacks, kind).toBe(1);
        }
    });

    it('does what is on the card to everyone whom the weapon hits', async () => {
        const { posts, use, countShown } = setUp(['sword'], { death: 1 }, [
            [2, -1],
            [2, 0],
            [2, 1],
        ]);
        await use(PICKUP);
        for (const { buffs } of posts) expect(buffs).toHaveProperty('withered');
        expect(countShown('death')).toBe(1);
    });

    it('takes turns with two weapons, one card for each', async () => {
        const { run, listUsed, countCards } = setUp(['sword', 'handgun'], { moon: 4 }, [[1.8, 0]]);
        await run(3, { skill: PICKUP });
        const [sword, gun] = ['fiftyTwoPickupSword', 'fiftyTwoPickupHandgun'];
        expect(listUsed()).toEqual([`${sword} 0`, `${gun} 1`, `${sword} 0`, `${gun} 1`]);
        expect(countCards()).toBe(0);
    });

    it.each([
        ['a sword that kills three', 'sword', [-1, 0, 1]],
        ['pellets that kill one', 'shotgun', [0]],
        ['a thrown card that kills one', 'tarotDeck', [0]],
        ['bare hands that kill one', undefined, [0]],
    ] as const)('leaves one card on the ground after %s', async (_, kind, rows) => {
        const spots = rows.map((y) => [1.8, y, 1] as const);
        const { world, witch, posts, use, run, countCards } = setUp(
            inHands(kind),
            { moon: 1 },
            spots,
        );
        await use(PICKUP);
        for (const { health } of posts) expect(health).toBeLessThanOrEqual(0);
        expect(world.ties).toHaveLength(1);
        expect(countCards()).toBe(0);
        witch.position = { x: 1.8, y: 0 };
        await run(0.3);
        expect(countCards()).toBe(1);
        expect(world.ties).toHaveLength(0);
    });

    it('leaves a card also if only the last pellets kill', async () => {
        const shootAt = async (health: number) => {
            // This far away they arrive one after another.
            const fight = setUp(['shotgun'], { moon: 1 }, [[5, 0, health]]);
            await fight.use(PICKUP);
            return { ...fight, dealt: fight.of('hit').map(({ amount }) => amount) };
        };
        const { dealt } = await shootAt(1e6);
        expect(dealt.length).toBeGreaterThan(1);
        const { world, posts } = await shootAt(dealt.reduce((sum, one) => sum + one, 0) - 1);
        expect(posts[0]?.health).toBeLessThanOrEqual(0);
        expect(world.ties).toHaveLength(1);
    });

    it('leaves The Tower if only its explosion killed', async () => {
        // The one behind is out of the way of the shot, but close to whoever it hits.
        const { world, posts, use } = setUp(['handgun'], { tower: 1 }, [
            [3, 0],
            [3.4, 0.9, 1],
        ]);
        await use(PICKUP);
        expect(posts[1]?.health).toBeLessThanOrEqual(0);
        expect(world.ties).toHaveLength(1);
    });

    it.each(EVERY_KIND)('keeps every card during The World with %s', async (kind) => {
        const { run, use, listUsed, countCards } = setUp(inHands(kind), { tower: 1, death: 1 }, [
            [1.8, 0],
        ]);
        await use(WORLD);
        await run(2, { skill: PICKUP });
        expect(listUsed().length).toBeGreaterThan(4);
        expect(countCards()).toBe(2);
    });

    it('throws what Stack the Deck made of her hand, and cards that circle her', async () => {
        const { witch, run, use, countShown } = setUp(['sword'], { tower: 1, moon: 3 }, [[1.8, 0]]);
        await use(STACK);
        await use(HOUSE);
        expect(witch.buffs['circling']?.stacks).toBe(4);
        await run(3, { skill: PICKUP });
        expect([countShown('tower'), countShown('moon')]).toEqual([0, 4]);
        expect(witch.buffs).not.toHaveProperty('circling');
    });
});

describe('Judgement', () => {
    const areJudged = (posts: readonly { buffs: object }[]) =>
        posts.map(({ buffs }) => 'judged' in buffs);

    it.each(EVERY_KIND)('is one heavy attack that judges one enemy with %s', async (kind) => {
        const { witch, posts, use, run, listUsed } = setUp(inHands(kind), {}, [
            [1.8, 0],
            [1.8, 1],
            [1.8, -1],
        ]);
        await use(JUDGEMENT);
        expect(listUsed()).toEqual([nameWith('judgement', kind)]);
        expect(areJudged(posts)).toEqual([true, false, false]);
        // The cooldown is that of all of them, whatever she holds next.
        expect(Object.keys(witch.cooldowns)).toEqual(['judgement']);
        witch.inventory = { bag: [], worn: { mainHand: { id: 950, kind: 'spear' } } };
        await run(0.5, { skill: JUDGEMENT });
        expect(listUsed()).toHaveLength(1);
    });

    it('judges the one closest to the cursor of those that it hits at once', async () => {
        for (const [y, expected] of [
            [1, [false, true]],
            [-1, [true, false]],
        ] as const) {
            const { posts, use } = setUp(['sword'], {}, [
                [2.5, -0.8],
                [2.5, 0.8],
            ]);
            await use(JUDGEMENT, { x: 2.5, y });
            expect(areJudged(posts)).toEqual(expected);
        }
    });

    it.each([
        ['swords', ['sword', 'otherSword'], ['judgementSword 0', 'judgementSword 1']],
        ['a pistol and a sword', ['handgun', 'sword'], ['judgementHandgun 0', 'judgementSword 1']],
    ])('strikes with both of two %s, but judges only one', async (_, held, names) => {
        for (const swings of [0, 1]) {
            const { witch, posts, use, of, listUsed } = setUp(held, {}, [
                [2.5, 0],
                [2.5, 1],
            ]);
            // Whoever's turn it would be.
            witch.swings = swings;
            await use(JUDGEMENT);
            expect(listUsed()).toEqual(names);
            const hands = of('hit').flatMap((hit) => (hit.target === posts[0]?.id ? hit.hand : []));
            expect(hands.toSorted()).toEqual([0, 1]);
            expect(areJudged(posts)).toEqual([true, false]);
        }
    });

    it('gives most of its cooldown back if it hits nobody, once', async () => {
        const measure = async (held: readonly string[], spots: readonly Spot[]) => {
            const { witch, use } = setUp(held, {}, spots);
            await use(JUDGEMENT);
            return (witch.cooldowns['judgement'] ?? 0) / 60;
        };
        for (const held of [['tarotDeck'], ['sword'], ['handgun', 'handgun']]) {
            const [hit, missed] = [await measure(held, [[2.5, 0]]), await measure(held, [])];
            expect(hit - missed).toBeCloseTo(6);
            expect(missed).toBeGreaterThan(0);
        }
        // Only one of the two gets to them, and that is enough.
        const beside = await measure(['maul', 'maul'], [[2.5, 3.6]]);
        expect(beside).toBeCloseTo(await measure(['maul', 'maul'], [[2.5, 0]]));
    });

    it.each(['staff', 'handgun', 'needle'])('forgives a near miss with a %s', async (kind) => {
        const { posts, use } = setUp([kind], {}, [[5, 1.8]]);
        await use(JUDGEMENT, { x: 8, y: 0 });
        expect(areJudged(posts)).toEqual([true]);
    });

    it('goes off later, with the cards that hit meanwhile', async () => {
        const { posts, use, run, of } = setUp(['handgun'], { moon: 1 }, [
            [2.5, 0],
            [2.5, 2],
        ]);
        await use(JUDGEMENT);
        const judged = areJudged(posts).indexOf(true);
        await use(PICKUP, { ...posts[judged]!.position });
        await run(6);
        expect(of('explosion').filter(({ skill }) => skill === 'verdict')).toHaveLength(2);
        expect(areJudged(posts)).toEqual([false, false]);
        expect(posts[1 - judged]?.buffs).toHaveProperty('slowed');
    });
});
