// Measures how monsters who turn slowly do against someone who moves around them, for a minute each, alone and with nobody
// waiting for a turn.
// Usage: node --no-warnings scripts/measureCircling.ts [--kinds brute,floorModel] [--at 2,3] [--seconds 60]
//
// Someone stands still, runs around in one direction, goes back and forth in front, or keeps to its back, with their weapon
// going all the time or not, at each distance.
// For each, it prints how many attacks begin and how many of them hit in a minute, and the share of the time that they are at
// its back, more than a right angle from where it faces.
import { setImmediate } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { content as game } from '../src/content/gameContent.ts';
import { TICK_RATE } from '../src/sim/config.ts';
import type { Content } from '../src/sim/content.ts';
import { getActorDefOfKind } from '../src/sim/content.ts';
import type { Host } from '../src/sim/simulation.ts';
import { createSimulation } from '../src/sim/simulation.ts';
import type { Actor, Vec2 } from '../src/sim/world.ts';
import { createWorld, spawnActor } from '../src/sim/world.ts';

const { values } = parseArgs({
    options: {
        kinds: { type: 'string', default: 'brute,floorModel,steamerTrunk,stray,grunt' },
        at: { type: 'string', default: '2,3' },
        seconds: { type: 'string', default: '60' },
    },
});
const TICKS = Number(values.seconds) * TICK_RATE;
/** How far to either side whoever goes back and forth gets, in radians. */
const SIDE = 0.9;

const host: Host = {
    settle: () => setImmediate(),
    onError(error) {
        throw error;
    },
    onDisagreement() {},
};
const content: Content = { ...game, room: { width: 80, height: 80 } };
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** Which way around the monster someone wants to go now, 1 or -1, or 0 to stay. `off` is how far they are from its front. */
type Choose = (off: number, before: number) => number;
interface Way {
    choose: Choose;
    attacks?: true;
}
const keepBehind: Choose = (off) => (Math.abs(off) > Math.PI - 0.3 ? 0 : Math.sign(off) || 1);
const WAYS: Record<string, Way> = {
    stands: { choose: () => 0 },
    circles: { choose: () => 1 },
    'back and forth': {
        choose: (off, before) => (off > SIDE ? -1 : off < -SIDE ? 1 : before || 1),
    },
    'at its back': { choose: keepBehind },
    'hits its back': { choose: keepBehind, attacks: true },
};

async function fight(kind: string, distance: number, { choose, attacks }: Way) {
    const world = createWorld(1);
    world.auction = 'off';
    const simulation = createSimulation(content, world, host);
    const hero = spawnActor(world, content, 'dancer', { x: distance, y: 0 }, { body: 'human' });
    const monster = spawnActor(world, content, kind, { x: 0, y: 0 });
    const [begun, landed] = [new Set<number>(), new Set<number>()];
    let [way, behind, action] = [0, 0, monster.action];
    for (let tick = 0; tick < TICKS; tick++) {
        const { x, y } = hero.position;
        const [dx, dy] = [x - monster.position.x, y - monster.position.y];
        const [away, at] = [Math.hypot(dx, dy), Math.atan2(dy, dx)];
        const off = wrap(at - monster.facing);
        if (Math.abs(off) > Math.PI / 2) behind++;
        way = choose(off, way);
        const inward = Math.max(-1, Math.min(1, (away - distance) * 2));
        const move: Vec2 = {
            x: -Math.sin(at) * way - Math.cos(at) * inward,
            y: Math.cos(at) * way - Math.sin(at) * inward,
        };
        const long = Math.max(1, Math.hypot(move.x, move.y));
        const input = {
            ...{ move: { x: move.x / long, y: move.y / long }, aim: monster.position },
            ...(attacks && { skill: 0 }),
        };
        const events = await simulation.step(new Map([[hero.id, input]]));
        if (monster.action && monster.action !== action) begun.add(tick);
        action = monster.action;
        for (const event of events)
            if (event.type === 'hit' && event.source === monster.id && !event.cause)
                landed.add(Math.max(...begun));
        restore(hero);
        restore(monster);
    }
    const minutes = TICKS / TICK_RATE / 60;
    return { begun: begun.size / minutes, landed: landed.size / minutes, behind: behind / TICKS };
}
function restore(actor: Actor): void {
    actor.health = 1000;
    actor.buffs = {};
}

const names = Object.keys(WAYS);
console.log(
    `${'a minute: hits of attacks'.padEnd(28)}${names.map((one) => one.padStart(22)).join('')}`,
);
for (const kind of values.kinds.split(','))
    for (const distance of values.at.split(',').map(Number)) {
        const cells: string[] = [];
        for (const name of names) {
            const { begun, landed, behind } = await fight(kind, distance, WAYS[name]!);
            cells.push(
                `${landed.toFixed(0)} of ${begun.toFixed(0)}, ${(behind * 100).toFixed(0)}% behind`,
            );
        }
        const { name = kind } = getActorDefOfKind(content, kind);
        console.log(
            `${`${name}, ${distance} m`.padEnd(28)}${cells.map((one) => one.padStart(22)).join('')}`,
        );
    }
