// Measures who gets away from the attacks of monsters by walking: whether someone is hit who walks to the side from a
// moment on, at several distances.
// Usage: node --no-warnings scripts/measureSidesteps.ts [--at 2,4,8] [--step <seconds that they walk for, default all the time>]
//
// For each attack and distance, it prints how many hits land on someone who stands still, and then on someone who begins to
// walk as the attack begins, halfway to where it lands, and 0.2 s before. A dash means that it doesn't even hit someone who stands.
import { setImmediate } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { content as game } from '../src/content/gameContent.ts';
import { TICK_RATE } from '../src/sim/config.ts';
import type { Content } from '../src/sim/content.ts';
import { getActorDefOfKind, getSkillDef } from '../src/sim/content.ts';
import type { Host } from '../src/sim/simulation.ts';
import { createSimulation } from '../src/sim/simulation.ts';
import { createWorld, spawnActor } from '../src/sim/world.ts';

const { values } = parseArgs({
    options: { at: { type: 'string', default: '2,4,8' }, step: { type: 'string' } },
});
const DISTANCES = values.at.split(',').map(Number);
const WALKS_FOR = Number(values.step ?? Infinity);
/** The last moment at which a step should still help, in seconds before it lands. */
const LAST_MOMENT = 0.2;
const SECONDS = 3;

/** One attack of each sort, and who uses it. */
const ATTACKS = [
    ['a smash', 'brute', 'smash'],
    ['a smash, narrower', 'floorModel', 'unfold'],
    ['spines in a row', 'quillRat', 'quillShot'],
    ['a fan of spines', 'flurryRat', 'quillVolley'],
    ['a lob at a spot', 'spitter', 'spit'],
    ['a charge with a warning', 'stray', 'checkout'],
    ['a charge and a bite', 'runt', 'charge'],
    ['a claw', 'grunt', 'claw'],
] as const;

const host: Host = {
    settle: () => setImmediate(),
    onError(error) {
        throw error;
    },
    onDisagreement() {},
};
// In an open field, with nobody else.
const content: Content = { ...game, room: { width: 60, height: 60 } };

/** How many hits land on someone this far away who walks to the side from that second on. */
async function countHits(kind: string, skill: string, distance: number, walksAt: number) {
    const world = createWorld(1);
    world.auction = 'off';
    const simulation = createSimulation(content, world, host);
    const hero = spawnActor(world, content, 'hexdealer', { x: distance, y: 0 }, { body: 'human' });
    const monster = spawnActor(world, content, kind, { x: 0, y: 0 });
    monster.facing = 0;
    const slot = getActorDefOfKind(content, kind).skills.indexOf(skill);
    // A charge that hurts nobody by itself goes on until the bite.
    const attack = getSkillDef(content, skill);
    const hasBite = attack.carries !== undefined && !('dealsInAll' in attack);
    let hasBitten = false;
    let hits = 0;
    for (let tick = 0; tick < SECONDS * TICK_RATE; tick++) {
        const since = tick / TICK_RATE - walksAt;
        const isWalking = since > -1e-6 && since < WALKS_FOR;
        const isBiting: boolean = hasBite && tick > 0 && !monster.action && !hasBitten;
        hasBitten ||= isBiting;
        const use = tick === 0 ? { skill: slot } : isBiting ? { skill: 0 } : {};
        const still = { x: 0, y: 0 };
        const inputs = new Map([
            [hero.id, { move: { x: 0, y: isWalking ? 1 : 0 }, aim: { ...monster.position } }],
            [monster.id, { move: still, aim: { ...hero.position }, ...use }],
        ]);
        for (const event of await simulation.step(inputs))
            // Without the bleeding that they leave.
            if (event.type === 'hit' && event.source === monster.id && !event.cause) hits++;
        hero.health = 1000;
    }
    return hits;
}

const starts = ['stands', 'at the start', 'halfway', 'last moment'];
console.log(
    `${'hits of'.padEnd(26)}${'at'.padEnd(6)}${starts.map((one) => one.padStart(14)).join('')}`,
);
for (const [name, kind, skill] of ATTACKS)
    for (const distance of DISTANCES) {
        const { windup } = getSkillDef(content, skill);
        const moments = [Infinity, 0, windup / 2, Math.max(0, windup - LAST_MOMENT)];
        const hits: number[] = [];
        for (const at of moments) hits.push(await countHits(kind, skill, distance, at));
        const shown = hits.map((count) => (hits[0] === 0 ? '-' : `${count}`));
        console.log(
            `${name.padEnd(26)}${`${distance} m`.padEnd(6)}${shown.map((one) => one.padStart(14)).join('')}`,
        );
    }
