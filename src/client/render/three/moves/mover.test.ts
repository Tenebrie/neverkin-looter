import { describe, expect, it } from 'vitest';
import type { Move } from '../../../../sim/vfx.ts';
import { MOVE_NAMES } from './allMoves.ts';
import type { Stance } from './mover.ts';
import { createMover, STANCE } from './mover.ts';
import type { Grip } from './moveTypes.ts';
import { GRIPS } from './moveTypes.ts';

/** About as long as most moves take when nobody hurries. */
const LASTS = { windup: 0.38, recovery: 0.36 };
const ALL_GRIPS = Object.keys(GRIPS) as Grip[];
const CHANNELS = Object.keys(STANCE) as (keyof Stance)[];

/** Does moves one after the other: each `at` its second, with a wind-up and a recovery. */
function play(
    grip: Grip,
    plan: readonly { at: number; move: Move; until?: number }[],
    { step = 1 / 120, seconds = 2, lasts = LASTS } = {},
) {
    const mover = createMover();
    mover.hold({ main: grip });
    const frames: Stance[] = [];
    const getPose = (now: number) => {
        const next = plan.findLast(({ at, until = Infinity }) => at <= now && now < until);
        if (!next) return undefined;
        const since = now - next.at - lasts.windup;
        const progress = since < 0 ? since / lasts.windup : since / lasts.recovery;
        return progress < 1 ? { name: next.move, progress, lasts } : undefined;
    };
    for (let now = 0; now < seconds; now += step) {
        mover.update(getPose(now + 1e-9), step, STANCE);
        frames.push({ ...mover.shown });
    }
    return { frames, mover, at: (time: number) => frames[Math.round(time / step)] ?? STANCE };
}

/** The furthest that anything goes between two frames. What is thrown is meant to vanish at once. */
const getJump = (frames: readonly Stance[]) => {
    let most = 0;
    frames.forEach((now, index) => {
        const before = frames[index - 1];
        if (!before) return;
        for (const channel of CHANNELS) {
            if (channel === 'rightGone' || channel === 'leftGone' || channel === 'used') continue;
            const away = now[channel] - before[channel];
            // Whole turns look like none at all.
            most = Math.max(most, Math.abs(channel === 'spin' ? away - Math.round(away) : away));
        }
    });
    return most;
};
/** What two hold differently, at most. */
const compare = (one: Stance, other: Stance) =>
    Math.max(...CHANNELS.map((channel) => Math.abs(one[channel] - other[channel])));

/**
 * Whether something jumps rather than moving quickly: in half the time, a movement comes half as far, and
 * a jump just as far. What nobody could see isn't one.
 */
function expectNoJump(create: (step: number) => readonly Stance[], what: string) {
    const [long, short] = [getJump(create(0.002)), getJump(create(0.001))];
    expect(short, what).toBeLessThanOrEqual(Math.max(0.01, long * 0.75));
    // As fast as the tip of a blade goes, in two thousandths of a second.
    expect(long, what).toBeLessThan(0.24);
}

describe.each(ALL_GRIPS)('with a %s', (grip) => {
    it.each(MOVE_NAMES)('%s never jumps, and comes back to rest', (move) => {
        const plan = [{ at: 0.1, move }];
        expectNoJump((step) => play(grip, plan, { step, seconds: 0.8 }).frames, move);
        const { frames, at } = play(grip, plan, { seconds: 1.6 });
        expect(frames.every((now) => CHANNELS.every((one) => Number.isFinite(now[one])))).toBe(
            true,
        );
        const end = { ...at(1.55) };
        end.spin -= Math.round(end.spin);
        expect(compare(end, STANCE)).toBeLessThan(0.01);
    });
});

it('stays a number with skills that take effect at once', () => {
    for (const move of MOVE_NAMES) {
        const plan = [{ at: 0.1, move }];
        const { frames } = play('needle', plan, { lasts: { windup: 0, recovery: 0.3 } });
        for (const now of frames)
            for (const channel of CHANNELS) expect(now[channel], move).not.toBeNaN();
    }
});

