import { expect, it } from 'vitest';
import type { Content } from '../sim/content.ts';
import { getActorDef } from '../sim/content.ts';
import { createGround } from '../sim/ground.ts';
import { moveActor } from '../sim/movement.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { createWalkToGoal, getEntityDestination } from './walkToGoal.ts';

const PORTAL = { x: 0, y: 0 };
const REACH = 1.4;
const content: Content = {
    room: { width: 40, height: 40 },
    actors: {
        walker: {
            team: 'players',
            radius: 0.5,
            moveSpeed: 8,
            acceleration: 120,
            maxHealth: 1,
            skills: [],
        },
    },
    entities: { portal: { reach: REACH, touch: (ctx) => ctx.enterRift() }, person: { solid: 0.4 } },
    skills: {},
};

it('does not lead a click on someone through an open portal beside a clear way', () => {
    const person = { id: 2, kind: 'person', position: { x: 8, y: 0 } };
    const plainEntities = [{ id: 1, kind: 'portal', position: PORTAL }, person];
    const ground = createGround(content, { rift: null, plainEntities });
    const player = spawnActor(createWorld(), content, 'walker', { x: -8, y: 0 });
    const def = getActorDef(content, player);
    const walk = createWalkToGoal(() => getEntityDestination(person, 4));
    walk.start('there');
    let closest = Infinity;
    for (let tick = 0; tick < 600; tick++) {
        const step = walk.step(player, ground, def.radius);
        if (step?.type !== 'walk') break;
        moveActor(player, step.move, def, ground);
        closest = Math.min(closest, Math.hypot(player.position.x, player.position.y));
    }
    // Any closer, and `touch` takes the player into the rift instead.
    expect(closest).toBeGreaterThan(REACH);
});
