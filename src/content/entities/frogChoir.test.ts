import { expect, it } from 'vitest';
import { strictHost } from '../../../tests/support/host.ts';
import type { EntityDef } from '../../sim/entities.ts';
import { spawnEntity } from '../../sim/entities.ts';
import type { SimEvent } from '../../sim/events.ts';
import { createSimulation } from '../../sim/simulation.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { content } from '../gameContent.ts';
import { frogChoir } from './frogChoir.ts';

const frogs: Readonly<Record<string, EntityDef>> = frogChoir;
const choir = (content.room.entities ?? []).filter(({ kind }) => kind in frogs);

it('sings a scale, each frog once, to someone who runs past them', async () => {
    const world = createWorld();
    for (const frog of choir) spawnEntity(world, frog);
    const simulation = createSimulation(content, world, strictHost);
    const [first, last] = [choir[0]?.position, choir.at(-1)?.position];
    if (!first || !last) throw new Error('Nobody is there');
    const runner = spawnActor(world, content, 'player', { x: first.x - 1, y: first.y + 1.3 });
    const events: SimEvent[] = [];
    while (runner.position.x < last.x) {
        const input = { move: { x: 1, y: 0 }, aim: last };
        events.push(...(await simulation.step(new Map([[runner.id, input]]))));
    }
    const sung = events.flatMap((event) => {
        const model = event.type === 'use' && frogs[event.kind]?.model;
        return model && model.name === 'frog' ? [model.note] : [];
    });
    expect(sung).toEqual([0, 2, 4, 7, 9, 12, 14, 16]);
});
