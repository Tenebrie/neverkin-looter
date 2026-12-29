import type { PropDef } from '../sim/api.ts';
import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { createGround } from '../sim/ground.ts';
import { createRng, getNextFloat } from '../sim/rng.ts';
import { createSimulation } from '../sim/simulation.ts';
import type { Vec2 } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { content } from './gameContent.ts';
import { rift } from './riftContent.ts';

const SEEDS = 60;
const LONGEST_SECONDS = 15;

/** Puts someone right beside a random thing in a rift and a monster on its other side, until it hurts them. */
async function hide(kind: string, asked: string, seed: number) {
    const world = createWorld(seed);
    world.auction = 'off';
    const simulation = createSimulation(content, world, strictHost);
    const plan = rift.generate(createRng(seed), 1, 6, { seen: [], asked });
    world.rift = { dungeon: plan.dungeon, props: plan.props, openedAt: 0 };
    const ground = createGround(content, world);
    const rng = createRng(seed);
    const things = plan.props.filter(
        ({ kind: prop }) =>
            (content.props as Readonly<Record<string, PropDef>>)[prop]?.solid !== undefined,
    );
    const isFree = (spot: Vec2) => {
        const { x, y } = ground.findSpot(spot, 0.6);
        return ground.isOpen(spot) && Math.hypot(x - spot.x, y - spot.y) < 0.3;
    };
    for (let tried = 0; tried < 200; tried++) {
        const thing = things[Math.floor(getNextFloat(rng) * things.length)];
        if (!thing) break;
        const angle = getNextFloat(rng) * Math.PI * 2;
        const at = (distance: number): Vec2 => ({
            x: thing.position.x + Math.cos(angle) * distance,
            y: thing.position.y + Math.sin(angle) * distance,
        });
        const near = [0.9, 1.2, 1.5, 1.8, 2.1, 2.4].map(at).find(isFree);
        const from = at(-5);
        if (!near || !isFree(from) || !ground.route(from, near, 0.5)) continue;
        const hero = spawnActor(world, content, 'warden', near);
        hero.health = 1e7;
        const monster = spawnActor(world, content, kind, from);
        for (let tick = 0; tick < LONGEST_SECONDS * 60; tick++) {
            await simulation.step(new Map([[hero.id, { move: { x: 0, y: 0 }, aim: from }]]));
            if (hero.health < 1e7) return undefined;
        }
        return { seed, thing: thing.kind, near, from, stoppedAt: { ...monster.position } };
    }
    return undefined;
}

const PLACES = ['drownedHarbour', 'wetfield', 'longWaltz'];
it.each(PLACES.flatMap((place) => ['grunt', 'spitter', 'brute'].map((kind) => ({ place, kind }))))(
    'a $kind in $place finds whoever stands behind something',
    async ({ kind, place }) => {
        const safe = [];
        for (let seed = 1; seed <= SEEDS; seed++) safe.push(await hide(kind, place, seed));
        expect(safe.filter((one) => one !== undefined)).toEqual([]);
    },
);
