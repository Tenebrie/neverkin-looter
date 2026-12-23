import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { getSkillSpeed } from './actorStats.ts';
import type { ActorDef, Content, SkillDef } from './content.ts';
import type { SimEvent } from './events.ts';
import type { ItemDef, SlotDef } from './items.ts';
import { createSimulation } from './simulation.ts';
import {
    getArea,
    getCharges,
    getNextSkill,
    getSkillIn,
    hasNeeds,
    isInUse,
    isUnlocked,
} from './skills.ts';
import { getLane, getScales, getSkillValues, TWO_WEAPONS_SPEED } from './stats.ts';
import type { WeaponDef } from './weapons.ts';
import type { Actor, SkillSlot } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const slot = (name: string, takes: string): SlotDef => ({
    ...{ name, label: name, takes },
    at: { x: 0, y: 0 },
    size: { width: 1, height: 1 },
});

const hero: ActorDef = {
    team: 'players',
    body: {
        size: { width: 4, height: 4 },
        slots: [slot('head', 'head'), slot('main', 'weapon'), slot('off', 'weapon')],
    },
    radius: 0.5,
    moveSpeed: 6,
    acceleration: 1000,
    maxHealth: 100,
    stats: { attackDamage: 2, spellPower: 10 },
    skills: ['strike', 'heal', 'swordDance', 'brew', 'cleave'],
    opensAt: { cleave: 2 },
    dodge: 'roll',
};

const skill: Omit<SkillDef, 'execute'> = {
    windup: 1 / 60,
    recovery: 1 / 60,
    moveFactor: 1,
    area: { range: 4, arc: Math.PI },
};
const hit: Pick<SkillDef, 'execute' | 'lane' | 'scales' | 'values'> = {
    lane: 'weapon',
    scales: { damage: 'weapon' },
    values: { damage: 1 },
    execute(ctx) {
        for (const target of ctx.targets()) ctx.damage(target, ctx.values.damage!);
    },
};

const weapon = (def: Omit<WeaponDef, 'damage'>, damage: number, more?: Partial<ItemDef>) => ({
    ...{ name: def.kind, icon: '', wornOn: 'weapon', shape: ['#'] },
    weapon: { ...def, damage: { min: damage, max: damage } },
    ...more,
});

const content: Content = {
    room: { width: 60, height: 60 },
    actors: {
        hero,
        dummy: { ...hero, team: 'monsters', maxHealth: 1e6, stats: {}, skills: [] },
    },
    skills: {
        strike: {
            ...{ ...skill, ...hit, needs: 'melee', variations: ['shot'], cooldown: 5 },
            followUp: { skill: 'finisher', buff: 'rhythm', stacks: 1 },
        },
        finisher: { ...skill, ...hit, needs: 'melee' },
        shot: { ...skill, ...hit, needs: 'ranged', cooldown: 5, area: { range: 9, arc: 0.2 } },
        heal: { ...skill, execute() {} },
        swordDance: { ...skill, ...hit, needs: 'sword' },
        brew: { ...skill, ...hit, lane: 'attack', scales: { damage: 'attack' } },
        cleave: { ...skill, ...hit, needs: 'melee', variations: ['volley'] },
        volley: { ...skill, ...hit, needs: 'ranged' },
        roll: { ...skill, execute() {} },
    },
    buffs: { rhythm: {} },
    items: {
        sword: weapon({ kind: 'sword', fights: 'melee', power: 'attack', speed: 1.5 }, 5),
        otherSword: weapon({ kind: 'sword', fights: 'melee', power: 'attack' }, 20),
        whip: weapon({ kind: 'whip', fights: 'melee', power: 'attack', reach: 1.5 }, 5),
        pistol: weapon({ kind: 'pistol', fights: 'ranged', power: 'attack', speed: 0.5 }, 50),
        cards: weapon({ kind: 'cards', fights: 'mixed', power: 'spell', speed: 1.2 }, 1),
        staff: weapon({ kind: 'staff', fights: 'ranged', power: 'spell', speed: 0.8 }, 1, {
            fills: 2,
            stats: { spellPower: 5 },
        }),
    },
};

