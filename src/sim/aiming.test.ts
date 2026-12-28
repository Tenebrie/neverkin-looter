import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { chase } from './ai.ts';
import { keepTarget } from './aiming.ts';
import type { ActorDef, Content, SkillDef } from './content.ts';
import type { EventOf } from './events.ts';
import type { Ground } from './ground.ts';
import { createSimulation } from './simulation.ts';
import type { Actor, Vec2 } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
const still = { x: 0, y: 0 };
const body: ActorDef = {
    ...{ team: 'monsters', radius: 0.5, moveSpeed: 4, acceleration: 1000, maxHealth: 100 },
    ...{ skills: [], think: chase, turnSpeed: 6 },
};
/** Warns for a second, then hits a narrow slice. */
const smash: SkillDef = {
    ...{ windup: 1, recovery: 1, moveFactor: 0, area: { range: 9, arc: 0.4 } },
    isWarned: true,
    tracks: { speed: toRadians(20) },
    execute(ctx) {
        for (const target of ctx.targets()) ctx.damage(target, 10);
    },
};
/** Shows each shot as it leaves, one unit ahead. */
const volley = (again: readonly number[], isWarned: boolean): SkillDef => ({
    ...{ ...smash, windup: 0.4, recovery: 4, isWarned },
    tracks: { speed: toRadians(20), again },
    async execute(ctx) {
        const shoot = () => {
            const { facing } = ctx.user;
            ctx.show({ x: Math.cos(facing), y: Math.sin(facing) }, 1);
        };
        shoot();
        for (const [index, seconds] of again.entries()) {
            await ctx.wait(seconds - (again[index - 1] ?? 0));
            shoot();
        }
    },
});
const user = (...skills: string[]): ActorDef => ({ ...body, skills });
const content: Content = {
    room: { width: 80, height: 80 },
    buffs: { quick: { skillSpeed: 2 } },
    actors: {
        hero: { ...body, team: 'players', moveSpeed: 6 },
        smasher: user('smash'),
        hammerer: user('hammer'),
        rooted: user('stiff'),
        clawer: user('claw'),
        lobber: user('lob'),
        rusher: user('rush'),
        archer: user('sudden'),
        gunner: user('slow'),
    },
    skills: {
        smash,
        hammer: { ...smash, tracks: { speed: toRadians(60) } },
        stiff: { ...smash, tracks: undefined } as unknown as SkillDef,
        claw: { ...smash, isWarned: false, windup: 0.2, tracks: { speed: toRadians(60) } },
        lob: {
            ...smash,
            execute: (ctx) => ctx.show(ctx.aim, 1),
        },
        rush: {
            ...{ ...smash, windup: 0.5, recovery: 1 },
            carries: { by: 'dash', speed: () => 3, steering: { by: 'aim', speed: 1 } },
            execute() {},
        },
        sudden: volley([0.2, 0.4, 0.6], false),
        slow: volley([0.6, 1.2], true),
    },
};

/** Someone who attacks a player to their right, who is then far to the side, so that they never turn all the way. */
async function attack(kind: string, traits: { buffs?: Record<string, number> } = {}) {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const spawn = (what: string, at: Vec2) => spawnActor(world, content, what, at);
    const hero = spawn('hero', { x: 5, y: 0 });
    const monster = spawnActor(world, content, kind, { x: 0, y: 0 }, traits);
    monster.facing = 0;
    const shows: EventOf<'explosion'>[] = [];
    /** Which way it faces after each tick, in degrees. */
    const facings: number[] = [];
    const run = async (ticks: number) => {
        for (let tick = 0; tick < ticks; tick++) {
            const idle = { move: still, aim: still };
            const players = world.actors.filter((one) => one.kind === 'hero');
            for (const event of await simulation.step(new Map(players.map(({ id }) => [id, idle]))))
                if (event.type === 'explosion') shows.push(event);
            facings.push((monster.facing * 180) / Math.PI);
        }
        return facings.at(-1) ?? 0;
    };
    await run(1);
    expect(monster.action?.target).toBe(hero.id);
    hero.position = { x: 0, y: 5 };
    return { world, simulation, hero, monster, run, facings, shows, spawn };
}
/** How many ticks something turned in, and by how much in all. */
const sumTurns = (facings: readonly number[]) => {
    const turns = facings.slice(1).map((one, index) => one - (facings[index] ?? one));
    return { ticks: turns.filter((turn) => turn > 1e-6).length, turned: facings.at(-1) ?? 0 };
};
const headingOf = ({ position: { x, y } }: { position: Vec2 }) =>
    (Math.atan2(y, x) * 180) / Math.PI;

