import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { getMaxHealth, getSkillSpeed } from './actorStats.ts';
import { TICK_RATE } from './config.ts';
import type { ActorDef, Content, SkillDef } from './content.ts';
import type { SimEvent } from './events.ts';
import type { BodyDef } from './items.ts';
import { createSimulation } from './simulation.ts';
import type { Points } from './statPoints.ts';
import {
    getAttackDamage,
    getDamageMix,
    getIncrease,
    getSkillValues,
    getStats,
    listAlignments,
} from './stats.ts';
import type { Actor, ActorInput } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const body: BodyDef = {
    size: { width: 4, height: 4 },
    slots: [
        {
            name: 'head',
            label: 'Head',
            takes: 'head',
            at: { x: 0, y: 0 },
            size: { width: 1, height: 1 },
        },
        {
            name: 'main',
            label: 'Main',
            takes: 'weapon',
            at: { x: 0, y: 0 },
            size: { width: 1, height: 1 },
        },
        {
            name: 'off',
            label: 'Off',
            takes: 'weapon',
            at: { x: 0, y: 0 },
            size: { width: 1, height: 1 },
        },
    ],
};

const hero: ActorDef = {
    team: 'players',
    body,
    radius: 0.5,
    moveSpeed: 6,
    acceleration: 1000,
    maxHealth: 100,
    stats: { attackDamage: 2, spellPower: 10 },
    skills: ['jab', 'bolt'],
};

const skill: Omit<SkillDef, 'execute'> = {
    windup: 6 / TICK_RATE,
    recovery: 6 / TICK_RATE,
    cooldown: 1,
    moveFactor: 1,
    area: { range: 2, arc: Math.PI },
};

const content: Content = {
    room: { width: 40, height: 40 },
    actors: {
        hero,
        dummy: { ...hero, team: 'monsters', maxHealth: 1e6, stats: {}, skills: [] },
    },
    skills: {
        jab: {
            ...skill,
            scales: { damage: 'attack' },
            values: { damage: 1.5, push: 2 },
            execute(ctx) {
                for (const target of ctx.targets()) ctx.damage(target, ctx.values.damage!);
            },
        },
        bolt: {
            ...skill,
            scales: { damage: 'spell' },
            damageType: 'cold',
            values: { damage: 0.5 },
            execute(ctx) {
                for (const target of ctx.targets()) ctx.damage(target, ctx.values.damage!);
            },
        },
    },
    buffs: {
        inspired: { maxStacks: 3, stats: { spellPower: 2 } },
        quick: { stats: { tempo: 100 } },
    },
    items: {
        helmet: { name: 'Helmet', icon: '', wornOn: 'head', shape: ['#'], stats: { health: 20 } },
        pike: {
            name: 'Pike',
            icon: '',
            wornOn: 'weapon',
            fills: 2,
            shape: ['#'],
            weapon: {
                ...{ kind: 'any', fights: 'melee', power: 'attack' },
                damage: { min: 4, max: 8 },
                speed: 0.8,
            },
            stats: { spellPower: 3 },
        },
        knife: {
            name: 'Knife',
            icon: '',
            wornOn: 'weapon',
            shape: ['#'],
            weapon: {
                ...{ kind: 'any', fights: 'melee', power: 'attack' },
                damage: { min: 2, max: 2 },
                speed: 1.5,
            },
            weakType: 'physical',
        },
        pistol: {
            name: 'Pistol',
            icon: '',
            wornOn: 'weapon',
            shape: ['#'],
            weapon: {
                ...{ kind: 'any', fights: 'melee', power: 'attack' },
                damage: { min: 10, max: 10 },
                speed: 0.5,
            },
            types: { fire: 0.3 },
            weakType: 'kinetic',
        },
        charm: {
            name: 'Charm',
            icon: '',
            wornOn: 'head',
            shape: ['#'],
            types: { cold: 0.5 },
        },
        crown: {
            name: 'Crown',
            icon: '',
            wornOn: 'head',
            shape: ['#'],
            types: { cold: 1.2 },
        },
    },
};

function setup(worn: Record<string, string> = {}) {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const player = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    let id = 1000;
    player.inventory = {
        bag: [],
        worn: Object.fromEntries(
            Object.entries(worn).map(([slot, kind]) => [slot, { id: id++, kind }]),
        ),
    };
    return { world, simulation, player };
}

/** Wears the same item in several slots, as something that fills both hands does. */
const wearPike = (player: Actor) => {
    const pike = { id: 1, kind: 'pike' };
    player.inventory = { bag: [], worn: { main: pike, off: pike } };
};