/** Someone with these in their hands, and somebody to hit. */
function setup(main?: string, off?: string) {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const player = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    spawnActor(world, content, 'dummy', { x: 2, y: 0 });
    // The off hand first, as the order in which they were put on means nothing.
    player.inventory = {
        bag: [],
        worn: {
            ...(off !== undefined && { off: { id: off === main ? 901 : 902, kind: off } }),
            ...(main !== undefined && { main: { id: 901, kind: main } }),
        },
    };
    /** Uses a slot once, waits until it is over, and says what its hits dealt. */
    const use = async (slot: SkillSlot) => {
        const events: SimEvent[] = [];
        for (let tick = 0; tick < 12; tick++) {
            const input = { move: { x: 0, y: 0 }, aim: { x: 2, y: 0 } };
            const asked = tick === 0 ? { ...input, skill: slot } : input;
            events.push(...(await simulation.step(new Map([[player.id, asked]]))));
        }
        return events.flatMap((event) => (event.type === 'hit' ? [event.amount] : []));
    };
    return { player, use };
}
const STRIKE = 0;
const HEAL = 1;
const SWORD_DANCE = 2;
const ATTACK = 3;
const CLEAVE = 4;
const inFirst = (player: Actor) => getSkillIn(content, player, STRIKE);

describe('the variation in a slot', () => {
    it.each([
        ['sword', undefined, 'strike'],
        ['pistol', undefined, 'shot'],
        [undefined, 'pistol', 'shot'],
        ['staff', 'staff', 'shot'],
        // Both hands fit one, and the main hand decides.
        ['sword', 'pistol', 'strike'],
        ['pistol', 'sword', 'shot'],
        // Mixed weapons fit both, so the listed one stays.
        ['cards', undefined, 'strike'],
        // Bare hands are melee.
        [undefined, undefined, 'strike'],
    ])('with %s and %s is %s', (main, off, expected) => {
        expect(inFirst(setup(main, off).player)).toBe(expected);
    });

    it('opens at the level of the listed one', () => {
        const { player } = setup('pistol');
        const levels = { thresholds: [10], worth: { ordinary: 0, ranks: {} } };
        const growing: Content = { ...content, levels };
        expect(getSkillIn(growing, { ...player }, CLEAVE)).toBe('volley');
        expect(isUnlocked(growing, { ...player, experience: 0 }, CLEAVE)).toBe(false);
        expect(isUnlocked(growing, { ...player, experience: 10 }, CLEAVE)).toBe(true);
    });

    it('shares its cooldown, so that changing weapons is no way around it', async () => {
        const { player, use } = setup('sword');
        await use(STRIKE);
        expect(getCharges(content, player, 'strike')).toBe(0);
        player.inventory = { bag: [], worn: { main: { id: 903, kind: 'pistol' } } };
        expect(inFirst(player)).toBe('shot');
        expect(getCharges(content, player, 'shot')).toBe(0);
        expect(await use(STRIKE)).toEqual([]);
    });

    it('is still in use after its user changed weapons', () => {
        const { player } = setup('pistol');
        player.action = { skill: 'strike', elapsed: 0, executed: true, aim: { x: 1, y: 0 } };
        expect(isInUse(content, player, STRIKE)).toBe(true);
        expect(isInUse(content, player, HEAL)).toBe(false);
    });

    it('has a follow-up only with a weapon for it', () => {
        const buffs = { rhythm: { stacks: 1, ticksLeft: Infinity, source: 0 } };
        const nextWith = (main: string) =>
            getNextSkill(content, { ...setup(main).player, buffs }, STRIKE);
        expect(nextWith('sword')).toBe('finisher');
        expect(nextWith('pistol')).toBe('shot');
    });
});

