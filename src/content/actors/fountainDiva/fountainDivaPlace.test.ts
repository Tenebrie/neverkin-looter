import { expect, it } from 'vitest';
import { strictHost } from '../../../../tests/support/host.ts';
import { content } from '../../gameContent.ts';
import { getMaxHealth } from '../../../sim/actorStats.ts';
import { createSimulation } from '../../../sim/simulation.ts';
import { createWorld, spawnActor } from '../../../sim/world.ts';

// Gives away the boss fight.
it('the diva keeps her place in the chorus while someone runs around her, and hears her loudspeakers', async () => {
    const world = createWorld(3);
    const simulation = createSimulation(content, world, strictHost);
    const hero = spawnActor(world, content, 'warden', { x: 0, y: 0 });
    simulation.interventions.openRift(hero, 1, { asked: 'wetfield' });
    const { boss } = world.rift ?? {};
    const diva = world.actors.find(({ id }) => id === boss?.id);
    if (!boss || !diva) throw new Error('Nobody there');
    world.actors = [hero, diva];
    hero.position = { x: boss.home.x - 2, y: boss.home.y };
    for (let tick = 0; tick < 45 * 60; tick++) {
        hero.health = 1e7;
        diva.health = getMaxHealth(content, diva) * 0.5;
        const angle = tick / 40;
        const move = {
            x: diva.position.x + Math.cos(angle) * 1.3 - hero.position.x,
            y: diva.position.y + Math.sin(angle) * 1.3 - hero.position.y,
        };
        const length = Math.max(1, Math.hypot(move.x, move.y));
        await simulation.step(
            new Map([
                [hero.id, { move: { x: move.x / length, y: move.y / length }, aim: diva.position }],
            ]),
        );
    }
    const standing = world.actors.filter(({ kind }) => kind === 'loudspeaker').length;
    const { x, y } = diva.position;
    expect({
        standing,
        missing: content.actors.fountainDiva.sings?.(diva, world.actors)?.without,
        isHome: Math.hypot(x - boss.home.x, y - boss.home.y) < 1,
    }).toEqual({ standing: 3, missing: [], isHome: true });
}, 60_000);