describe('an attack that turns after its target', () => {
    it('turns as fast as it says until 0.2 s before it lands', async () => {
        for (const [kind, each] of [
            ['smasher', 20],
            ['hammerer', 60],
        ] as const) {
            const { run, facings, monster } = await attack(kind);
            await run(59);
            expect(monster.action?.executed).toBe(true);
            // It chooses its way in the first tick, and lands in the 60th.
            const { ticks, turned } = sumTurns(facings);
            expect(ticks).toBe(47);
            expect(turned).toBeCloseTo((47 / 60) * each, 5);
            expect(new Set(facings.slice(-12).map((one) => one.toFixed(6))).size).toBe(1);
        }
    });

    it('holds still for as long before it lands if it is faster', async () => {
        const { run, facings, monster } = await attack('smasher', { buffs: { quick: 1 } });
        await run(29);
        expect(monster.action?.executed).toBe(true);
        expect(sumTurns(facings).ticks).toBe(17);
    });

    it('turns until it lands if nothing warns of it', async () => {
        const { run, facings, monster } = await attack('clawer');
        await run(11);
        expect(monster.action?.executed).toBe(true);
        expect(sumTurns(facings).ticks).toBe(11);
    });

    it('turns no further once it faces them, and not at all without saying so', async () => {
        const { run, hero } = await attack('hammerer');
        hero.position = { x: 5 * Math.cos(0.2), y: 5 * Math.sin(0.2) };
        expect(await run(59)).toBeCloseTo((0.2 * 180) / Math.PI, 5);
        const { run: runRooted } = await attack('rooted');
        expect(await runRooted(59)).toBe(0);
    });

    it('hits whoever it has turned to, and not where they were', async () => {
        const { run, hero } = await attack('hammerer');
        const before = hero.health;
        hero.position = { x: 5 * Math.cos(0.7), y: 5 * Math.sin(0.7) };
        await run(60);
        expect(hero.health).toBe(before - 10);
        const { run: runRooted, hero: safe } = await attack('rooted');
        safe.position = { ...hero.position };
        await runRooted(60);
        expect(safe.health).toBe(before);
    });

    it('leaves the spot where it was aimed', async () => {
        const { run, shows } = await attack('lobber');
        await run(60);
        expect(shows).toMatchObject([{ position: { x: 5, y: 0 } }]);
    });
});

describe('whom it turns to', () => {
    it('is the one it chose, whoever is closer by now', async () => {
        const { run, spawn } = await attack('smasher');
        spawn('hero', { x: 0, y: -2 });
        expect(await run(30)).toBeGreaterThan(5);
    });

    const leave: Record<string, (hero: Actor, remove: (id: number) => void) => void> = {
        dies: (hero) => (hero.health = 0),
        leaves: ({ id }, remove) => remove(id),
    };
    it.each(Object.keys(leave))('is nobody once that one %s', async (how) => {
        for (const kind of ['smasher', 'rusher']) {
            const { run, simulation, hero, spawn, monster } = await attack(kind);
            // Someone else is there, whom it doesn't take instead.
            spawn('hero', { x: 0, y: -4 });
            const before = await run(15);
            expect(before).toBeGreaterThan(3);
            leave[how]?.(hero, (id) => simulation.removeActor(id));
            expect(await run(40)).toBe(before);
            expect(monster.action).not.toBeNull();
        }
    });
});

it('is nobody who went where one cannot follow, such as through a portal', async () => {
    const { world, monster, hero } = await attack('smasher');
    const wish = { move: still, aim: { ...hero.position }, against: hero.id };
    const aimWith = (route: ReturnType<Ground['route']>) =>
        keepTarget(world, content, monster, { route: () => route }, wish)?.aim;
    const way = { direct: true, direction: { x: 0, y: 1 }, distance: 5 } as const;
    expect(aimWith(way)).toEqual(hero.position);
    expect(aimWith(undefined)).toEqual(monster.position);
});

describe('a volley', () => {
    it('goes on turning between its shots, and has let go of all of them after the last', async () => {
        const { run, shows, facings } = await attack('archer');
        await run(24);
        const [first] = shows.map(headingOf);
        expect(first).toBeCloseTo((23 / 60) * 20, 1);
        await run(60);
        const headings = shows.map(headingOf);
        expect(headings).toHaveLength(4);
        // A fifth of a second more for each.
        for (const [index, heading] of headings.entries())
            expect(heading).toBeCloseTo((23 / 60) * 20 + index * 4, 0);
        const last = facings.at(-1);
        await run(20);
        expect(facings.at(-1)).toBe(last);
    });

    it('holds still before each shot, if it warns and there is time for it', async () => {
        const { run, shows, facings } = await attack('gunner');
        await run(120);
        const headings = shows.map(headingOf);
        expect(headings).toHaveLength(3);
        // 0.4 of the 0.6 seconds between two.
        expect((headings[1] ?? 0) - (headings[0] ?? 0)).toBeCloseTo(8, 0);
        expect((headings[2] ?? 0) - (headings[1] ?? 0)).toBeCloseTo(8, 0);
        // The first leaves in the 24th tick, and the second 36 later.
        expect(new Set(facings.slice(49, 59).map((one) => one.toFixed(6))).size).toBe(1);
    });
});
