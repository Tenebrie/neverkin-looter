import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { giveBuff } from '../sim/buffs.ts';
import type { SimEvent } from '../sim/events.ts';
import { getActorDef } from '../sim/content.ts';
import { getExperienceAt } from '../sim/levels.ts';
import { getSkillChoice, placeSkill } from '../sim/skillChoice.ts';
import { createSimulation } from '../sim/simulation.ts';
import type { Actor, ActorInput, SkillSlot, Vec2 } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { content as game } from './gameContent.ts';
import type { Card } from './tarotCards.ts';
import { CARDS } from './tarotCards.ts';
import { SKILLED_LEVEL } from '../../tests/support/skilledLevel.ts';

const { hexdealer } = game.classes;
/** With what is hidden from players for now, which still has to work. */
const content = {
    ...game,
    classes: {
        ...game.classes,
        hexdealer: { ...hexdealer, skills: [...hexdealer.skills, 'youFool'] },
    },
};

function setUp(hand: Partial<Record<Card, number>> = {}) {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const hero = spawnActor(world, content, 'hexdealer', { x: 0, y: 0 });
    hero.experience = getExperienceAt(content.levels, SKILLED_LEVEL);
    hero.health = 1e6;
    hero.chosenSkills = placeSkill(getSkillChoice(content, hero), 'theFool', 'dodge');
    const give = (target: Actor, buff: string, stacks = 1) =>
        giveBuff(content, target, buff, hero.id, { stacks });
    for (const card of CARDS) if (hand[card]) give(hero, card, hand[card]);
    const events: SimEvent[] = [];
    const add = (kind: string, x: number, y = 0, health = 1e6) => {
        const actor = spawnActor(world, content, kind, { x, y });
        actor.health = health;
        return actor;
    };
    const run = async (seconds: number, input: Partial<ActorInput> = {}) => {
        const all = { move: { x: 0, y: 0 }, aim: { x: 6, y: 0 }, ...input };
        for (let i = 0; i < Math.round(seconds * 60); i++)
            events.push(...(await simulation.step(new Map([[hero.id, all]]))));
    };
    /** Uses a skill once and waits until it is over. */
    const use = async (skill: string, aim: Vec2 = { x: 6, y: 0 }, seconds = 0.9) => {
        const names: readonly string[] = content.classes.hexdealer.skills;
        const slot: SkillSlot = names.includes(skill)
            ? names.indexOf(skill)
            : skill === 'theFool'
              ? 'dodge'
              : 'secondary';
        await run(1 / 60, { skill: slot, aim });
        await run(seconds, { aim });
    };
    const getHeld = () =>
        Object.fromEntries(
            CARDS.flatMap((card) => {
                const { stacks = 0 } = hero.buffs[card] ?? {};
                return stacks > 0 ? [[card, stacks]] : [];
            }),
        );
    return { world, hero, events, add, give, run, use, getHeld };
}

describe('Pick a Card', () => {
    /** Eleven degrees to either side, as far away as this. */
    const aside = 6 * Math.tan((11 * Math.PI) / 180);

    it.each([
        ['tower', -aside],
        ['death', 0],
        ['moon', aside],
    ] as const)('draws %s if that is the one that hits', async (card, y) => {
        const { add, use, getHeld } = setUp();
        add('targetDummy', 6, y);
        await use('pickACard');
        expect(getHeld()).toEqual({ [card]: 1 });
    });

    it('draws only the first, though all three do what is on them', async () => {
        const { add, use, getHeld } = setUp();
        add('targetDummy', 6, -aside);
        const [near, moon] = [add('targetDummy', 4), add('targetDummy', 6, aside)];
        await use('pickACard');
        expect(getHeld()).toEqual({ death: 1 });
        expect(near.buffs).toHaveProperty('withered');
        expect(moon.buffs).toHaveProperty('slowed');
    });

    it('hits someone right in front of her with the middle one alone', async () => {
        const { add, events, use, getHeld } = setUp();
        const dummy = add('targetDummy', 1.2);
        await use('pickACard');
        const hits = events.filter((event) => event.type === 'hit' && event.target === dummy.id);
        expect(getHeld()).toEqual({ death: 1 });
        expect(hits).toHaveLength(1);
    });

    it('leaves a full hand as it is', async () => {
        const { add, use, getHeld } = setUp({ tower: 5 });
        add('targetDummy', 5);
        await use('pickACard');
        expect(getHeld()).toEqual({ tower: 5 });
    });
});

