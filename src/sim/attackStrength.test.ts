import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { getAttackStrength } from './attackStrength.ts';
import type { ActorDef, Content } from './content.ts';
import type { SimEvent } from './events.ts';
import type { BodyDef, ItemDef } from './items.ts';
import { createSimulation } from './simulation.ts';
import type { ActorInput } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const at = { at: { x: 0, y: 0 }, size: { width: 1, height: 1 } };
const body: BodyDef = {
    size: { width: 4, height: 4 },
    slots: [
        { name: 'head', label: 'Head', takes: 'head', ...at },
        { name: 'main', label: 'Main', takes: 'weapon', ...at },
        { name: 'off', label: 'Off', takes: 'weapon', ...at },
    ],
};
const hero: ActorDef = {
    ...{ team: 'players', body, radius: 0.5, moveSpeed: 6, acceleration: 1000, maxHealth: 100 },
    stats: { attackDamage: 10 },
    skills: ['slam', 'rest'],
};

const defineWeapon = (
    kind: string,
    damage: number,
    more: Partial<ItemDef> & { speed?: number } = {},
): ItemDef => {
    const { speed = 1, ...rest } = more;
    return {
        ...{ name: kind, icon: '', wornOn: 'weapon', shape: ['#'] },
        weapon: {
            ...{ kind, fights: 'melee', power: 'attack', speed },
            damage: { min: damage, max: damage },
        },
        ...rest,
    };
};

const content: Content = {
    room: { width: 40, height: 40 },
    actors: {
        hero,
        brute: { ...hero, team: 'monsters', stats: {}, skills: ['smash'] },
    },
    levels: { thresholds: [100], worth: { ordinary: 1, ranks: {} } },
    skills: {
        slam: {
            ...{ windup: 0.1, recovery: 0.1, moveFactor: 1, area: { range: 2, arc: 1 } },
            ...{ scales: { damage: 'attack' }, values: { damage: 1.5 } },
            execute(ctx) {
                void ctx.explode(ctx.aim, 2, ctx.values.damage ?? 0);
            },
        },
        rest: {
            ...{ windup: 0.1, recovery: 0.1, moveFactor: 1, area: { range: 2, arc: 1 } },
            execute() {},
        },
        smash: {
            ...{ windup: 0.1, recovery: 0.1, moveFactor: 1, area: { range: 2, arc: 1 } },
            ...{ values: { damage: 40 }, isWarned: true },
            execute() {},
        },
    },
    buffs: {
        furious: { damageDealt: 2 },
        eased: { warnedDealt: 0.5 },
        riftborn: { damageDealt: 3 },
    },
    items: {
        sword: defineWeapon('sword', 10, { dropLevels: { from: 1, to: 1 } }),
        longSword: defineWeapon('sword', 30, { dropLevels: { from: 2 } }),
        quickSword: defineWeapon('sword', 8, { dropLevels: { from: 1 }, speed: 2 }),
        legend: defineWeapon('sword', 30, { unique: true }),
        onlyMaul: defineWeapon('maul', 50, { unique: true }),
        crown: {
            ...{ name: 'Crown', icon: '', wornOn: 'head', shape: ['#'] },
            stats: { attackDamage: 20 },
        },
    },
    auction: {
        getTypicalHealth: ({ buffs }) => 100 * (buffs.riftborn ? 3 : 1),
        ...{ perSecond: { few: 1, many: 1 }, enemies: { few: 1, many: 2 } },
        ...{ savedSeconds: 1, longestPause: 1, warnedCost: 1 },
    },
};

