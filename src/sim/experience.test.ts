import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { Content } from './content.ts';
import type { SimEvent } from './events.ts';
import type { LevelTable } from './levels.ts';
import {
    getExperienceAt,
    getExperienceFactor,
    getHighestLevel,
    getLevel,
    getOpeningLevel,
} from './levels.ts';
import { getPowerFactor } from './powerCurve.ts';
import { createSimulation } from './simulation.ts';
import type { Actor, Traits } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const levels: LevelTable = {
    thresholds: [20, 50],
    worth: { ordinary: 10, ranks: { pack: 30, boss: 100 } },
};
const body = { radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 40 };
const quick = { windup: 0, recovery: 0.05, moveFactor: 1, area: { range: 3, arc: Math.PI * 2 } };
const content: Content = {
    room: { width: 40, height: 40 },
    actors: {
        hero: {
            ...body,
            team: 'players',
            skills: ['smite', 'late'],
            opensAt: { late: 2 },
            respawnTime: 5,
        },
        mob: { ...body, team: 'monsters', skills: [] },
        boss: { ...body, team: 'monsters', skills: [], loot: 'boss' },
    },
    buffs: { special: { loot: 'pack' }, plain: {}, unknown: { loot: 'other' } },
    skills: {
        smite: {
            ...quick,
            execute(ctx) {
                for (const target of ctx.targets()) ctx.damage(target, 1000);
            },
        },
        late: { ...quick, execute() {} },
    },
    levels,
};
const dungeon = {
    origin: { x: 1000, y: 1000 },
    cell: 2,
    rows: ['##########', '#........#', '#........#', '##########'],
    entrance: { x: 1003, y: 1004 },
};
const still = { x: 0, y: 0 };

function setup(played = content) {
    const world = createWorld(1);
    world.rift = { dungeon, props: [], openedAt: 0 };
    const simulation = createSimulation(played, world, strictHost);
    const add = (kind: string, x: number, traits?: Traits) =>
        spawnActor(world, played, kind, { x, y: 1004 }, traits);
    const hero = add('hero', 1005);
    const use = (skill: number) =>
        simulation.step(new Map([[hero.id, { move: still, aim: still, skill }]]));
    /** Lets the hero kill everything around, and says what happened. */
    const smite = async (): Promise<SimEvent[]> => {
        const events = await use(0);
        for (let i = 0; i < 6; i++) events.push(...(await simulation.step(new Map())));
        return events;
    };
    return { world, simulation, hero, add, use, smite };
}

describe('levels', () => {
    it('follow from experience', () => {
        const levelAt = (experience?: number) =>
            getLevel(content, experience === undefined ? {} : { experience });
        expect([0, 19.9, 20, 49, 50, 1000].map(levelAt)).toEqual([1, 1, 2, 2, 3, 3]);
        expect(levelAt()).toBe(1);
        expect(getLevel({}, { experience: 1000 })).toBe(1);
        expect(getHighestLevel(levels)).toBe(3);
        expect([1, 2, 3].map((level) => getExperienceAt(levels, level))).toEqual([0, 20, 50]);
        expect(getOpeningLevel(content.actors.hero ?? {}, 'late')).toBe(2);
        expect(getOpeningLevel(content.actors.hero ?? {}, 'smite')).toBe(1);
    });

    it('begin where the table says for new players, and monsters have none', () => {
        const world = createWorld(1);
        const later = { ...content, levels: { ...levels, start: 3 } };
        const levelOf = (kind: string) =>
            getLevel(later, spawnActor(world, later, kind, { x: 0, y: 0 }));
        expect(levelOf('hero')).toBe(3);
        expect(levelOf('mob')).toBe(1);
        expect(spawnActor(world, later, 'mob', still)).not.toHaveProperty('experience');
        expect(spawnActor(world, content, 'hero', still).experience).toBe(0);
    });
});

