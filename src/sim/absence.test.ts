import { expect, it } from 'vitest';
import { content } from '../content/gameContent.ts';
import { strictHost } from '../../tests/support/host.ts';
import { getMaxHealth } from './actorStats.ts';
import { createSimulation } from './simulation.ts';
import type { Actor } from './world.ts';
import { createWorld, spawnActor } from './world.ts';

function leaveAndReturn(change: (actor: Actor) => void): Actor {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const actor = spawnActor(world, content, 'sentinel', { x: 0, y: 0 });
    change(actor);
    const absence = simulation.removeActor(actor.id);
    if (!absence) throw new Error('Nobody left');
    const back = spawnActor(world, content, 'sentinel', { x: 0, y: 0 });
    simulation.resume(back, absence);
    return back;
}

it('brings nobody back with a fresh barrier or fresh resistances', () => {
    const barrier = { left: 3, since: 10 };
    const ablation = { cold: { lost: 5, since: 10 } };
    const back = leaveAndReturn((actor) => Object.assign(actor, { barrier, ablation, health: 7 }));
    expect(back).toMatchObject({ barrier, ablation, health: 7 });
});

it('brings back those who left dead with all the health that their level gives', () => {
    const back = leaveAndReturn((actor) => Object.assign(actor, { health: 0, experience: 5000 }));
    expect(back.health).toBe(getMaxHealth(content, back));
    expect(back.health).toBeGreaterThan(0);
});
