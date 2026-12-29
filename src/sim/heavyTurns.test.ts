import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { brawl, chase } from './ai.ts';
import type { ActorDef, Content, SkillDef } from './content.ts';
import type { HeavyTurn } from './heavyTurns.ts';
import { getHeavyTurnTo, turnHeavily } from './heavyTurns.ts';
import { createSimulation } from './simulation.ts';
import type { Actor, Vec2 } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
const toDegrees = (radians: number) => (radians * 180) / Math.PI;
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const at = (degrees: number, away = 3): Vec2 => ({
    x: Math.cos(toRadians(degrees)) * away,
    y: Math.sin(toRadians(degrees)) * away,
});

const turn: HeavyTurn = {
    ...{ most: toRadians(160), gathers: toRadians(300), brakes: toRadians(300) },
    strikesWithin: toRadians(30),
};
const face = (degrees: number) =>
    ({ position: { x: 0, y: 0 }, facing: toRadians(degrees) }) as unknown as Actor;

/** Turns for so many ticks towards wherever `aim` says, and returns which way it faces after each, without a jump at 180. */
function follow(actor: Actor, ticks: number, aim: (tick: number) => Vec2 | undefined) {
    let [before, sum] = [actor.facing, toDegrees(actor.facing)];
    return Array.from({ length: ticks }, (_, tick) => {
        turnHeavily(actor, aim(tick), turn);
        sum += toDegrees(wrap(actor.facing - before));
        before = actor.facing;
        return sum;
    });
}
const getSteps = (ways: readonly number[]) =>
    ways.slice(1).map((now, index) => now - (ways[index] ?? now));

describe('turning with weight', () => {
    it('begins slowly, gathers way, and slows down to stop where it should', () => {
        const actor = face(0);
        const ways = follow(actor, 150, () => at(179));
        expect(ways[5]).toBeLessThan(3);
        const steps = getSteps(ways);
        expect(Math.max(...steps)).toBeCloseTo(160 / 60, 1);
        expect(Math.max(...ways)).toBeLessThanOrEqual(179.01);
        expect(ways.at(-1)).toBeCloseTo(179, 5);
        const arrives = ways.findIndex((way) => way > 178.9) / 60;
        expect(arrives).toBeGreaterThan(1.4);
        expect(arrives).toBeLessThan(1.9);
        expect(actor.turnRate).toBeUndefined();
        // Never by more than its weight allows.
        for (const [index, step] of steps.slice(1).entries())
            expect(Math.abs(step - (steps[index] ?? 0))).toBeLessThan(300 / 3600 + 1e-6);
    });

    it('goes too far and comes back if its target changes sides', () => {
        const ways = follow(face(0), 200, (tick) => at(tick < 40 ? 120 : 0));
        const there = ways[39] ?? 0;
        expect(Math.max(...ways)).toBeGreaterThan(there + 25);
        expect(ways.at(-1)).toBeCloseTo(0, 5);
    });

    it('comes to rest from anywhere, whatever it did before', () => {
        for (let from = -180; from < 180; from += 37)
            for (let to = -180; to < 180; to += 41)
                for (const rate of [-160, -50, 0, 160]) {
                    const actor = { ...face(from), turnRate: toRadians(rate) };
                    follow(actor, 180, () => at(to));
                    expect(Math.abs(toDegrees(wrap(actor.facing - toRadians(to))))).toBeLessThan(
                        1e-6,
                    );
                    expect(actor.turnRate ?? 0).toBeCloseTo(0, 9);
                }
    });

    it('goes on the way that it is turning, if that is shorter from where it would stop', () => {
        const moving = { ...face(0), turnRate: toRadians(160) };
        expect(follow(moving, 120, () => at(-160)).at(-1)).toBeCloseTo(200, 3);
        expect(follow(face(0), 120, () => at(-160)).at(-1)).toBeCloseTo(-160, 3);
    });

    it('only slows down without anywhere to turn to, or towards its own feet', () => {
        for (const aim of [undefined, { x: 0, y: 0 }]) {
            const actor = { ...face(0), turnRate: toRadians(150) };
            const ways = follow(actor, 60, () => aim);
            expect(ways.at(-1)).toBeCloseTo(150 ** 2 / 600, -1);
            expect(actor.turnRate).toBeUndefined();
        }
    });

    it('is as far off as from where it will stop', () => {
        const moving = { ...face(0), turnRate: toRadians(150) };
        expect(toDegrees(getHeavyTurnTo(moving, at(37.5), turn))).toBeCloseTo(0, 5);
        expect(toDegrees(getHeavyTurnTo(face(0), at(37.5), turn))).toBeCloseTo(37.5, 5);
    });
});

