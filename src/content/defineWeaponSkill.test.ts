import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { NO_STEPS } from '../../tests/support/noSteps.ts';
import type { ItemDef, SkillDef } from '../sim/api.ts';
import type { SimEvent } from '../sim/events.ts';
import { createSimulation } from '../sim/simulation.ts';
import { getSkillIn } from '../sim/skills.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { HEAVY, weaponAttacks } from './attacks/weaponAttacks.ts';
import { defineWeaponSkill } from './defineWeaponSkill.ts';
import type { AttackHit, WeaponSkillDef } from './defineWeaponSkill.ts';
import { content } from './gameContent.ts';

const heard: Omit<AttackHit, 'reach' | 'at'>[] = [];
/** With numbers of its own, so that balance changes don't matter here. */
const trial = defineWeaponSkill('trial', 'sword', {
    name: 'Trial',
    description: () => '',
    icon: 'M0 0 Z',
    theme: { hot: 0, main: 0, deep: 0 },
    category: 'basic',
    scales: { damage: 'attack' },
    pace: { windup: 0.2, recovery: 0.2 },
    combo: { lights: 2, buff: 'drawing' },
    values: { damage: 1 },
    styles: { shot: { name: 'Shot Trial' } },
    onHit: (_, { targets, isFirst, isHeavy, isShot, facing }) =>
        heard.push({ targets, isFirst, isHeavy, isShot, facing }),
});
/** One item for each kind of weapon, all of them as strong and as fast. */
const items = Object.fromEntries(
    Object.keys(weaponAttacks).map((kind) => {
        const found = Object.entries<ItemDef>(content.items).find(
            ([, { weapon }]) => weapon?.kind === kind,
        );
        if (!found?.[1].weapon) throw new Error(`No weapon is a ${kind}`);
        const weapon = { ...found[1].weapon, damage: { min: 10, max: 10 }, speed: 1 };
        return [kind, { ...found[1], weapon, stats: {} }];
    }),
);
const fixed = {
    ...content,
    items: { ...content.items, ...items },
    skills: { ...content.skills, ...trial },
    classes: { ...content.classes, warden: { ...content.classes.warden, skills: ['trial'] } },
};

function setup(kind: string | undefined) {
    heard.length = 0;
    const world = createWorld(1);
    world.handling = NO_STEPS;
    const simulation = createSimulation(fixed, world, strictHost);
    const player = spawnActor(world, fixed, 'warden', { x: 0, y: 0 }, { body: 'human' });
    player.inventory = { bag: [], worn: kind ? { mainHand: { id: 900, kind } } : {} };
    /** Attacks once, and returns how often anyone was hit and by which skill. */
    const attack = async (ticks = 60) => {
        const events: SimEvent[] = [];
        for (let tick = 0; tick < ticks; tick++) {
            // So close that nobody dashes.
            const input = { move: { x: 0, y: 0 }, aim: { x: 2, y: 0 } };
            const asked = tick === 0 ? { ...input, skill: 0 } : input;
            events.push(...(await simulation.step(new Map([[player.id, asked]]))));
        }
        const skills = events.flatMap((event) =>
            event.type === 'skill' && event.actor === player.id ? [event.skill] : [],
        );
        return { skills, hits: events.filter(({ type }) => type === 'hit').length };
    };
    const addDummy = (x: number, y = 0) => spawnActor(world, fixed, 'targetDummy', { x, y });
    return { player, attack, addDummy };
}

describe.each([...Object.keys(weaponAttacks), undefined])('a weapon skill with %s', (kind) => {
    it('is a combo of two light attacks and a heavy one, which all hit', async () => {
        const { player, attack, addDummy } = setup(kind);
        addDummy(1.8);
        const listed = getSkillIn(fixed, player, 0) ?? '';
        for (const expected of [listed, listed, `${listed}Heavy`, listed]) {
            heard.length = 0;
            const { skills } = await attack();
            expect(skills).toEqual([expected]);
            // Once, however many shots hit.
            expect(heard).toHaveLength(1);
            expect(heard[0]).toMatchObject({ isFirst: true, isHeavy: expected.endsWith('Heavy') });
        }
    });
});