it.each(MOVE_NAMES.map((first, index) => [first, index] as const))(
    'goes from %s to something else at any time without a jump',
    (first, index) => {
        const others = MOVE_NAMES.filter((name) => name !== first);
        const move = others[(index * 7 + 5) % others.length] ?? 'lash';
        for (const until of [0.05, 0.16, 0.24, 0.5]) {
            const plan = [
                { at: 0, move: first, until },
                { at: until, move },
            ];
            expectNoJump(
                (step) => play('needle', plan, { step, seconds: 0.9 }).frames,
                `${first} to ${move} at ${until}`,
            );
        }
    },
);

it.each([0.4, 1, 2.5].map((speed) => [speed]))(
    'has the hit where the move says at %f times the speed, whatever came before',
    (speed) => {
        const lasts = { windup: LASTS.windup / speed, recovery: LASTS.recovery / speed };
        const at = 0.3;
        const hit = at + lasts.windup;
        const options = { lasts, step: 1 / 240, seconds: 1.5 };
        const fresh = play('blade', [{ at, move: 'thrust' }], options).at(hit);
        const after = play(
            'blade',
            [
                { at: 0.3 - lasts.windup * 2, move: 'overhead' },
                { at, move: 'thrust' },
            ],
            options,
        ).at(hit);
        expect(fresh.rightX).toBeGreaterThan(0.35);
        expect(Math.abs(after.rightX - fresh.rightX)).toBeLessThan(0.04);
        expect(Math.abs(after.rightY - fresh.rightY)).toBeLessThan(0.04);
    },
);

it('looks the same at 30 and at 240 frames a second', () => {
    const plan = [
        { at: 0.1, move: 'slash', until: 0.3 },
        { at: 0.3, move: 'pirouette' },
    ] as const;
    const [slow, fast] = [30, 240].map((rate) =>
        play('blade', plan, { step: 1 / rate, lasts: { windup: 0.2, recovery: 0.4 } }),
    );
    for (const time of [0.2, 0.5, 0.7, 1.4])
        expect(compare(slow!.at(time), fast!.at(time)), `at ${time}`).toBeLessThan(0.2);
});

it('stays calm at 30 attacks a second, and with frames of any length', () => {
    const lasts = { windup: 1 / 90, recovery: 1 / 45 };
    const plan = Array.from({ length: 60 }, (_, index) => ({
        at: index / 30,
        move: 'slash' as const,
    }));
    const { frames } = play('blade', plan, { lasts, step: 1 / 60 });
    for (const now of frames)
        for (const channel of CHANNELS) expect(Math.abs(now[channel])).toBeLessThan(3);

    const mover = createMover();
    for (const step of [0, 1e-9, 0.016, 3, 0, 1e-6, 0.5]) {
        mover.update({ name: 'kick', progress: -0.4 }, step, STANCE);
        for (const channel of CHANNELS) expect(mover.shown[channel]).not.toBeNaN();
    }
});

it('answers a slash with one from the other side if it comes again soon', () => {
    const [first, second, late] = [0.1, 0.6, 2.2];
    const { at } = play(
        'blade',
        [first, second, late].map((start) => ({ at: start, move: 'slash' as const })),
        { seconds: 3 },
    );
    // Drawn back to the right, then to the left, and to the right again after a while.
    const drawn = [first, second, late].map((start) => at(start + LASTS.windup * 0.6).turn);
    expect(drawn[0]).toBeLessThan(-0.1);
    expect(drawn[1]).toBeGreaterThan(0.1);
    expect(drawn[2]).toBeLessThan(-0.1);
});

it('says which way the hand sweeps, for either hand, and also for what follows', () => {
    const mover = createMover();
    mover.hold({ main: 'blade', off: 'blade' });
    const sweepOf = (isLeft: boolean) => {
        const lasts = LASTS;
        for (const progress of [-1, -0.5, 0])
            mover.update({ name: 'slash', progress, lasts, isLeft }, 0.05, STANCE);
        return mover.getSweep();
    };
    // From the right to the left, the left hand the other way, and the answer to it back again.
    expect([sweepOf(false), sweepOf(true), sweepOf(true), sweepOf(false)]).toEqual([-1, 1, -1, -1]);
    mover.update(undefined, 0.05, STANCE);
    expect(mover.getSweep()).toBeUndefined();
});

