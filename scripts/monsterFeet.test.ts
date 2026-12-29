import { resolve } from 'node:path';
import * as THREE from 'three/webgpu';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import type { ActorDef } from '../src/sim/content.ts';
import { content } from '../src/content/gameContent.ts';
import { measureTreads, ON_GROUND, SLIDES } from './motionNumbers.ts';
import type { Game } from './motionRecorder.ts';
import { findBody, loadGame, record } from './motionRecorder.ts';
import { getScript } from './motionScripts.ts';

// Whether monsters stand on the ground where they put their feet, and none of them sinks into it.

const STEP = 1 / 120;
const LASTS = { windup: 0.4, recovery: 0.4 };

/** What touches the floor and may slide over it, by the name of the monster's model and of the bone, each with the reason. */
const MAY_SLIDE: Record<string, Record<string, string>> = {
    browser: { stand: 'a shop dummy without legs, which scrapes along on the plate of its stand' },
    fountainDiva: { gown: 'a gown on many hands that are too close to each other to follow one' },
    rimeling: {
        column: 'a wave, which has no feet',
        splash: 'the foam around that',
    },
    unhugged: { hem: 'its heavy bottom, which it drags along between its feet' },
    steamerTrunk: {
        frontRightArm: 'the arm of a flipper that stands still, on its way down with the trunk',
        frontLeftArm: 'the same on its other side',
        hindRightArm: 'the same at its back',
        hindLeftArm: 'the same at its back',
    },
    dockworker: { hook: 'his cargo hook, which swings down as far as the floor' },
};
/** How many frames the last centimetre to the ground takes at most. */
const LANDS = 2;
/** How far something may be in the floor, in metres. */
const DEEP = 0.015;

const actors = content.actors as Record<string, ActorDef>;
const MONSTERS = Object.entries(actors)
    .filter(([, { team, model, moveSpeed }]) => team === 'monsters' && model && moveSpeed > 0)
    .map(([kind]) => kind);

let game: Game;
beforeAll(async () => {
    game = await loadGame(resolve(import.meta.dirname, '..'));
});

/** Each begins its stride somewhere else, but always the same in here. */
beforeEach(() => {
    let state = 1;
    vi.spyOn(Math, 'random').mockImplementation(() => {
        state = (state * 16807) % 2147483647;
        return state / 2147483647;
    });
});
afterEach(() => vi.restoreAllMocks());

it.each(MONSTERS)('keeps the feet of a %s where they stand', (kind) => {
    const { model, speed } = findBody(game, kind);
    const allowed = MAY_SLIDE[model.name] ?? {};
    for (const way of ['run', 'aside', 'circle']) {
        const script = getScript(way, speed, LASTS);
        const { feet } = record(THREE, game, { name: kind }, script, STEP);
        for (const [name, treads] of feet) {
            const label = `${kind}, ${way}, ${name}`;
            expect(measureTreads(treads, STEP).deep, label).toBeLessThan(DEEP);
            if (Object.keys(allowed).some((bone) => name.endsWith(` ${bone}`))) continue;
            // Once it is down, and until it leaves.
            const standing = treads.filter((_, frame) =>
                treads
                    .slice(Math.max(0, frame - LANDS), frame + 2)
                    .every(({ low, before }) => Math.max(low, before) < ON_GROUND),
            );
            const sliding = standing.filter(({ slid }) => slid / STEP > SLIDES);
            expect(sliding.length / Math.max(1, standing.length), label).toBeLessThan(0.05);
        }
    }
});

it('names no exception that nobody needs any more', () => {
    const names = new Set(MONSTERS.map((kind) => findBody(game, kind).model.name));
    for (const name of Object.keys(MAY_SLIDE)) expect([...names]).toContain(name);
});
