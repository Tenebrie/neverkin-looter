import { expect, it } from 'vitest';
import type { ItemDrop } from '../sim/loot.ts';
import type { Actor } from '../sim/world.ts';
import { createTimeline } from './timeline.ts';

const at = (id: number) => ({ id, position: { x: id, y: 0 }, facing: 0, action: null }) as Actor;

it('shows at once what changes while the world is paused, also on a shaky connection', () => {
    const timeline = createTimeline();
    // They come in bunches, so it stays far enough behind to have several of them waiting.
    for (let tick = 8; tick <= 400; tick += 8) {
        for (const early of [6, 4, 2, 0]) timeline.add(tick - early, [at(1)], []);
        for (let frame = 0; frame < 8; frame++) timeline.advance(1);
    }
    expect(timeline.delay).toBeGreaterThan(4);
    // The world stands still just after a bunch has come, and so does the time that is shown.
    for (const tick of [402, 404, 406, 408]) timeline.add(tick, [at(1)], []);
    timeline.advance(0);
    timeline.add(408, [at(1), at(2)], []);
    expect(timeline.actorsAt(timeline.advance(0)).map(({ id }) => id)).toEqual([1, 2]);
    timeline.add(408, [at(2)], []);
    expect(timeline.actorsAt(timeline.advance(0)).map(({ id }) => id)).toEqual([2]);

    // It goes on from there.
    timeline.add(410, [at(2), at(3)], []);
    timeline.advance(20);
    expect(timeline.actorsAt(timeline.advance(20)).map(({ id }) => id)).toEqual([2, 3]);
});

it('shows what lies on the ground no sooner than who dropped it is seen to', () => {
    const timeline = createTimeline();
    const drop = { id: 9, droppedAt: 40 } as ItemDrop;
    for (let tick = 2; tick <= 60; tick += 2) {
        const drops = tick >= 40 ? [drop] : [];
        timeline.add(tick, [at(1)], [], { plainEntities: [], ties: [], drops });
        for (let frame = 0; frame < 2; frame++) {
            const time = timeline.advance(1);
            expect([time >= 40, timeline.scene.drops.length]).toEqual([
                time >= 40,
                Number(time >= 40),
            ]);
        }
    }
    expect(timeline.scene.drops).toEqual([drop]);
});

it('winds an attack back that was set back, a little in every frame, and has it right again soon', () => {
    const timeline = createTimeline();
    const windUp = (elapsed: number) =>
        ({
            ...at(1),
            action: { skill: 'smash', elapsed, executed: false, aim: { x: 0, y: 0 } },
        }) as Actor;
    const seen: { shown: number; real: number }[] = [];
    // At tick 40, it goes back by 15.
    const getReal = (tick: number) => (tick < 40 ? tick : tick - 15);
    for (let tick = 2; tick <= 80; tick += 2) {
        timeline.add(tick, [windUp(getReal(tick))], []);
        for (let frame = 0; frame < 2; frame++) {
            const time = timeline.advance(1);
            const shown = timeline.actorsAt(time)[0]?.action?.elapsed;
            if (shown !== undefined) seen.push({ shown, real: getReal(time) });
        }
    }
    const steps = seen.slice(1).map(({ shown }, index) => shown - (seen[index]?.shown ?? 0));
    expect(Math.min(...steps)).toBeLessThan(-1);
    expect(Math.min(...steps)).toBeGreaterThan(-8);
    const last = seen.at(-1);
    expect(last?.shown).toBeCloseTo(last?.real ?? 0, 1);
});