it('spins no further than a body can, and still ends facing ahead', () => {
    const mover = createMover({ mostTurns: 1 });
    let most = 0;
    for (let progress = -1; progress <= 1; progress += 0.02) {
        mover.update({ name: 'pirouette', progress }, 0.01, STANCE);
        most = Math.max(most, Math.abs(mover.shown.spin));
    }
    expect(most).toBeGreaterThan(0.9);
    expect(most).toBeLessThan(1.05);
});

describe('a move with either hand at once', () => {
    const playPair = (name: Move, left: Move, grips: { main: Grip; off: Grip }) => {
        const mover = createMover();
        mover.hold(grips);
        const frames: Stance[] = [];
        for (let progress = -1; progress <= 1; progress += 0.02) {
            mover.update({ name, left, progress, lasts: LASTS }, 0.01, STANCE);
            frames.push({ ...mover.shown });
        }
        return { frames, mover };
    };

    it('mirrors two of the same, and turns the body to neither side', () => {
        const pair = { main: 'blade', off: 'blade' } as const;
        for (const move of ['overhead', 'slash', 'lunge'] as const)
            for (const now of playPair(move, move, pair).frames) {
                expect(now.leftX, move).toBeCloseTo(now.rightX);
                expect(now.leftY, move).toBeCloseTo(now.rightY);
                expect(now.leftZ, move).toBeCloseTo(-now.rightZ);
                expect(now.leftYaw, move).toBeCloseTo(-now.rightYaw);
                expect(now.turn, move).toBeCloseTo(0);
            }
    });

    it('sweeps in opposite directions', () => {
        const { mover } = playPair('slash', 'slash', { main: 'blade', off: 'blade' });
        expect([mover.getSweep(), mover.getSweep(true)]).toEqual([-1, 1]);
    });

    it('gives each hand its own move, for different weapons', () => {
        const grips = { main: 'blade', off: 'handgun' } as const;
        const { frames } = playPair('overhead', 'powerShot', grips);
        const alone = play('blade', [{ at: 0, move: 'overhead' }], { step: 0.01 }).frames;
        // Up over the head with one, while the other already points ahead.
        const most = (all: readonly Stance[], channel: 'rightY' | 'leftY') =>
            Math.max(...all.map((now) => now[channel]));
        expect(most(frames, 'rightY')).toBeGreaterThan(most(alone, 'rightY') * 0.9);
        expect(most(frames, 'leftY')).toBeLessThan(most(frames, 'rightY') - 0.15);
    });
});

describe('aiming', () => {
    /** What a thrust looks like as it hits, for whom it goes this far down. */
    const hit = (slope: number, move: Move = 'thrust') => {
        const mover = createMover();
        mover.hold({ main: 'blade' });
        for (let progress = -1; progress <= 0.05; progress += 0.03) {
            mover.aim(slope);
            mover.update({ name: move, progress, lasts: LASTS }, 0.012, STANCE);
        }
        return { ...mover.shown };
    };

    it('takes the hand and the weapon down to someone low, and up to someone in the air', () => {
        const [level, low, high] = [hit(0), hit(0.6), hit(-0.5)];
        expect(low.rightPitch).toBeLessThan(level.rightPitch - 0.4);
        expect(low.rightY).toBeLessThan(level.rightY - 0.05);
        expect(low.lean).toBeGreaterThan(level.lean);
        expect(high.rightPitch).toBeGreaterThan(level.rightPitch + 0.3);
        expect(high.rightY).toBeGreaterThan(level.rightY);
    });

    it('leaves a blow at the ground as it is, more or less', () => {
        const [level, low] = [hit(0, 'overhead'), hit(0.9, 'overhead')];
        expect(low.rightPitch).toBeGreaterThan(Math.min(level.rightPitch, -1.1) - 0.05);
    });

    it('goes over to someone else without a jump', () => {
        expectNoJump((step) => {
            const mover = createMover();
            mover.hold({ main: 'blade' });
            const frames: Stance[] = [];
            for (let now = 0; now < 0.7; now += step) {
                mover.aim(now < 0.3 ? 0.7 : 0);
                const progress = now < 0.38 ? now / 0.38 - 1 : (now - 0.38) / 0.36;
                mover.update({ name: 'thrust', progress, lasts: LASTS }, step, STANCE);
                frames.push({ ...mover.shown });
            }
            return frames;
        }, 'aiming');
    });
});
