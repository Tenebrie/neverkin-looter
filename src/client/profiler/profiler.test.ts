import { expect, it } from 'vitest';
import type { Profile } from './profiler.ts';
import { createProfiler } from './profiler.ts';

/** A profiler whose clock only goes on when told. */
function setup() {
    let clock = 0;
    const work = (ms: number) => {
        clock += ms;
    };
    let paint = () => {};
    const profiler = createProfiler({ now: () => clock, afterPaint: (then) => (paint = then) });
    const profiles: Profile[] = [];
    profiler.onProfile = (profile) => profiles.push(profile);
    profiler.isOn = true;
    /** Frames of 10 ms, for a second, and the one that has it say something. */
    const play = (run: (frame: number) => void, painting = 0) => {
        for (let frame = 0; frame <= 100; frame++) {
            const start = clock;
            profiler.frame(() => run(frame));
            work(painting);
            paint();
            clock = start + 10;
        }
    };
    return { profiler, work, play, profiles };
}

it('takes what is within a section away from it, and the rest is unaccounted', () => {
    const { profiler, work, play, profiles } = setup();
    play(() => {
        work(1);
        profiler.time('bodies', () => {
            work(2);
            profiler.time('cloth', () => work(0.5));
            profiler.time('cloth', () => work(0.5));
        });
    }, 3);
    expect(profiles).toHaveLength(1);
    const [{ cpu, interval, wait, gpu }] = profiles as [Profile];
    expect(interval.mean).toBeCloseTo(10);
    expect(cpu.bodies.mean).toBeCloseTo(2);
    expect(cpu.cloth.mean).toBeCloseTo(1);
    expect(cpu.unaccounted.mean).toBeCloseTo(1);
    expect(cpu.browser.mean).toBeCloseTo(3);
    // The 10 ms, without the 4 of the frame and the 3 of painting.
    expect(wait.mean).toBeCloseTo(3);
    expect(cpu.sound.mean).toBe(0);
    expect(gpu).toBeUndefined();
});

it('tells the worst frame apart from the average', () => {
    const { profiler, work, play, profiles } = setup();
    play((frame) => profiler.time('places', () => work(frame === 50 ? 8 : 1)));
    expect(profiles[0]?.cpu.places.worst).toBeCloseTo(8);
    expect(profiles[0]?.cpu.places.mean).toBeCloseTo(1.07);
});

it('goes on after an error', () => {
    const { profiler, work, play, profiles } = setup();
    const fail = () =>
        profiler.frame(() => {
            profiler.begin('hud');
            throw new Error('Oh no');
        });
    expect(fail).toThrow('Oh no');
    play(() => profiler.time('sound', () => work(1)));
    expect(profiles[0]?.cpu.sound.mean).toBeCloseTo(1, 1);
    expect(profiles[0]?.cpu.hud.mean).toBeCloseTo(0);
});

it('averages what the graphics card tells by the frames that it told of', () => {
    const { profiler, play, profiles } = setup();
    play((frame) => {
        // The two blurs of a glow.
        if (frame % 2 === 0)
            profiler.addGpuFrame([
                ['scene', 4],
                ['glow', 1],
                ['glow', 0.5],
            ]);
    });
    expect(profiles[0]?.gpu?.scene.mean).toBeCloseTo(4);
    expect(profiles[0]?.gpu?.glow.mean).toBeCloseTo(1.5);
});

it('only runs what it is given while it is off', () => {
    const { profiler, play, work, profiles } = setup();
    profiler.isOn = false;
    let runs = 0;
    play(() =>
        profiler.time('cloth', () => {
            runs++;
            work(1);
        }),
    );
    expect(runs).toBe(101);
    expect(profiles).toEqual([]);
});