function spawn(
    kind: string,
    {
        worn = {},
        buffs = [],
        experience = 0,
    }: { worn?: Record<string, string>; buffs?: string[]; experience?: number } = {},
) {
    const world = createWorld(1);
    const actor = spawnActor(world, content, kind, { x: 0, y: 0 });
    if (kind === 'hero') {
        const items = Object.entries(worn).map(
            ([slot, item], index) => [slot, { id: 1000 + index, kind: item }] as const,
        );
        actor.inventory = { bag: [], worn: Object.fromEntries(items) };
        actor.experience = experience;
    }
    actor.buffs = Object.fromEntries(
        buffs.map((buff) => [buff, { stacks: 1, ticksLeft: 600, source: actor.id }]),
    );
    return { world, actor };
}
const measure = (...[kind, options]: Parameters<typeof spawn>) =>
    getAttackStrength(content, spawn(kind, options).actor, kind === 'hero' ? 'slam' : 'smash');

describe('the strength of a player', () => {
    it('is 1 with a plain weapon and with bare hands', () => {
        expect(measure('hero')).toBe(1);
        expect(measure('hero', { worn: { main: 'sword' } })).toBe(1);
        expect(measure('hero', { worn: { main: 'sword', off: 'quickSword' } })).toBe(1);
    });

    it('is what everything else on them multiplies that by', () => {
        // 10 of their own and 10 of the sword, and 20 more.
        expect(measure('hero', { worn: { main: 'sword', head: 'crown' } })).toBeCloseTo(2);
        expect(measure('hero', { worn: { main: 'sword' }, buffs: ['furious'] })).toBeCloseTo(2);
        expect(
            measure('hero', { worn: { main: 'sword', head: 'crown' }, buffs: ['furious'] }),
        ).toBeCloseTo(4);
    });

    it('goes by the plain weapon of their level', () => {
        const old = { worn: { main: 'sword' } };
        expect(measure('hero', { ...old, experience: 100 })).toBeCloseTo(20 / 40);
        const now = { worn: { main: 'longSword' }, experience: 100 };
        expect(measure('hero', now)).toBe(1);
    });

    it('compares a unique with a plain one of its kind, or with itself if there is none', () => {
        expect(measure('hero', { worn: { main: 'legend' } })).toBeCloseTo(40 / 20);
        expect(measure('hero', { worn: { main: 'onlyMaul' } })).toBe(1);
        expect(measure('hero', { worn: { main: 'onlyMaul', head: 'crown' } })).toBeCloseTo(80 / 60);
    });

    it('is 1 for what deals no damage', () => {
        const { actor } = spawn('hero', { buffs: ['furious'] });
        expect(getAttackStrength(content, actor, 'rest')).toBe(1);
    });
});

describe('the strength of a monster', () => {
    it('goes by the share of a usual health that it takes, whatever the level', () => {
        expect(measure('brute')).toBeCloseTo(4);
        expect(measure('brute', { buffs: ['riftborn'] })).toBeCloseTo(4);
    });

    it('is less where its warned attacks deal less', () => {
        expect(measure('brute', { buffs: ['eased'] })).toBeCloseTo(2);
    });
});

describe('events', () => {
    const play = async (options: Parameters<typeof spawn>[1]) => {
        const { world, actor } = spawn('hero', options);
        const simulation = createSimulation(content, world, strictHost);
        const input: ActorInput = { move: { x: 0, y: 0 }, aim: { x: 1, y: 0 }, skill: 0 };
        const events: SimEvent[] = [];
        for (let tick = 0; tick < 20; tick++)
            events.push(...(await simulation.step(new Map([[actor.id, input]]))));
        return {
            skill: events.find((event) => event.type === 'skill'),
            explosion: events.find((event) => event.type === 'explosion'),
        };
    };

    it('say how strong an attack and what it sets off is', async () => {
        const { skill, explosion } = await play({ worn: { main: 'sword', head: 'crown' } });
        expect([skill?.strength, explosion?.strength]).toEqual([2, 2]);
    });

    it('leave it out if it is as usual', async () => {
        const { skill, explosion } = await play({ worn: { main: 'sword' } });
        expect(skill).toBeDefined();
        expect(explosion).toBeDefined();
        expect(skill).not.toHaveProperty('strength');
        expect(explosion).not.toHaveProperty('strength');
    });
});