describe('experience', () => {
    it('is worth the highest rank of a monster and its buffs', async () => {
        const worth = async (kind: string, buffs: Record<string, number> = {}) => {
            const { hero, add, smite } = setup({
                ...content,
                levels: { ...levels, thresholds: [1000] },
            });
            add(kind, 1006, { buffs });
            await smite();
            return hero.experience;
        };
        expect(await worth('mob')).toBe(10);
        expect(await worth('mob', { plain: 1, unknown: 1 })).toBe(10);
        expect(await worth('mob', { special: 1 })).toBe(30);
        expect(await worth('boss', { special: 1 })).toBe(100);
    });

    it('goes in full to every player in the rift, also the dead, and to nobody else', async () => {
        const { hero, add, smite } = setup();
        const [far, dead, outsider] = [add('hero', 1015), add('hero', 1012), add('hero', 0)];
        Object.assign(dead, { health: 0, respawnIn: 1000 });
        add('mob', 1006);
        await smite();
        const gained = [hero, far, dead, outsider].map(({ experience }) => experience);
        expect(gained).toEqual([10, 10, 10, 0]);
    });

    it('is shared by a unit, whose members add up to exactly one', async () => {
        const { hero, add, smite } = setup();
        for (const size of [7, 3]) {
            for (let i = 0; i < size; i++) add('mob', 1006).unit = { id: size, size };
        }
        await smite();
        expect(hero.experience).toBeCloseTo(20, 9);
        // However it was rounded on the way.
        expect(getLevel(content, hero)).toBe(2);
    });

    it('is not given by summoned monsters, nor outside the rift', async () => {
        const { hero, world, add, smite } = setup();
        add('mob', 1006).summoned = true;
        await smite();
        world.rift = null;
        add('mob', 1006);
        await smite();
        expect(world.actors).toEqual([hero]);
        expect(hero.experience).toBe(0);
    });

    it('is more in a rift above one’s level and less in one below, for each player by themselves', async () => {
        const distant = { ...content, levels: { ...levels, distance: [0.1, 0.5, 1] } };
        const { world, hero, add, smite } = setup(distant);
        const friend = add('hero', 1012);
        const gain = async (level: number, experience: number) => {
            Object.assign(hero, { experience });
            Object.assign(friend, { experience: 0 });
            if (world.rift) world.rift = { ...world.rift, level };
            add('mob', 1006);
            await smite();
            return [(hero.experience ?? 0) - experience, friend.experience ?? 0];
        };
        // The friend is level 1, and the hero 1 or 2.
        expect(await gain(1, 0)).toEqual([10, 10]);
        expect(await gain(2, 20)).toEqual([10, 11]);
        expect(await gain(1, 20)).toEqual([9, 10]);
        expect(await gain(3, 20)).toEqual([11, 15]);
        expect(await gain(9, 0)).toEqual([20, 20]);
    });

    it('goes by how far the rift is, and stays at the last share beyond', () => {
        const at = (rift: number, level: number) =>
            getExperienceFactor({ distance: [0.1, 0.5, 1] }, rift, level);
        expect([5, 6, 7, 8, 20].map((rift) => at(rift, 5))).toEqual([1, 1.1, 1.5, 2, 2]);
        expect([4, 3, 2, 1].map((rift) => at(rift, 5))).toEqual([0.9, 0.5, 0, 0]);
        expect(getExperienceFactor({}, 9, 1)).toBe(1);
    });

    it('goes by the level that someone has by then', async () => {
        const distant = { ...content, levels: { ...levels, distance: [0.5] } };
        const { hero, add, smite } = setup(distant);
        hero.experience = 15;
        for (const after of [25, 30]) {
            add('mob', 1006);
            await smite();
            expect(hero.experience).toBe(after);
        }
    });

    it('stops at the highest level, and dying costs none', async () => {
        const { simulation, hero, add, smite } = setup();
        add('boss', 1006);
        await smite();
        expect(hero.experience).toBe(50);
        hero.health = 0;
        await simulation.step(new Map());
        expect(hero.experience).toBe(50);
    });
});

describe('a new level', () => {
    it('heals, and is told once with the one before', async () => {
        const { hero, add, smite } = setup();
        const levelUps = async (kind: string): Promise<SimEvent[]> => {
            hero.health = 5;
            add(kind, 1006);
            return (await smite()).filter(({ type }) => type === 'levelUp');
        };
        expect(await levelUps('mob')).toEqual([]);
        expect(hero.health).toBe(5);
        expect(await levelUps('mob')).toEqual([
            { type: 'levelUp', actor: hero.id, from: 1, level: 2, position: hero.position },
        ]);
        expect(hero.health).toBe(40);
        expect(await levelUps('boss')).toMatchObject([{ from: 2, level: 3 }]);
        expect(await levelUps('boss')).toEqual([]);
    });

    it('does not raise the dead', async () => {
        const { add, smite } = setup();
        const dead: Actor = add('hero', 1012);
        Object.assign(dead, { health: 0, respawnIn: 1000, experience: 15 });
        add('mob', 1006);
        const events = await smite();
        expect(events).toContainEqual(expect.objectContaining({ type: 'levelUp', actor: dead.id }));
        expect(dead.health).toBe(0);
    });

    it('opens the skills of that level, which do nothing before', async () => {
        const { hero, use } = setup();
        const uses = async () =>
            (await use(1)).some((event) => event.type === 'skill' && event.skill === 'late');
        expect(await uses()).toBe(false);
        expect(hero.action).toBeNull();
        hero.experience = 20;
        expect(await uses()).toBe(true);
    });
});

it('power doubles every ten levels', () => {
    expect([1, 11, 21].map(getPowerFactor)).toEqual([1, 2, 4]);
    expect(getPowerFactor(2)).toBeCloseTo(1.072, 3);
});
