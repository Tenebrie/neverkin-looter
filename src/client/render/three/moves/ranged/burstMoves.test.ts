import { expect, it } from 'vitest';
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