describe('52 Pickup', () => {
    it('throws one card after another while held', async () => {
        const { add, run, getHeld, hero } = setUp({ tower: 1, death: 1, moon: 2 });
        const dummy = add('targetDummy', 5);
        const slot = content.classes.hexdealer.skills.indexOf('fiftyTwoPickup');
        await run(3, { skill: slot });
        expect(getHeld()).toEqual({});
        expect(dummy.buffs).toHaveProperty('withered');
        expect(dummy.buffs).toHaveProperty('slowed');
        expect(hero.action).toBeNull();
    });

    it('lets her pick up a card that killed, once', async () => {
        const { world, hero, add, use, run, getHeld } = setUp({ moon: 1 });
        add('grunt', 5, 0, 1);
        await use('fiftyTwoPickup');
        expect(getHeld()).toEqual({});
        expect(world.ties).toHaveLength(1);
        hero.position = { x: 5, y: 0 };
        await run(0.3);
        expect(getHeld()).toEqual({ moon: 1 });
        expect(world.ties).toHaveLength(0);
    });

    it('leaves a card on the ground while her hand is full, and for good after a while', async () => {
        const { world, hero, add, give, use, run, getHeld } = setUp({ moon: 1 });
        add('grunt', 5, 0, 1);
        await use('fiftyTwoPickup');
        give(hero, 'tower', 5);
        hero.position = { x: 5, y: 0 };
        await run(1);
        expect(world.ties).toHaveLength(1);
        await run(6);
        expect(world.ties).toHaveLength(0);
        expect(getHeld()).toEqual({ tower: 5 });
    });

    it('leaves nothing if nobody died', async () => {
        const { world, add, use } = setUp({ moon: 1 });
        add('targetDummy', 5);
        await use('fiftyTwoPickup');
        expect(world.ties ?? []).toHaveLength(0);
    });
});

describe('Judgement', () => {
    /** What everyone beside the one judged loses once it goes off. */
    const judge = async (cards: Partial<Record<Card, number>>) => {
        const { add, events, give, run } = setUp(cards);
        const [judged, beside] = [add('targetDummy', 6), add('targetDummy', 6, 1.4)];
        give(judged, 'judged');
        await run(0.1);
        if (Object.keys(cards).length > 0) {
            const slot = content.classes.hexdealer.skills.indexOf('fiftyTwoPickup');
            await run(2.5, { skill: slot });
        }
        const from = events.length;
        await run(6);
        // The dummy heals, so its health doesn't tell.
        const lost = events
            .slice(from)
            .reduce(
                (sum, e) =>
                    e.type === 'hit' && e.target === beside.id && e.cause !== 'strike'
                        ? sum + e.amount
                        : sum,
                0,
            );
        return { lost, judged, beside };
    };

    it('sets off every card that hit it once more', async () => {
        const none = (await judge({})).lost;
        const one = (await judge({ tower: 1 })).lost;
        const three = (await judge({ tower: 3 })).lost;
        expect(none).toBeGreaterThan(0);
        expect(one).toBeGreaterThan(none);
        expect(three - none).toBeCloseTo(3 * (one - none), -1);
    });

    it('spreads what was on the cards, and nothing stays stuck', async () => {
        const { judged, beside } = await judge({ moon: 1 });
        expect(beside.buffs).not.toHaveProperty('stuckMoon');
        expect(judged.buffs).not.toHaveProperty('judged');
    });
});