const body: ActorDef = {
    ...{ team: 'monsters', radius: 0.5, moveSpeed: 3, acceleration: 1000, maxHealth: 1000 },
    skills: [],
};
/** Warns for a second, and holds still for the last third of it. */
const smash: SkillDef = {
    ...{ windup: 1, recovery: 1, moveFactor: 0, area: { range: 5, arc: toRadians(80) } },
    ...{ isWarned: true, tracks: { speed: toRadians(17), holds: 1 / 3 } },
    execute(ctx) {
        for (const target of ctx.targets()) ctx.damage(target, 10);
    },
};
const content: Content = {
    room: { width: 80, height: 80 },
    buffs: { stunned: { seconds: 1, stuns: true } },
    actors: {
        hero: { ...body, team: 'players', moveSpeed: 7 },
        heavy: { ...body, turnSpeed: turn, skills: ['smash'], think: brawl(chase) },
        round: {
            ...body,
            turnSpeed: turn,
            skills: ['smash', 'sweep'],
            think: brawl(chase, 'sweep'),
        },
    },
    skills: {
        smash,
        sweep: {
            ...{ ...smash, cooldown: 6, area: { range: 2.5, arc: Math.PI * 2 } },
            hitsAllAround: true,
            tracks: undefined,
        } as unknown as SkillDef,
    },
};

/** A heavy one that faces right, and a player at so many degrees from there. */
function meet(kind: 'heavy' | 'round', degrees: number, away = 3) {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const hero = spawnActor(world, content, 'hero', at(degrees, away));
    const monster = spawnActor(world, content, kind, { x: 0, y: 0 });
    monster.facing = 0;
    /** The skills that landed, one for each hit. */
    const hits: string[] = [];
    const used = new Set<string>();
    /** Lets time pass while the player goes around it as `way` says, by how far they are from its front: 1, 0 or -1. */
    const run = async (seconds: number, way: (off: number) => number = () => 0) => {
        for (let tick = 0; tick < seconds * 60; tick++) {
            const [x, y] = [
                hero.position.x - monster.position.x,
                hero.position.y - monster.position.y,
            ];
            const angle = Math.atan2(y, x);
            const goes = way(toDegrees(wrap(angle - monster.facing)));
            const inward = Math.max(-1, Math.min(1, Math.hypot(x, y) - away));
            const move = {
                x: -Math.sin(angle) * goes - Math.cos(angle) * inward,
                y: Math.cos(angle) * goes - Math.sin(angle) * inward,
            };
            const long = Math.max(1, Math.hypot(move.x, move.y));
            const input = {
                move: { x: move.x / long, y: move.y / long },
                aim: monster.position,
            };
            const events = await simulation.step(new Map([[hero.id, input]]));
            if (monster.action) used.add(monster.action.skill);
            for (const event of events)
                if (event.type === 'hit') hits.push(monster.action?.skill ?? '');
            hero.health = 1000;
        }
    };
    return { world, hero, monster, hits, used, run };
}

