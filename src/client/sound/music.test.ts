import { expect, it, vi } from 'vitest';
import { content } from '../../content/gameContent.ts';
import type { SimEvent } from '../../sim/events.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { createTimeline } from '../timeline.ts';
import { createMusic } from './music.ts';
import type { Note } from './songs/song.ts';
import { lastSale } from './songs/lastSale.ts';

const played: Note[] = [];
vi.mock('./synthesiser.ts', () => ({
    createSynthesiser: () => ({ play: (note: Note) => played.push(note) }),
}));

/** A client at 60 frames per second hears her die on this tick, with a snapshot every other tick. */
function hearDeathAt(deathTick: number, framesPerTick = 1): Note[] {
    played.length = 0;
    const world = createWorld(1);
    const diva = spawnActor(world, content, 'fountainDiva', { x: 0, y: 0 });
    diva.buffs = { divaAwake: { stacks: 1, source: diva.id, ticksLeft: 0 } };
    const death: SimEvent = {
        ...{ type: 'death', actor: diva.id, kind: 'fountainDiva', position: { x: 0, y: 0 } },
    };
    const timeline = createTimeline();
    let currentTime = 0;
    const out = {
        context: {
            get currentTime() {
                return currentTime;
            },
        },
    } as unknown as AudioNode;
    const music = createMusic(content, () => out);
    for (let tick = 0; tick < deathTick + 60; tick++) {
        if (tick % 2 === 0) {
            const isNews = tick >= deathTick && tick - 2 < deathTick;
            timeline.add(
                tick,
                tick >= deathTick ? [] : [structuredClone(diva)],
                isNews ? [{ tick: deathTick, event: death }] : [],
            );
        }
        for (let frame = 0; frame < framesPerTick; frame++) {
            const time = timeline.advance(1 / framesPerTick);
            music.update(
                timeline.actorsAt(time),
                timeline.takeEvents(time).map(({ event }) => event),
                time / 60,
            );
            currentTime += 1 / framesPerTick / 60;
        }
    }
    return [...played];
}

it('ends her song with its last chord, as clients see her die', () => {
    const heard = [600, 601, 602, 603].flatMap((tick) =>
        [1, 2].map((frames) => {
            const notes = hearDeathAt(tick, frames);
            expect(notes.length).toBeGreaterThan(20);
            return notes.some((note) => lastSale.end.includes(note));
        }),
    );
    expect(heard).toEqual(heard.map(() => true));
});
