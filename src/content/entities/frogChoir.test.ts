import { expect, it } from 'vitest';
import { strictHost } from '../../../tests/support/host.ts';
import { getFrogNote } from '../../client/sound/frogNote.ts';
import type { EntityDef } from '../../sim/entities.ts';
import { spawnEntity } from '../../sim/entities.ts';
import { createSimulation } from '../../sim/simulation.ts';
import type { Vec2 } from '../../sim/world.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { FROG_TUNES } from '../frogTunes.ts';
import { content } from '../gameContent.ts';
import { frogChoir } from './frogChoir.ts';

const frogs: Readonly<Record<string, EntityDef>> = frogChoir;
const choir = (content.room.entities ?? []).filter(({ kind }) => kind in frogs);
const [first, last] = [choir[0]?.position, choir.at(-1)?.position];
if (!first || !last) throw new Error('Nobody is there');
/** Along the raft, in front of them. */
const lane = first.y + 1.6;

/** Who sings to someone who walks this way, and what, once this many rifts have closed. */
async function walk(from: Vec2, stops: readonly Vec2[], riftsClosed = 0) {
    const world = createWorld();
    for (const frog of choir) spawnEntity(world, frog);
    const simulation = createSimulation(content, world, strictHost);
    const walker = spawnActor(world, content, 'player', from);
    const sung: { kind: string; note: number }[] = [];
    for (const stop of stops)
        for (let tick = 0; tick < 400; tick++) {
            const [x, y] = [stop.x - walker.position.x, stop.y - walker.position.y];
            const distance = Math.hypot(x, y);
            if (distance < 0.2) break;
            const input = { move: { x: x / distance, y: y / distance }, aim: stop };
            for (const event of await simulation.step(new Map([[walker.id, input]]))) {
                const model = event.type === 'use' && frogs[event.kind]?.model;
                if (!model || model.name !== 'frog') continue;
                const note = getFrogNote(model, riftsClosed, walker.velocity);
                sung.push({ kind: event.kind, note });
            }
        }
    return sung;
}

it.each(FROG_TUNES.map(({ name }, index) => [name, index] as const))(
    'sings %s to someone who runs past everyone and back',
    async (_name, index) => {
        const start = { x: first.x - 1, y: lane };
        // As far as the raft goes, which is right below the last one.
        const sung = await walk(start, [{ x: last.x, y: lane }, start], index);
        const { there, back } = FROG_TUNES[index]!;
        expect(sung.map(({ note }) => note)).toEqual([...there, ...back]);
        // And from the beginning, once they know them all.
        const again = await walk(start, [{ x: last.x, y: lane }], index + FROG_TUNES.length);
        expect(again.map(({ note }) => note)).toEqual(there);
    },
);

it('greets whoever comes over the bridge with the bass alone, once', async () => {
    const bridge = { x: first.x - 1.6, y: first.y - 3.4 };
    const sung = await walk(bridge, [{ x: bridge.x, y: lane }]);
    expect(sung).toEqual([{ kind: 'frogBass', note: 0 }]);
});