describe('a heavy one in a fight', () => {
    it('swings at whoever is roughly ahead, and isn’t turned to them at once', async () => {
        const ahead = meet('heavy', 25);
        await ahead.run(1 / 60);
        expect(ahead.monster.action?.skill).toBe('smash');
        expect(Math.abs(toDegrees(ahead.monster.facing))).toBeLessThan(1);
        const aside = meet('heavy', 60);
        await aside.run(1 / 60);
        expect(aside.monster.action).toBeNull();
        await aside.run(1);
        expect(aside.monster.action?.skill).toBe('smash');
    });

    it('hardly turns once it winds up, and not at all in the last third, also out of a full turn', async () => {
        for (const rate of [0, 160, -160]) {
            const { monster, run, hero } = meet('heavy', 0);
            await run(1 / 60);
            monster.turnRate = toRadians(rate);
            hero.position = at(170);
            const ways: number[] = [];
            for (let tick = 0; tick < 59; tick++) {
                await run(1 / 60);
                ways.push(toDegrees(monster.facing));
            }
            expect(monster.action?.elapsed).toBeCloseTo(60);
            // Its weight takes it on for a moment, and is gone by then.
            expect(new Set(ways.slice(-19).map((way) => way.toFixed(9))).size).toBe(1);
            const later = getSteps(ways.slice(34));
            for (const step of later) expect(Math.abs(step)).toBeLessThan(17 / 60 + 1e-6);
            if (rate === 0) expect(Math.abs(ways.at(-1) ?? 0)).toBeLessThan(12);
        }
    });

    it('misses whoever walks aside in time, and hits whoever stands', async () => {
        const standing = meet('heavy', 0);
        await standing.run(1.1);
        expect(standing.hits).toEqual(['smash']);
        const walking = meet('heavy', 0);
        await walking.run(0.3);
        await walking.run(0.8, () => 1);
        expect(walking.hits).toEqual([]);
    });

    it('has whoever goes around it at its back for a while', async () => {
        const { monster, hero, run } = meet('heavy', 0);
        await run(0.1);
        let behind = 0;
        for (let tick = 0; tick < 240; tick++) {
            await run(1 / 60, (off) => (Math.abs(off) > 160 ? 0 : Math.sign(off) || 1));
            const { x, y } = hero.position;
            const off = wrap(
                Math.atan2(y - monster.position.y, x - monster.position.x) - monster.facing,
            );
            if (Math.abs(off) > Math.PI / 2) behind++;
        }
        expect(behind / 60).toBeGreaterThan(1.5);
    });

    it('hits whoever runs in circles forever', async () => {
        for (const away of [2, 3, 3.5]) {
            const { hits, run } = meet('heavy', 0, away);
            await run(30, () => 1);
            expect(hits.length, `${away} m away`).toBeGreaterThan(0);
        }
    });

    it('answers whoever stays at its back with a blow all around, but not at once', async () => {
        const stayBehind = (off: number) => (Math.abs(off) > 160 ? 0 : Math.sign(off) || 1);
        const { hits, used, run } = meet('round', 180, 2);
        await run(0.3, stayBehind);
        expect(used.has('sweep')).toBe(false);
        await run(3, stayBehind);
        expect(hits).toEqual(['sweep']);
        // Whoever only got there once is turned to, and nobody in front of it ever sees that.
        for (const degrees of [0, 180]) {
            const standing = meet('round', degrees, 2);
            await standing.run(10);
            expect([...standing.used]).toEqual(['smash']);
        }
    });

    it('stops turning at once if it is stunned', async () => {
        const { monster, run } = meet('heavy', 170);
        await run(0.4);
        expect(Math.abs(monster.turnRate ?? 0)).toBeGreaterThan(1);
        monster.buffs = { stunned: { stacks: 1, ticksLeft: 60, source: 0 } };
        await run(1 / 60);
        const { facing } = monster;
        await run(0.3);
        expect(monster.facing).toBe(facing);
    });
});