it('starts its combo over after a while without an attack', async () => {
    const { attack } = setup('sword');
    const used: string[] = [];
    // The second one is followed by more than the combo waits for.
    for (const ticks of [60, 200, 60]) used.push(...(await attack(ticks)).skills);
    expect(used).toEqual(['trial', 'trial', 'trial']);
});

it('tells of each enemy once, and only of the first ones as the first', async () => {
    const { attack, addDummy } = setup('tarotDeck');
    addDummy(4);
    addDummy(4, 1);
    addDummy(4, -1);
    await attack();
    await attack();
    heard.length = 0;
    await attack();
    const met = heard.flatMap(({ targets }) => targets.map(({ id }) => id));
    expect(new Set(met).size).toBe(met.length);
    expect(met.length).toBeGreaterThan(1);
    expect(heard.filter(({ isFirst }) => isFirst)).toHaveLength(1);
});

it.each(Object.keys(weaponAttacks))(
    'never moves whoever attacks someone close by with a %s',
    async (kind) => {
        const { player, attack, addDummy } = setup(kind);
        addDummy(1.8);
        for (let press = 0; press < 3; press++) await attack();
        expect(player.position).toEqual({ x: 0, y: 0 });
    },
);

it('takes longer for a heavy attack, by the same for every weapon', () => {
    const skills: Readonly<Record<string, SkillDef>> = trial;
    for (const [name, { windup, recovery }] of Object.entries(skills)) {
        const isHeavy = name.endsWith('Heavy');
        expect(windup, name).toBeCloseTo(0.2 * (isHeavy ? HEAVY.windup : 1));
        expect(recovery, name).toBeCloseTo(0.2 * (isHeavy ? HEAVY.recovery : 1));
    }
});

it.each([
    ['sword', false, 'Trial'],
    ['spear', false, 'Trial'],
    ['handgun', true, 'Shot Trial'],
    ['tarotDeck', true, 'Shot Trial'],
])(
    'says of a %s whether it shoots, and is called what it says for that',
    async (kind, isShot, name) => {
        const { player, attack, addDummy } = setup(kind);
        addDummy(1.8);
        const skills: Readonly<Record<string, SkillDef>> = fixed.skills;
        for (let press = 0; press < 3; press++) {
            const [used = ''] = (await attack()).skills;
            expect(skills[used]?.name).toBe(name);
            // What was shot flies on without her.
            expect(skills[used]?.outlivesUser ?? false).toBe(isShot);
        }
        expect(heard).toHaveLength(3);
        for (const hit of heard) expect(hit).toMatchObject({ isShot, facing: player.facing });
    },
);

type Single = WeaponSkillDef<{ damage: number }>;
const basics: Omit<Single, 'combo' | 'cooldown' | 'twoWeapons' | 'heavyVfx'> = {
    ...{ name: 'Single', description: () => '', icon: 'M0 0 Z', category: 'basic' },
    ...{ theme: { hot: 0, main: 0, deep: 0 }, values: { damage: 1 } },
    ...{ scales: { damage: 'attack' }, pace: { windup: 0.2, recovery: 0.2 } },
    onHit: () => {},
};

