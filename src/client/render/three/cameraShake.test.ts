import { describe, expect, it } from 'vitest';
import { addShock, calmDown } from './cameraShake.ts';

const FRAME = 1 / 60;
/** The most that so many shocks of a strength shake the camera, evenly within some seconds. */
function findPeak(count: number, amount: number, seconds: number): number {
    let [shaken, peak, done] = [0, 0, 0];
    for (let at = 0; done < count; at += FRAME) {
        shaken = calmDown(shaken, FRAME);
        for (; done < count && (done * seconds) / count <= at; done++)
            shaken = addShock(shaken, amount);
        peak = Math.max(peak, shaken);
    }
    return peak;
}

describe('the shake of the camera', () => {
    it('is as strong as a shock on its own, however strong that is', () => {
        for (const amount of [0.035, 0.12, 0.3, 0.5, 0.6, 0.85])
            expect(addShock(0, amount)).toBe(amount);
    });

    it('adds up what an ordinary fight has', () => {
        expect(addShock(0.2, 0.12)).toBeCloseTo(0.32);
        expect(findPeak(5, 0.035, 0.3)).toBeLessThan(0.15);
    });

    it('levels off for a crowd, below the strongest shocks', () => {
        const [few, many, most] = [5, 30, 200].map((count) => findPeak(count, 0.28, 0.3)) as [
            number,
            number,
            number,
        ];
        expect(few).toBeLessThan(many);
        expect(many).toBeLessThanOrEqual(most);
        expect(most).toBeLessThanOrEqual(0.7);
    });

    it('never makes less of what shakes already', () => {
        expect(addShock(0.85, 0.3)).toBe(0.85);
        expect(addShock(0.6, 0.035)).toBeGreaterThan(0.6);
    });
});