describe('House of Cards', () => {
    /** What a pack does to her in a while, and what is left of her hand. */
    const beHit = async (isHoused: boolean, hand: Partial<Record<Card, number>>) => {
        const { hero, add, run, use, getHeld } = setUp(hand);
        const grunt = add('grunt', 1.3);
        if (isHoused) await use('houseOfCards', { x: 6, y: 0 }, 0.4);
        const [before, theirs] = [hero.health, grunt.health];
        await run(5);
        return { hero, lost: before - hero.health, dealt: theirs - grunt.health, held: getHeld() };
    };

    it('softens hits, and sends a card back for each', async () => {
        const [with5, without] = [
            await beHit(true, { tower: 5 }),
            await beHit(false, { tower: 5 }),
        ];
        expect(with5.lost).toBeGreaterThan(0);
        expect(with5.lost).toBeLessThan(without.lost);
        expect(with5.dealt).toBeGreaterThan(0);
        expect(without.dealt).toBe(0);
        expect(with5.held['tower'] ?? 0).toBeLessThan(5);
    });

    it('has as many cards around her as she holds', async () => {
        const { hero, use, run } = setUp({ tower: 2, moon: 1 });
        await use('houseOfCards', { x: 6, y: 0 }, 0.4);
        expect(hero.buffs['circling']?.stacks).toBe(3);
        await use('theSpread', { x: 6, y: 0 }, 0.5);
        expect(hero.buffs).not.toHaveProperty('circling');
        await run(8);
        expect(hero.buffs).not.toHaveProperty('houseOfCards');
    });
});

describe('Stack the Deck', () => {
    it('turns everything into what she holds most of', async () => {
        const { use, getHeld } = setUp({ tower: 1, death: 1, moon: 3 });
        await use('stackTheDeck');
        expect(getHeld()).toEqual({ moon: 5 });
    });

    it('leaves a tie to fate, without losing a card', async () => {
        const { use, getHeld } = setUp({ tower: 2, moon: 2 });
        await use('stackTheDeck');
        expect([{ tower: 4 }, { moon: 4 }]).toContainEqual(getHeld());
    });
});

it('The World lets her keep the cards that she plays, for a while', async () => {
    const { add, use, run, getHeld } = setUp({ tower: 2, death: 1 });
    add('targetDummy', 6);
    await use('theWorld');
    await use('theSpread');
    await use('fiftyTwoPickup');
    // She draws more while she rests.
    expect(getHeld()['tower']).toBeGreaterThanOrEqual(2);
    expect(getHeld()['death']).toBeGreaterThanOrEqual(1);
    await run(6);
    await use('theSpread');
    expect(getHeld()).not.toHaveProperty('tower');
});

describe('You Fool!', () => {
    const isAt = (actor: Actor) => (event: SimEvent) =>
        event.type === 'hit' && event.target === actor.id;

    it('does nothing until someone hurts her', async () => {
        const { hero, add, use, events } = setUp();
        const dummy = add('targetDummy', 3);
        await use('youFool');
        expect(events.some(isAt(dummy))).toBe(false);
        expect(hero.cooldowns).not.toHaveProperty('youFool');
    });

    it('goes to whoever hurt her, three times, though others are closer', async () => {
        const { add, use, run, hero, events } = setUp();
        const [dummy, spitter] = [add('targetDummy', -1.5), add('spitter', 5)];
        for (let i = 0; i < 40 && !('provoked' in hero.buffs); i++) await run(0.1);
        expect(hero.buffs['provoked']?.source).toBe(spitter.id);
        for (let i = 0; i < 4; i++) await use('youFool', { x: -6, y: 0 }, 0.3);
        const hits = events.filter((event) => event.type === 'hit' && event.source === hero.id);
        expect(hits.filter(isAt(spitter))).toHaveLength(3);
        expect(hits.filter(isAt(dummy))).toHaveLength(0);
    });

    it('goes to the closest one if whoever hurt her is gone', async () => {
        const { hero, add, use, events } = setUp();
        const dummy = add('targetDummy', 3);
        giveBuff(content, hero, 'provoked', 9999);
        await use('youFool');
        expect(events.some(isAt(dummy))).toBe(true);
    });
});