describe('a skill that leaves its lane to the weapon', () => {
    it('grows with attack damage or spell power, and goes by weapon speed either way', () => {
        const { player: gunner } = setup('pistol');
        expect(getLane(content, gunner, 'shot')).toBe('attack');
        expect(getSkillValues(content, gunner, 'shot')).toEqual({ damage: 50 + 2 });
        expect(getSkillSpeed(content, gunner, 'shot')).toBeCloseTo(0.5);

        const { player: caster } = setup('staff', 'staff');
        expect(getLane(content, caster, 'shot')).toBe('spell');
        expect(getScales(content, caster, 'shot')).toEqual({ damage: 'spell' });
        expect(getSkillValues(content, caster, 'shot')).toEqual({ damage: 10 + 5 });
        expect(getSkillSpeed(content, caster, 'shot')).toBeCloseTo(0.8);
        // One that is always an attack stays one.
        expect(getLane(content, caster, 'brew')).toBe('attack');
        expect(getSkillValues(content, caster, 'brew')).toEqual({ damage: 1 + 2 });
    });

    it('is increased by what increases its lane', async () => {
        const dealt = async (main: string, stat: 'attackIncreased' | 'spellIncreased') => {
            const strong = { ...hero, stats: { ...hero.stats, [stat]: 1 } };
            const changed = { ...content, actors: { ...content.actors, hero: strong } };
            const world = createWorld(1);
            const simulation = createSimulation(changed, world, strictHost);
            const player = spawnActor(world, changed, 'hero', { x: 0, y: 0 });
            spawnActor(world, changed, 'dummy', { x: 2, y: 0 });
            player.inventory = { bag: [], worn: { main: { id: 901, kind: main } } };
            const input = { move: { x: 0, y: 0 }, aim: { x: 2, y: 0 }, skill: STRIKE };
            const events: SimEvent[] = [];
            for (let tick = 0; tick < 6; tick++)
                events.push(...(await simulation.step(new Map([[player.id, input]]))));
            return events.find((event) => event.type === 'hit')?.amount;
        };
        expect(await dealt('pistol', 'attackIncreased')).toBeCloseTo(52 * 2);
        expect(await dealt('pistol', 'spellIncreased')).toBeCloseTo(52);
        expect(await dealt('staff', 'spellIncreased')).toBeCloseTo(15 * 2);
        expect(await dealt('staff', 'attackIncreased')).toBeCloseTo(15);
    });

    it('reaches as far as the weapon makes it', () => {
        const reachWith = (main: string, name: string) =>
            getArea(content, setup(main).player, name).range;
        expect(reachWith('sword', 'strike')).toBe(4);
        expect(reachWith('whip', 'strike')).toBe(6);
        // One that is always an attack reaches as far as ever.
        expect(reachWith('whip', 'brew')).toBe(4);
    });

    it('is an attack without a weapon in bare hands', async () => {
        const { player, use } = setup();
        expect(getLane(content, player, 'strike')).toBe('attack');
        expect(getSkillSpeed(content, player, 'strike')).toBe(1);
        expect(await use(STRIKE)).toEqual([2]);
    });
});

describe('two weapons', () => {
    it('only count if they fit the skill', async () => {
        const { player, use } = setup('sword', 'pistol');
        expect(getSkillSpeed(content, player, 'strike')).toBeCloseTo(1.5);
        expect(getSkillSpeed(content, player, 'shot')).toBeCloseTo(0.5);
        expect(getSkillValues(content, player, 'shot')).toEqual({ damage: 52 });
        // All of them, for a skill that needs nothing.
        expect(getSkillSpeed(content, player, 'brew')).toBeCloseTo(TWO_WEAPONS_SPEED);
        expect([await use(SWORD_DANCE), await use(SWORD_DANCE)]).toEqual([[7], [7]]);
    });

    it('take turns, from the main hand on, whatever is used in between', async () => {
        const { use } = setup('sword', 'otherSword');
        const dealt: number[] = [];
        for (let round = 0; round < 4; round++) {
            dealt.push(...(await use(round % 2 ? ATTACK : SWORD_DANCE)));
            await use(HEAL);
        }
        expect(dealt).toEqual([7, 22, 7, 22]);
    });

    it('begin with the main hand for someone from before turns were counted', async () => {
        const { player, use } = setup('sword', 'otherSword');
        await use(SWORD_DANCE);
        delete player.swings;
        expect([await use(SWORD_DANCE), await use(SWORD_DANCE)]).toEqual([[7], [22]]);
    });

    it('each bring their own power on their turn', () => {
        const { player } = setup('pistol', 'cards');
        const lanes = [0, 1, 2].map((turn) => getLane(content, player, 'shot', turn));
        expect(lanes).toEqual(['attack', 'spell', 'attack']);
    });
});

describe('a skill that no weapon fits', () => {
    it('stays in its slot, and the server refuses it', async () => {
        const { player, use } = setup('pistol');
        expect(getSkillIn(content, player, SWORD_DANCE)).toBe('swordDance');
        expect(hasNeeds(content, player, 'swordDance')).toBe(false);
        expect(await use(SWORD_DANCE)).toEqual([]);
        expect(player.swings).toBeUndefined();
        player.inventory = { bag: [], worn: { off: { id: 903, kind: 'sword' } } };
        expect(await use(SWORD_DANCE)).toEqual([7]);
    });

    it('is not for bare hands, unless it needs any melee weapon', () => {
        const { player } = setup();
        expect(hasNeeds(content, player, 'swordDance')).toBe(false);
        expect(hasNeeds(content, player, 'shot')).toBe(false);
        expect(hasNeeds(content, player, 'strike')).toBe(true);
    });
});
