import type { Move } from '../../../../sim/vfx.ts';
import type { ActorView } from '../../renderer.ts';
import type { Clip, LegCount } from './allMoves.ts';
import { getClip, isMove } from './allMoves.ts';
import type { Lasts, Track } from './moveCurves.ts';
import { moveAhead, paceMove, sampleTrack } from './moveCurves.ts';
import { moveTimes } from './moveTimes.ts';
import type { Grip, Throws } from './moveTypes.ts';

/**
 * What a body with two arms is doing, as single numbers, in the proportions of a person. The names are
 * those of `Hold` and `Carriage`, with either hand in its own place.
 */
export const STANCE = {
    ...{ rightX: 0, rightY: 0, rightZ: 0, rightYaw: 0, rightPitch: 0, rightRoll: 0 },
    ...{ leftX: 0, leftY: 0, leftZ: 0, leftYaw: 0, leftPitch: 0, leftRoll: 0 },
    ...{ both: 0, turn: 0, lean: 0, bow: 0, sink: 0, shift: 0, step: 0, rise: 0, spin: 0 },
    /** How far the hips turn along with the chest. */
    hips: 0,
    ...{
        raiseRight: 0,
        kneeRight: 0,
        raiseLeft: 0,
        kneeLeft: 0,
        legs: 0,
        rear: 0,
        paw: 0,
        drum: 0,
        flare: 0,
    },
    /** Whether a weapon is being used, from 0 to 1, for those that open up for it. */
    used: 0,
    /** How much of what is in either hand is gone, as it was thrown, from 0 to 1. */
    rightGone: 0,
    leftGone: 0,
};
export type Stance = typeof STANCE;
const CHANNELS = Object.keys(STANCE) as (keyof Stance)[];

/**
 * How far parts of the body go ahead of the hand that does it, or trail behind it, as parts of the
 * wind-up. See `moveAhead`.
 */
const AHEAD = { hips: 0.1, chest: 0.05, weapon: -0.09 };
/** How much of the chest's turn the hips do as well. */
const HIPS = 0.45;
/** The same move again within this many seconds goes on with what follows it, see `BaseMove.then`. */
const SOON = 0.7;
/** How long moves take if nobody says so, in seconds. */
const USUAL: Lasts = { windup: 0.12, recovery: 0.32 };
/**
 * How quickly what was going on before fades out, per second. Before a hit it is nearly gone when that
 * comes, whatever the attack speed, within these limits. Back to rest there is no hurry.
 */
const FADE = { least: 24, most: 200, untilHit: 5.6, toRest: 11 };
/** Nothing is ever taken to move faster than this, in metres or radians per second. */
const FASTEST = 30;
/** A move that goes back by more than this has begun again. Less is the server correcting it. */
const REWOUND = 0.3;
/** Shortly before and after a hit, and how far a hand goes sideways between them if it sweeps, in metres. */
const SWEEP = [-0.2, 0.14];
const LEAST_SWEEP = 0.08;

/** What a move with a `heading` leans by: into where it goes, and less so backwards. */
function getLeanShare(pose: NonNullable<ActorView['pose']>, facing: number): number {
    if (pose.heading === undefined) return 1;
    const ahead = Math.cos(pose.heading - facing);
    return ahead > 0 ? ahead : ahead * 0.57;
}

/** How often each hoof or fist hits a second while it drums, see `Carriage.drum`. */
const DRUMMING = 6.5;
/**
 * Where a hoof or a fist is while it drums, `side` being 1 or -1: how far out ahead, from 0 to 1, and how far up
 * or down on its way around, from -1 to 1. One is out while the other comes back.
 */
export function getDrumBeat(clock: number, side: number): { out: number; up: number } {
    const angle = clock * DRUMMING * Math.PI * 2 + (side > 0 ? 0 : Math.PI);
    return { out: 0.5 + 0.5 * Math.sin(angle), up: Math.cos(angle) };
}

/** Between two numbers, softly at both ends. */
export const ease = (part: number) => {
    const held = Math.min(1, Math.max(0, part));
    return held * held * (3 - 2 * held);
};