describe('a skill of only one kind of attack', () => {
    const light = defineWeaponSkill('single', 'sword', { ...basics, combo: 'light' });
    const heavy = defineWeaponSkill('single', 'sword', {
        ...{ ...basics, combo: 'heavy', cooldown: 3 },
    });
    const allAround = defineWeaponSkill('single', 'sword', {
        ...{ ...basics, combo: 'allAround', cooldown: 3 },
    });

    it.each([
        ['light', light, 'inTurn'],
        ['heavy', heavy, 'double'],
    ] as const)('is that of the weapon every time (%s)', (attack, skills, twoWeapons) => {
        const all: Readonly<Record<string, SkillDef>> = skills;
        // One for each kind of weapon, and one for bare hands.
        expect(Object.keys(all)).toHaveLength(Object.keys(weaponAttacks).length + 1);
        expect(all['single']?.variations).toHaveLength(Object.keys(weaponAttacks).length);
        for (const def of Object.values(all)) {
            expect(def.followUp).toBeUndefined();
            // It takes as long as the skill says, as there is nothing that it would be heavier than.
            expect([def.windup, def.recovery]).toEqual([0.2, 0.2]);
            expect(def.twoWeapons).toBe(twoWeapons);
            expect(def.cooldown).toBe(attack === 'heavy' ? 3 : undefined);
        }
        expect(all['single']?.area).toEqual(weaponAttacks.sword[attack].area);
        expect(all['singleStaff']?.area).toEqual(weaponAttacks.staff[attack].area);
    });

    it('goes all around as far as the light attack, whatever that is', () => {
        const all: Readonly<Record<string, SkillDef>> = allAround;
        expect(Object.keys(all)).toHaveLength(Object.keys(weaponAttacks).length + 1);
        for (const def of Object.values(all)) {
            expect(def.area.arc).toBeCloseTo(Math.PI * 2);
            expect(def.hitsAllAround).toBe(true);
            // It is still a light one, so two weapons take turns.
            expect(def.twoWeapons).toBe('inTurn');
            expect(def.cooldown).toBe(3);
            expect(def.vfx?.pose).toBe('pirouette');
        }
        expect(all['single']?.area.range).toBe(weaponAttacks.sword.light.area.range);
        expect(all['singleStaff']?.area.range).toBe(weaponAttacks.staff.light.area.range);
    });

    it('can’t be written with what only another combo has', () => {
        const wrong = () => [
            // @ts-expect-error Light attacks take turns, whatever a skill says.
            defineWeaponSkill('w', 'sword', { ...basics, combo: 'light', twoWeapons: 'double' }),
            // @ts-expect-error Those that go on and on have no cooldown.
            defineWeaponSkill('w', 'sword', { ...basics, combo: 'light', cooldown: 3 }),
            defineWeaponSkill('w', 'sword', {
                ...basics,
                combo: 'allAround',
                // @ts-expect-error What goes all around is a light attack too.
                twoWeapons: 'double',
            }),
            // @ts-expect-error Only a combo of both shows something else for the heavy one.
            defineWeaponSkill('w', 'sword', { ...basics, combo: 'heavy', heavyVfx: {} }),
            // @ts-expect-error There is no heavy attack beside the light one.
            'singleHeavy' satisfies keyof typeof light,
        ];
        expect(wrong).toBeTypeOf('function');
    });
});

it('tells of everyone whom an attack has hit once all of it has landed', async () => {
    const ended: (readonly number[])[] = [];
    let told = 0;
    const skills = defineWeaponSkill('trial', 'sword', {
        ...basics,
        combo: 'light',
        async onHit(ctx) {
            await ctx.wait(0.1);
            told++;
        },
        onEnd(_, hit) {
            // `onHit` is done with all of them.
            expect(told).toBe(ended.length + (hit.length > 0 ? 1 : 0));
            ended.push(hit.map(({ id }) => id));
        },
    });
    const known = { ...fixed, skills: { ...content.skills, ...skills } };
    const world = createWorld(1);
    world.handling = NO_STEPS;
    const simulation = createSimulation(known, world, strictHost);
    const player = spawnActor(world, known, 'warden', { x: 0, y: 0 }, { body: 'human' });
    player.inventory = { bag: [], worn: { mainHand: { id: 900, kind: 'sword' } } };
    const dummies = [-1, 1].map((y) => spawnActor(world, known, 'targetDummy', { x: 2, y }));
    for (let tick = 0; tick < 60; tick++) {
        const input = { move: { x: 0, y: 0 }, aim: { x: 5, y: 0 } };
        const asked = tick === 0 ? { ...input, skill: 0 } : input;
        await simulation.step(new Map([[player.id, asked]]));
    }
    expect(ended).toEqual([dummies.map(({ id }) => id)]);
});
