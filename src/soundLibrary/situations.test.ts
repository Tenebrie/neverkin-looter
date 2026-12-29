import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SWING_LEAD } from '../client/sound/soundTriggers.ts';
import type { Situation, Step } from './situations.ts';
import { createStepPlayer, planFight, planSituation, planTurns } from './situations.ts';
import type { LibraryCues } from './soundDraft.ts';

const plain = { candidates: ['a-1'], loudness: 0, pitch: 0, variation: 0, voices: 1 };
const cues: LibraryCues = {
    ...{ swing: plain, hit: plain, slam: plain, critical: plain, loot: plain },
    ...{ hoofHit: plain, hoofSlam: plain, bladeSwing: plain },
};
const list = (steps: readonly Step[] = []) =>
    steps.map(({ at, calls }) => `${at.toFixed(2)} ${calls.map(({ cue }) => cue).join(' ')}`);
const plan = (cue: string, situation: Situation) => list(planSituation(cues, cue, situation));
const landing = SWING_LEAD.toFixed(2);

describe('a strike', () => {
    it('is heard with its swing, and by what the cell borrows', () => {
        expect(plan('hoofSlam', 'once')).toEqual(['0.00 swing', `${landing} hoofSlam`]);
        expect(plan('bladeSwing', 'once')).toEqual(['0.00 bladeSwing', `${landing} hit`]);
        expect(plan('bluntHit', 'once')).toEqual(['0.00 swing', `${landing} hoofHit`]);
        expect(plan('hoofSlam', 'miss')).toEqual(['0.00 swing']);
    });

    it('is critical as in the game, where something heavy stays heavy', () => {
        expect(plan('hoofHit', 'critical')[1]).toBe(`${landing} critical`);
        expect(plan('hoofSlam', 'critical')[1]).toBe(`${landing} critical hoofSlam`);
    });

    it('ends a combo with a slam', () => {
        const landings = plan('hoofHit', 'combo').filter((_, index) => index % 2 === 1);
        expect(landings.map((one) => one.split(' ')[1])).toEqual([
            'hoofHit',
            'hoofHit',
            'hoofSlam',
        ]);
    });

    it('swings before each of the 24 hits of a flurry, and hits everyone at once in a crowd', () => {
        const flurry = planSituation(cues, 'hoofHit', 'flurry') ?? [];
        expect(flurry).toHaveLength(48);
        const heard = flurry.map(({ calls }) => calls.map(({ cue }) => cue).join(' '));
        expect(heard.slice(0, 4)).toEqual(['swing', 'hoofHit', 'swing', 'hoofHit']);
        const times = flurry.map(({ at }) => at);
        expect(times).toEqual(times.toSorted((a, b) => a - b));
        const [swing, crowd] = planSituation(cues, 'hoofHit', 'crowd') ?? [];
        expect([swing?.calls.length, crowd?.calls.length]).toEqual([1, 8]);
    });
});

it('hears anything else by itself, and not in what only strikes have', () => {
    expect(plan('loot', 'once')).toEqual(['0.00 loot']);
    expect(plan('loot', 'flurry')).toHaveLength(24);
    for (const situation of ['miss', 'combo', 'critical'] as const)
        expect(planSituation(cues, 'loot', situation)).toBeUndefined();
});

it('fights with friends, without what is listened to', () => {
    const steps = planFight(cues, new Set(['hit']));
    const calls = steps.flatMap((step) => step.calls);
    expect(new Set(calls.map(({ importance }) => importance))).toEqual(new Set(['friend']));
    const heard = new Set(calls.map(({ cue }) => cue));
    expect(heard).toContain('swing');
    expect(heard).not.toContain('hit');
});

describe('playing', () => {
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());
    const step = (at: number, cue: string): Step => ({
        at,
        calls: [{ cue, importance: 'own', fade: 0, pan: 0 }],
    });

    it('goes in time, and stops for the next', () => {
        const heard: (string | undefined)[] = [];
        const player = createStepPlayer(([call]) => void heard.push(call?.cue));
        player.start([step(0, 'a'), step(0.1, 'b'), step(0.5, 'c')]);
        expect(heard).toEqual(['a']);
        vi.advanceTimersByTime(200);
        player.start([step(0, 'd')]);
        vi.advanceTimersByTime(1000);
        expect(heard).toEqual(['a', 'b', 'd']);
    });

    it('repeats until it is stopped', () => {
        const heard: (string | undefined)[] = [];
        const player = createStepPlayer(([call]) => void heard.push(call?.cue));
        player.repeat(() => [step(0, 'a'), step(0.5, 'b')], 1);
        vi.advanceTimersByTime(1600);
        expect(heard).toEqual(['a', 'b', 'a', 'b']);
        player.stop();
        vi.advanceTimersByTime(5000);
        expect(heard).toHaveLength(4);
    });
});

it('plays sounds to compare one after the other, and leaves out what can’t be played', () => {
    const seconds: Readonly<Record<string, number>> = { 'hit-used': 0.5, 'pile/hit-spare': 1 };
    const planned = planTurns(
        ['hit-used', 'hit-lost', 'pile/hit-spare'],
        (sound) => seconds[sound],
    );
    expect(planned).toEqual([
        { at: 0, calls: 'hit-used' },
        { at: 0.75, calls: 'pile/hit-spare' },
    ]);
});