describe('stats', () => {
    it('add up from the class, what it wears and its buffs, counting each item once', () => {
        const { player } = setup();
        const pike = { id: 1, kind: 'pike' };
        player.inventory = {
            bag: [],
            worn: { main: pike, off: pike, head: { id: 2, kind: 'helmet' } },
        };
        player.buffs = { inspired: { stacks: 2, ticksLeft: Infinity, source: 0 } };
        const stats = getStats(content, player);
        expect(stats.spellPower).toBe(10 + 3 + 2 * 2);
        expect(stats.health).toBe(20);
        expect(getMaxHealth(content, player)).toBe(120);
    });

    it('give attacks what the weapon rolls and attack damage, and spells spell power', () => {
        const { player } = setup();
        wearPike(player);
        expect(getAttackDamage(content, player, 0)).toBe(4 + 2);
        expect(getAttackDamage(content, player, 1)).toBe(8 + 2);
        expect(getSkillValues(content, player, 'jab', 0.5)).toEqual({ damage: 1.5 * 8, push: 2 });
        expect(getSkillValues(content, player, 'bolt')).toEqual({ damage: 0.5 * 13 });
    });

    it('take a base as it is, whatever the level of the item', () => {
        const grown: Content = {
            ...content,
            items: {
                club: {
                    name: 'Club',
                    icon: '',
                    shape: ['#'],
                    wornOn: 'weapon',
                    weapon: {
                        ...{ kind: 'any', fights: 'melee', power: 'attack' },
                        damage: { min: 4, max: 8 },
                    },
                    stats: { armor: 3, health: 10, precision: 10, coldResistance: 20 },
                },
            },
        };
        const wearing = (level?: number) => {
            const actor = spawnActor(createWorld(), grown, 'hero', { x: 0, y: 0 });
            const club = { id: 1, kind: 'club', ...(level !== undefined && { level }) };
            actor.inventory = { bag: [], worn: { main: club } };
            return actor;
        };
        const read = (actor: Actor) => {
            const { armor, health, precision, coldResistance } = getStats(grown, actor);
            return { armor, health, precision, coldResistance };
        };
        const base = { armor: 3, health: 10, precision: 10, coldResistance: 20 };
        expect(read(wearing())).toEqual(base);
        expect(read(wearing(1))).toEqual(base);
        expect(read(wearing(11))).toEqual(base);
        // The hero has 2 attack damage of its own.
        expect(getAttackDamage(grown, wearing(1), 0)).toBeCloseTo(6);
        expect(getAttackDamage(grown, wearing(11), 0)).toBeCloseTo(6);
    });

    it('let two weapons take turns, at their average speed', () => {
        const { player } = setup({ main: 'knife', off: 'pistol' });
        expect(getAttackDamage(content, player, 0, 0)).toBe(2 + 2);
        expect(getAttackDamage(content, player, 0, 1)).toBe(10 + 2);
        const speed = getSkillSpeed(content, player, 'now', 'jab');
        expect(speed).toBeCloseTo((1.5 + 0.5) / 2);
        // Spells don't go by the weapon.
        expect(getSkillSpeed(content, player, 'now', 'bolt')).toBe(1);
    });

    it('align what the wearer deals, and weapons fill what is left of 100%', () => {
        const mixOf = (worn: Record<string, string>) => getDamageMix(content, setup(worn).player);
        const expectMix = (worn: Record<string, string>, mix: Record<string, number>) => {
            const found = mixOf(worn);
            expect(Object.keys(found).sort()).toEqual(Object.keys(mix).sort());
            for (const [type, share] of Object.entries(mix))
                expect(found[type as 'fire']).toBeCloseTo(share);
        };
        // What the class does by nature is as weak as a weapon.
        expectMix({}, { physical: 1 });
        expectMix({ head: 'charm' }, { cold: 0.5, physical: 0.5 });
        expectMix({ main: 'pistol' }, { fire: 0.3, kinetic: 0.7 });
        expectMix({ main: 'pistol', head: 'charm' }, { fire: 0.3, cold: 0.5, kinetic: 0.2 });
        // The average of both hands, each of which has all of what isn't a weapon.
        expectMix({ main: 'pistol', off: 'knife' }, { fire: 0.15, kinetic: 0.35, physical: 0.5 });
        expectMix(
            { main: 'pistol', off: 'knife', head: 'charm' },
            { fire: 0.15, cold: 0.5, kinetic: 0.1, physical: 0.25 },
        );
        // Above 100%, nothing weak is left, and the rest is shared out.
        expectMix({ main: 'pistol', head: 'crown' }, { fire: 0.2, cold: 0.8 });
    });

    it('let weak alignment give way to other types, but not to its own', () => {
        // Half of what the staff deals is fire for good, and the other half is weakly fire or cold.
        const staffs = Object.fromEntries(
            (['fire', 'cold'] as const).map((weakType) => [
                `${weakType}Staff`,
                { ...content.items!.pistol!, types: { fire: 0.5 }, weakType },
            ]),
        );
        const withStaffs = { ...content, items: { ...content.items, ...staffs } };
        const mixOf = (main: string, head?: string) => {
            const { player } = setup();
            const worn = {
                main: { id: 1, kind: main },
                ...(head && { head: { id: 2, kind: head } }),
            };
            player.inventory = { bag: [], worn };
            const { fire = 0, cold = 0, ...rest } = getDamageMix(withStaffs, player);
            expect(rest).toEqual({});
            return [fire, cold].map((share) => Math.round(share * 100));
        };
        expect(mixOf('fireStaff')).toEqual([100, 0]);
        expect(mixOf('coldStaff')).toEqual([50, 50]);
        // The charm is 50% cold. It takes the place of the weak fire, but adds to the weak cold.
        expect(mixOf('fireStaff', 'charm')).toEqual([50, 50]);
        expect(mixOf('coldStaff', 'charm')).toEqual([33, 67]);
    });

    it('tell what aligns the wearer from what only fills the rest', () => {
        const alignmentsOf = (worn: Record<string, string>) =>
            listAlignments(content, setup(worn).player);
        expect(alignmentsOf({})).toEqual([{ own: {}, weak: { physical: 1 } }]);
        // Each hand by itself, the main hand first.
        expect(alignmentsOf({ off: 'knife', main: 'pistol' })).toEqual([
            { own: { fire: 0.3 }, weak: { kinetic: 0.7 } },
            { own: {}, weak: { physical: 1 } },
        ]);
        // As worn, so more than 100% in all.
        const [full] = alignmentsOf({ main: 'pistol', head: 'crown' });
        expect(full?.own.cold).toBeCloseTo(1.2);
        expect(full?.weak).toEqual({});
    });

    it('add up increases of everything and of the types a hit is made of', () => {
        const { player } = setup();
        const stats = {
            ...getStats(content, player),
            might: 10 as unknown as Points,
            fireIncreased: 0.4,
        };
        expect(getIncrease(content, player, stats, { fire: 0.5, cold: 0.5 })).toBeCloseTo(1.3);
        expect(getIncrease(content, player, stats, { cold: 1 })).toBeCloseTo(1.1);
    });
});

