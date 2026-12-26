import { describe, expect, it } from 'vitest';
import type { Hit } from './combat.ts';
import { createCombat } from './combat.ts';
import { TICK_RATE } from './config.ts';
import type { Content } from './content.ts';
import { createGroundSource } from './ground.ts';
import { createWorld, spawnActor } from './world.ts';

const body = { radius: 0.5, acceleration: 1, maxHealth: 1000, moveSpeed: 1, skills: [] };
const content: Content = {
    room: { width: 100, height: 100 },
    actors: { hero: { ...body, team: 'players' }, dummy: { ...body, team: 'monsters' } },
    skills: {},
};

function setup() {
    const world = createWorld();
    const combat = createCombat(content, world, { emit() {} }, createGroundSource(content));
    const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    const dummy = spawnActor(world, content, 'dummy', { x: 0, y: 0 });
    combat.addJudge(hero.id);
    /** The monster moves by one unit per second, so its position tells the time. */
    const run = (seconds: number) => {
        for (let i = 0; i < seconds * TICK_RATE; i++) {
            world.tick++;
            dummy.position = { x: world.tick / TICK_RATE, y: 0 };
            combat.endTick();
        }
    };
    /** How many seconds ago the monster was where the server thinks the player saw it. */
    const seenAfterClaiming = (secondsAgo: number) => {
        combat.see(hero.id, world.tick - secondsAgo * TICK_RATE);
        return world.tick / TICK_RATE - combat.positionOf(dummy, hero.id).x;
    };
    return { world, combat, hero, dummy, run, seenAfterClaiming };
}

describe('what a player saw', () => {
    it('counts for free within the usual delay, also between two ticks', () => {
        const { run, seenAfterClaiming } = setup();
        run(5);
        for (let i = 0; i < 100; i++) expect(seenAfterClaiming(0.905)).toBeCloseTo(0.905);
        expect(seenAfterClaiming(2)).toBeCloseTo(2);
    });

    it('can not be in the future', () => {
        const { run, seenAfterClaiming } = setup();
        run(5);
        expect(seenAfterClaiming(-3)).toBeCloseTo(0);
    });

    it('uses up trust when it jumps back, and is limited until trust returns', () => {
        const { run, seenAfterClaiming } = setup();
        run(5);
        const jumpBack = () => {
            seenAfterClaiming(0);
            return seenAfterClaiming(2);
        };
        expect(jumpBack()).toBeCloseTo(2);
        // Staying there costs nothing more.
        expect(seenAfterClaiming(2)).toBeCloseTo(2);
        expect(jumpBack()).toBeCloseTo(2);
        expect(jumpBack()).toBeCloseTo(1);
        run(6);
        expect(jumpBack()).toBeCloseTo(2);
    });
});

it('players decide whether they were hit until their trust runs out', () => {
    const { combat, hero, dummy } = setup();
    const area = { position: { x: 0, y: 0 }, facing: 0, range: 2, arc: Math.PI * 2 };
    const claims = [1, 2].map((hitId) => {
        let result: Hit | undefined;
        combat.attack({ source: dummy.id, target: hero, amount: 5, area }, (hit) => (result = hit));
        combat.judge(hero, { hitId, position: { x: 8, y: 0 } });
        return result?.landed;
    });
    expect(claims).toEqual([false, true]);
});