/** How much of what someone throws is gone, from 0 to 1: at once, and a moment later there is a new one. */
function getGone({ at: moments }: Throws, at: number, isPutAway: boolean): number {
    const next = moments.findIndex((moment) => moment > at);
    if (next === 0) return isPutAway ? 1 : 0;
    const thrown = moments.at(next === -1 ? -1 : next - 1) ?? 0;
    const until = moments[next];
    // By the end of the move, however late the last one was.
    if (until === undefined) return 1 - ease(((at - thrown) / (1 - thrown) - 0.3) / 0.45);
    // In time for the next one.
    return isPutAway ? 1 : 1 - ease(((at - thrown) / (until - thrown) - 0.3) / 0.5);
}

/** What is held in either hand, see `Held`. */
interface Grips {
    main?: Grip | undefined;
    off?: Grip | undefined;
}

interface Playing {
    /** What was asked for. What is played may be what follows it. */
    asked: Move;
    name: Move;
    clip: Clip;
    isLeft: boolean;
}

/**
 * Plays moves, and brings what is shown from one to the next without a jump. What was shown and what
 * should be shown differ whenever that changes: the difference keeps its speed and fades out, so
 * anything may interrupt anything at any time. A body that can't spin as often as a move says does all of
 * it in `mostTurns`.
 */