describe('using skills with stats', () => {
    const attackRight: ActorInput = { move: { x: 0, y: 0 }, aim: { x: 10, y: 0 }, skill: 0 };
    const wait: ActorInput = { move: { x: 0, y: 0 }, aim: { x: 10, y: 0 } };

    it('deals a share of a power, of the type the skill or the gear says', async () => {
        const { world, simulation, player } = setup({ main: 'pistol' });
        spawnActor(world, content, 'dummy', { x: 1, y: 0 });
        const hits: Extract<SimEvent, { type: 'hit' }>[] = [];
        // The pistol is slow, so its wind-up takes twice as long.
        for (let tick = 0; tick < 20; tick++) {
            const input = tick === 0 ? attackRight : wait;
            for (const event of await simulation.step(new Map([[player.id, input]])))
                if (event.type === 'hit') hits.push(event);
        }
        expect(hits).toHaveLength(1);
        expect(hits[0]?.amount).toBeCloseTo(1.5 * (10 + 2));
        expect(hits[0]?.damageType).toBe('kinetic');
    });

    it('recovers cooldowns faster with tempo', async () => {
        const cooldownAfter = async (buffs: Actor['buffs']) => {
            const { simulation, player } = setup();
            player.buffs = buffs;
            await simulation.step(new Map([[player.id, attackRight]]));
            for (let i = 0; i < 30; i++) await simulation.step(new Map([[player.id, wait]]));
            return player.cooldowns.jab ?? 0;
        };
        const usual = await cooldownAfter({});
        const quick = await cooldownAfter({ quick: { stacks: 1, ticksLeft: Infinity, source: 0 } });
        // Both have waited the same 25 ticks since the skill took effect, after its wind-up.
        const waited = 31 - 6;
        expect(TICK_RATE - usual).toBeCloseTo(waited);
        expect(TICK_RATE - quick).toBeCloseTo(waited * 2);
    });
});

it('takes nothing new to add up for buffs that give no stats, and all that others give', () => {
    const buffs = { plain: {}, strong: { maxStacks: 5, stats: { armor: 3 } } };
    const known: Content = { ...content, buffs };
    const actor = spawnActor(createWorld(1), known, 'hero', { x: 0, y: 0 });
    const bare = getStats(known, actor);
    actor.buffs = { plain: { stacks: 1, ticksLeft: 9, source: 1 } };
    expect(getStats(known, actor)).toBe(bare);
    actor.buffs = { ...actor.buffs, strong: { stacks: 2, ticksLeft: 9, source: 1 } };
    expect(getStats(known, actor).armor).toBe(bare.armor + 6);
});
