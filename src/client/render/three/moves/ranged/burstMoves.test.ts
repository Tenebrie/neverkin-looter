import { expect, it } from 'vitest';
import { getClip } from '../allMoves.ts';
import { sampleTrack } from '../moveCurves.ts';
import { createMover, STANCE } from '../mover.ts';

/** When the shots leave, which skills time theirs by. */
const SHOTS = [0, 0.2, 0.4];
const LASTS = { windup: 0.12, recovery: 0.32 };
const STEP = 0.001;

it('has a handgun down again for each shot of a burst, and kicks higher after each', () => {
    const mover = createMover();
    mover.hold({ main: 'handgun' });
    const frames: { at: number; pitch: number }[] = [];
    for (let at = -1; at < 1; at += STEP / (at < 0 ? LASTS.windup : LASTS.recovery)) {
        const { rightPitch } = mover.update({ name: 'burst', progress: at, lasts: LASTS }, STEP, {
            ...STANCE,
        });
        frames.push({ at, pitch: rightPitch });
    }
    const getHighest = (from: number, to: number) =>
        Math.max(...frames.filter(({ at }) => at >= from && at < to).map(({ pitch }) => pitch));
    const kicks = SHOTS.map((shot, index) => getHighest(shot, SHOTS[index + 1] ?? 1));
    for (const [index, shot] of SHOTS.entries()) {
        const pitch = frames.find(({ at }) => at >= shot)?.pitch ?? NaN;
        expect(Math.abs(pitch), `at ${shot}`).toBeLessThan(0.15);
        expect(kicks[index], `after ${shot}`).toBeGreaterThan((kicks[index - 1] ?? 0.2) + 0.1);
    }
});

it.each(['wideShot', 'wideShotBack'] as const)(
    'a %s with a handgun shoots its way across',
    (name) => {
        const { yaw, pitch } = getClip(name, 'handgun')?.tracks ?? {};
        if (!yaw || !pitch) throw new Error('Not done');
        const read = (track: typeof yaw, at: number) => sampleTrack(track, at, LASTS);
        const shots = [0, 0.16, 0.32];
        const aims = shots.map((at) => read(yaw, at));
        for (const [index, at] of shots.entries()) {
            expect(Math.abs(read(pitch, at))).toBeLessThan(0.1);
            expect(read(pitch, at + 0.05)).toBeGreaterThan(0.35);
            if (index > 0)
                expect(Math.abs((aims[index] ?? 0) - (aims[index - 1] ?? 0))).toBeGreaterThan(0.3);
        }
    },
);