export function createMover({
    mostTurns = Infinity,
    legs = 2,
}: { mostTurns?: number; legs?: LegCount } = {}) {
    const target = { ...STANCE };
    /** The target a frame before, for how fast it moves. */
    const before = { ...STANCE };
    const shown = { ...STANCE };
    const velocity = { ...STANCE };
    /** What is shown on top of the target, and how fast that changes. */
    const extra = { ...STANCE };
    const extraVelocity = { ...STANCE };
    let grips: Grips = {};
    let playing: Playing | undefined;
    let last: { asked: Move; name: Move; isLeft: boolean } | undefined;
    let sinceLast = Infinity;
    let progress = 1;
    let isTurnOfLeft = false;
    let fade = FADE.toRest;
    let isNew = true;
    /** How often a move began, for those that count along. */
    let begun = 0;

    /** Which hand does it, and as what. */
    const choose = (name: Move, isLeftsTurn: boolean): Playing | undefined => {
        const isBare = !grips.main && !grips.off;
        const [mainGrip, offGrip] = isBare ? (['fist', 'fist'] as const) : [grips.main, grips.off];
        const ofMain = getClip(name, mainGrip ?? 'fist', legs);
        // Without the weapon, it is always the right hand, whatever is in it.
        if (ofMain && !ofMain.usesWeapon) return { asked: name, name, clip: ofMain, isLeft: false };
        const canMain = mainGrip && ofMain;
        const canOff = offGrip && getClip(name, offGrip, legs);
        // One hand at a time: the one whose turn it is, unless only the other one can do it.
        const isLeft = canOff !== undefined && (canMain === undefined || isLeftsTurn);
        const clip = isLeft ? canOff : canMain;
        return clip && { asked: name, name, clip, isLeft };
    };

    /** What a move is when it is begun now: itself, or what follows the last one. */
    const begin = (name: Move, isLeftsTurn: boolean): Playing | undefined => {
        const chosen = choose(name, isLeftsTurn);
        if (!chosen || !last || sinceLast > SOON) return chosen;
        if (last.asked !== name || last.isLeft !== chosen.isLeft) return chosen;
        const next = getClip(last.name, gripOf(chosen.isLeft), legs)?.then;
        const following = next && choose(next, isLeftsTurn);
        return following ? { ...following, asked: name } : chosen;
    };
    const gripOf = (isLeft: boolean): Grip => (isLeft ? grips.off : grips.main) ?? 'fist';

    const read = (track: Track | undefined, at: number, lasts: Lasts, otherwise: number) =>
        track ? sampleTrack(track, at, lasts) : otherwise;

    /** What should be shown in the middle of a move, or without one. */
    const aim = (
        to: Stance,
        idle: Readonly<Stance>,
        move: Playing | undefined,
        /** How much of its time has passed. */
        passed: number,
        takes: Lasts,
        leanShare: number,
    ) => {
        for (const channel of CHANNELS) to[channel] = idle[channel];
        if (!move) return;
        const { clip, isLeft } = move;
        const { tracks } = clip;
        const { at, lasts } = paceMove(passed, clip.ready, moveTimes[move.name], takes);
        const [byHips, byChest, byWeapon] = [
            moveAhead(at, AHEAD.hips),
            moveAhead(at, AHEAD.chest),
            moveAhead(at, AHEAD.weapon),
        ];
        /** Everything to the side is the other way around for the left hand. */
        const side = isLeft ? -1 : 1;
        const { handX, handY, handZ, otherX, otherY, otherZ, yaw, pitch, roll } = tracks;
        if (isLeft) {
            to.leftX = read(handX, at, lasts, idle.leftX);
            to.leftY = read(handY, at, lasts, idle.leftY);
            to.leftZ = -read(handZ, at, lasts, -idle.leftZ);
            to.leftYaw = -read(yaw, byWeapon, lasts, -idle.leftYaw);
            to.leftPitch = read(pitch, byWeapon, lasts, idle.leftPitch);
            to.leftRoll = -read(roll, byWeapon, lasts, -idle.leftRoll);
            to.rightX = read(otherX, byChest, lasts, idle.rightX);
            to.rightY = read(otherY, byChest, lasts, idle.rightY);
            to.rightZ = -read(otherZ, byChest, lasts, -idle.rightZ);
            to.both = 0;
        } else {
            to.rightX = read(handX, at, lasts, idle.rightX);
            to.rightY = read(handY, at, lasts, idle.rightY);
            to.rightZ = read(handZ, at, lasts, idle.rightZ);
            to.rightYaw = read(yaw, byWeapon, lasts, idle.rightYaw);
            to.rightPitch = read(pitch, byWeapon, lasts, idle.rightPitch);
            to.rightRoll = read(roll, byWeapon, lasts, idle.rightRoll);
            to.leftX = read(otherX, byChest, lasts, idle.leftX);
            to.leftY = read(otherY, byChest, lasts, idle.leftY);
            to.leftZ = read(otherZ, byChest, lasts, idle.leftZ);
            // A hand with a weapon of its own can't help.
            to.both = grips.off ? 0 : read(tracks.both, at, lasts, idle.both);
        }
        to.turn = side * read(tracks.turn, byChest, lasts, 0);
        to.lean = leanShare * read(tracks.lean, byChest, lasts, 0);
        to.bow = read(tracks.bow, byChest, lasts, 0);
        to.flare = read(tracks.flare, at, lasts, 0);
        to.hips = side * HIPS * read(tracks.turn, byHips, lasts, 0);
        to.sink = read(tracks.sink, byHips, lasts, 0);
        to.shift = read(tracks.shift, byHips, lasts, 0);
        to.step = side * read(tracks.step, byHips, lasts, 0);
        to.rise = read(tracks.rise, at, lasts, 0);
        const turns = Math.abs(tracks.spin?.values.at(-1) ?? 0);
        to.spin =
            side * read(tracks.spin, at, lasts, 0) * Math.min(1, mostTurns / Math.max(1, turns));
        to.legs = read(tracks.legs, at, lasts, 0);
        to.rear = read(tracks.rear, at, lasts, 0);
        to.paw = side * read(tracks.paw, at, lasts, 0);
        to.drum = read(tracks.drum, at, lasts, 0);
        const raise = read(tracks.raise, byHips, lasts, 0);
        const knee = read(tracks.knee, byHips, lasts, 0);
        if (isLeft) [to.raiseRight, to.kneeRight] = [raise, knee];
        else [to.raiseLeft, to.kneeLeft] = [raise, knee];
        to.used = clip.usesWeapon ? 1 - ease((at - 0.5) / 0.5) : 0;
        if (clip.throws) {
            // Something else in the hand is put away for a conjured one, until the last has been thrown.
            const { what } = clip.throws;
            const isOwn = what === gripOf(isLeft);
            const isConjured = what === 'pole' && !isOwn;
            const gone = isOwn || isConjured ? getGone(clip.throws, at, isConjured) : 0;
            if (isLeft) to.leftGone = gone;
            else to.rightGone = gone;
        }
    };

    return {
        /** Everything about how the body is held now. Read only. */
        shown: shown as Readonly<Stance>,
        get playing(): Readonly<Playing> | undefined {
            return playing;
        },
        /**
         * Which way the hand goes around the body as the move in use hits: 1 to the right and -1 to the left.
         * Undefined for one that doesn't sweep.
         */
        getSweep(): 1 | -1 | undefined {
            if (!playing) return undefined;
            const { clip, isLeft } = playing;
            const [from, to] = SWEEP.map((at) => read(clip.tracks.handZ, at, USUAL, 0));
            const way = ((to ?? 0) - (from ?? 0)) * (isLeft ? -1 : 1);
            return Math.abs(way) < LEAST_SWEEP ? undefined : way > 0 ? 1 : -1;
        },
        get progress() {
            return progress;
        },
        get begun() {
            return begun;
        },
        /** How quickly it all goes to where it should be now, per second. */
        get fade() {
            return fade;
        },
        /** Takes something else in hand. What was going on fades out like everything else. */
        hold(held: Grips): void {
            grips = held;
            playing = last = undefined;
        },
        /** `idle` is what the body does without a move, and `facing` where it faces. */
        update(
            pose: ActorView['pose'],
            step: number,
            idle: Readonly<Stance>,
            facing = 0,
        ): Readonly<Stance> {
            if (step <= 0) return shown;
            const was = playing;
            const wasAt = progress;
            sinceLast += step;
            const name = pose && isMove(pose.name) ? pose.name : undefined;
            const isLeft = pose?.isLeft === true;
            progress = pose?.progress ?? 1;
            let hasChanged = false;
            const wasTurnOfLeft = isTurnOfLeft;
            isTurnOfLeft = isLeft;
            if (!pose || !name) playing = undefined;
            else if (
                was?.asked !== name ||
                progress < wasAt - REWOUND ||
                (was.clip.usesWeapon &&
                    isLeft !== wasTurnOfLeft &&
                    choose(name, isLeft)?.isLeft !== was.isLeft)
            ) {
                playing = begin(name, isLeft);
                hasChanged = true;
                if (playing) begun++;
            }
            if (was && !playing) hasChanged = true;
            if (playing) {
                last = playing;
                sinceLast = 0;
            }

            const lasts = pose?.lasts ?? USUAL;
            const leanShare = pose ? getLeanShare(pose, facing) : 1;
            for (const channel of CHANNELS) before[channel] = target[channel];
            aim(target, idle, playing, progress, lasts, leanShare);
            if (isNew) {
                isNew = false;
                Object.assign(shown, target);
                Object.assign(before, target);
            }
            if (hasChanged) {
                // Where the new move was a frame ago, had it been going on then.
                if (playing) {
                    const speed = 1 / (progress < 0 ? lasts.windup : lasts.recovery);
                    const earlier = Math.max(-1, progress - step * speed);
                    // Not back over the hit, as that is where the clock changes its pace.
                    const at = progress >= 0 ? Math.max(0, earlier) : earlier;
                    aim(before, idle, playing, at, lasts, leanShare);
                    const left = progress < 0 ? -at * lasts.windup : USUAL.windup;
                    fade = Math.min(FADE.most, Math.max(FADE.least, FADE.untilHit / left));
                } else {
                    aim(before, idle, undefined, 1, lasts, 1);
                    fade = FADE.toRest;
                }
                for (const channel of CHANNELS) {
                    extra[channel] = shown[channel] - before[channel];
                    const speed = velocity[channel] - (target[channel] - before[channel]) / step;
                    extraVelocity[channel] = Math.min(FASTEST, Math.max(-FASTEST, speed));
                }
                // Whole turns look like none at all.
                const turns = Math.round(extra.spin);
                extra.spin -= turns;
                shown.spin -= turns;
            }
            // Drawn to nothing as by a spring that never swings past it, worked out exactly, so that the
            // length of a frame makes no difference.
            const left = Math.exp(-fade * step);
            for (const channel of CHANNELS) {
                const pull = extraVelocity[channel] + fade * extra[channel];
                extra[channel] = (extra[channel] + pull * step) * left;
                extraVelocity[channel] = (extraVelocity[channel] - fade * pull * step) * left;
                const now = target[channel] + extra[channel];
                velocity[channel] = (now - shown[channel]) / step;
                shown[channel] = now;
            }
            // What is thrown is gone at once.
            if (target.rightGone === 1) shown.rightGone = 1;
            if (target.leftGone === 1) shown.leftGone = 1;
            return shown;
        },
    };
}
export type Mover = ReturnType<typeof createMover>;