it('says in which order 52 Pickup plays cards, as it does', async () => {
    const { use, getHeld } = setUp({ moon: 1, death: 1, tower: 1 });
    const text = content.skills.fiftyTwoPickup.description?.({ tower: 1 }) ?? '';
    const places = ['Tower', 'Death', 'Moon'].map((name) => text.indexOf(name));
    expect(places).toEqual(places.toSorted((a, b) => a - b));
    for (const left of [{ death: 1, moon: 1 }, { moon: 1 }, {}]) {
        await use('fiftyTwoPickup');
        expect(getHeld()).toMatchObject(left);
        expect(getHeld()).not.toHaveProperty('tower');
    }
});

describe('The Fool', () => {
    it.each([
        ['on the move', { x: -1, y: 0 }],
        ['standing still', { x: 0, y: 0 }],
    ])('takes her as far as it says and no further, %s', async (_, move) => {
        const { hero, run } = setUp();
        const aim = { x: -30, y: 0 };
        await run(1 / 60, { skill: 'dodge', move, aim });
        await run(0.6, { aim });
        const { distance = 0 } = content.skills.theFool.values ?? {};
        expect(-hero.position.x).toBeGreaterThan(distance - 0.6);
        expect(-hero.position.x).toBeLessThan(distance + 0.6);
    });

    it('leaves someone behind for enemies to attack, who soon is gone', async () => {
        const { world, hero, add, run } = setUp();
        const grunt = add('grunt', 1.4);
        const { health } = hero;
        await run(1 / 60, { skill: 'dodge', move: { x: -1, y: 0 } });
        await run(0.3);
        expect(hero.position.x).toBeLessThan(-4);
        const fool = world.actors.find(({ kind }) => kind === 'foolWoman');
        expect(fool?.position.x).toBeCloseTo(0, 0);
        const getKinds = ({ inventory }: Actor) =>
            Object.values(inventory?.worn ?? {}).map(({ kind }) => kind);
        expect(getKinds(hero)).not.toHaveLength(0);
        expect(fool && getKinds(fool)).toEqual(getKinds(hero));
        await run(1.2);
        expect(grunt.position.x).toBeGreaterThan(0.5);
        expect(hero.health).toBe(health);
        await run(1);
        expect(world.actors.some(({ kind }) => kind === 'foolWoman')).toBe(false);
    });

    it.each([
        ['male', 'foolMan'],
        ['nonbinary', 'foolEnby'],
    ] as const)('looks like a %s Hexdealer', async (gender, kind) => {
        const { world, hero, run } = setUp();
        hero.gender = gender;
        await run(1 / 60, { skill: 'dodge' });
        await run(0.1);
        expect(world.actors.some((actor) => actor.kind === kind)).toBe(true);
    });

    it.each(
        hexdealer.bodies.flatMap((body) =>
            (['female', 'male', 'nonbinary'] as const).map((gender) => [body, gender] as const),
        ),
    )('has the body of whoever leaves it: %s, %s', async (body, gender) => {
        const { world, hero, run } = setUp();
        Object.assign(hero, { body, gender });
        hero.chosenSkills = placeSkill(getSkillChoice(content, hero), 'theFool', 'dodge');
        await run(1 / 60, { skill: 'dodge' });
        await run(0.1);
        const fool = world.actors.find(({ id }) => id !== hero.id);
        const looks = (actor: Actor) => {
            const { name, height } = getActorDef(content, actor).model ?? {};
            return { name, height };
        };
        expect(fool && looks(fool)).toEqual(looks(hero));
    });
});
