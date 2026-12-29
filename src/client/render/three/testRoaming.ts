import { vec3 } from 'three/tsl';
import * as THREE from 'three/webgpu';
import type { ActorView } from '../renderer.ts';
import { createActorModel, placeBody } from './actorModels.ts';

// Bodies that go about as they do in play, for tests of feet: someone taps keys, turns back, strikes, dashes, and is drawn
// between ticks, late, corrected, and in frames that take as long as they like.

/** Everything about play that feet don't get to see on a straight way. */
export const TROUBLES = [
    'turning back',
    'tapping',
    'facing elsewhere',
    'changing speed',
    'striking',
    'dashing',
    'being corrected',
    'uneven frames',
] as const;
export type Trouble = (typeof TROUBLES)[number];

const TICK = 1 / 60;
/** As fast as players run, speed up and brake, in metres and seconds. */
const RUN = { speed: 7, speedsUp: 45, brakes: 80 };
const LASTS = { windup: 0.2, recovery: 0.3 };
const DASH = { seconds: 0.22, speed: 24 };
/** How soon a correction is blended away, in seconds, as in `session.ts`. */
const CORRECTED = 0.1;

/** Numbers from 0 to 1 that are the same every time. */
export function createDice(seed: number): () => number {
    let state = seed;
    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
        mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
        return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
    };
}

/** One frame of someone who goes about. */
export interface RoamingFrame {
    clock: number;
    step: number;
    x: number;
    y: number;
    facing: number;
    pose: ActorView['pose'];
}

/** Makes up what someone does for so many seconds, with these troubles. */
export function roam(seed: number, seconds: number, troubles: readonly Trouble[]): RoamingFrame[] {
    const dice = createDice(seed);
    const has = (trouble: Trouble) => troubles.includes(trouble);
    const between = (from: number, to: number) => from + (to - from) * dice();
    const at = { x: 0, y: 0, facing: 0 };
    let before = { ...at };
    const velocity = { x: 0, y: 0 };
    const offset = { x: 0, y: 0 };
    let way: number | undefined = 0;
    let [speed, changes, aims, lately] = [RUN.speed, 0.6, 0, 0];
    let move: { name: 'slash' | 'dash'; since: number; heading: number } | undefined;
    let aim = 0;
    const tick = () => {
        changes -= TICK;
        if (changes <= 0) {
            const isStanding = way === undefined;
            changes = has('tapping') ? between(0.05, 0.5) : between(0.3, 0.9);
            // Eight ways, as keys have them.
            const eighth = Math.PI / 4;
            if (has('tapping') && !isStanding && dice() < 0.45) way = undefined;
            else if (has('turning back'))
                way = (way ?? 0) + (dice() < 0.5 ? 4 : 2 * (dice() < 0.5 ? 1 : -1)) * eighth;
            else way ??= Math.floor(dice() * 8) * eighth;
            if (has('changing speed')) speed = RUN.speed * between(0.3, 1.7);
            if (!move && has('striking') && dice() < 0.5)
                move = { name: 'slash', since: 0, heading: at.facing };
            if (!move && has('dashing') && dice() < 0.4)
                move = { name: 'dash', since: 0, heading: way ?? at.facing };
        }
        aims -= TICK;
        if (aims <= 0) {
            aims = between(0.2, 1);
            aim = dice() * Math.PI * 2;
        }
        if (has('facing elsewhere')) {
            const off = Math.atan2(Math.sin(aim - at.facing), Math.cos(aim - at.facing));
            at.facing += Math.max(-0.25, Math.min(0.25, off));
        } else at.facing = way ?? at.facing;
        if (move) {
            move.since += TICK;
            const lasts = move.name === 'dash' ? DASH.seconds : LASTS.windup + LASTS.recovery;
            if (move.since >= lasts) move = undefined;
        }
        const isDashing = move?.name === 'dash';
        const slowed = move?.name === 'slash' ? 0.5 : 1;
        const wanted = way === undefined ? 0 : speed * slowed;
        const [toX, toY] = [Math.cos(way ?? 0) * wanted, Math.sin(way ?? 0) * wanted];
        const [dx, dy] = [toX - velocity.x, toY - velocity.y];
        // As `moveActor` has it: turning is braking.
        const isSpeedingUp =
            toX * velocity.x + toY * velocity.y >= velocity.x ** 2 + velocity.y ** 2;
        const most = (isSpeedingUp ? RUN.speedsUp : RUN.brakes) * TICK;
        const part = Math.min(1, most / Math.max(1e-6, Math.hypot(dx, dy)));
        velocity.x += dx * part;
        velocity.y += dy * part;
        if (move && isDashing) {
            velocity.x = Math.cos(move.heading) * DASH.speed;
            velocity.y = Math.sin(move.heading) * DASH.speed;
        }
        at.x += velocity.x * TICK;
        at.y += velocity.y * TICK;
        if (has('being corrected') && (lately -= TICK) <= 0) {
            // The server disagrees: back, mostly, by as far as one gets in a few ticks of lag.
            lately = between(0.05, 0.6);
            const back = between(-0.15, 0.5) / Math.max(1, Math.hypot(velocity.x, velocity.y));
            const [byX, byY] = [-velocity.x * back, -velocity.y * back];
            at.x += byX;
            at.y += byY;
            before.x += byX;
            before.y += byY;
            offset.x -= byX;
            offset.y -= byY;
        }
    };
    const frames: RoamingFrame[] = [];
    let [clock, due] = [0, 0];
    while (clock < seconds) {
        const usual = between(0.8, 1.25) / 240;
        const step = !has('uneven frames') ? 1 / 120 : dice() < 0.02 ? between(0.03, 0.06) : usual;
        clock += step;
        for (due += step; due >= TICK; due -= TICK) {
            before = { ...at };
            tick();
        }
        const amount = due / TICK;
        const kept = Math.exp(-step / CORRECTED);
        offset.x *= kept;
        offset.y *= kept;
        const since = (move?.since ?? 0) + due;
        const left = since - LASTS.windup;
        const progress = left / (left < 0 ? LASTS.windup : LASTS.recovery);
        const turned = Math.atan2(
            Math.sin(at.facing - before.facing),
            Math.cos(at.facing - before.facing),
        );
        frames.push({
            ...{ clock, step },
            x: before.x + (at.x - before.x) * amount + offset.x,
            y: before.y + (at.y - before.y) * amount + offset.y,
            facing: before.facing + turned * amount,
            pose:
                move?.name === 'slash'
                    ? { name: 'slash', progress: Math.min(1, progress), lasts: LASTS }
                    : move
                      ? {
                            name: 'roll',
                            progress: Math.min(1, since / DASH.seconds),
                            heading: move.heading,
                        }
                      : undefined,
        });
    }
    return frames;
}

/** What a foot does in one frame. */
export interface RoamingFoot {
    /** Where its ankle is in the world, in metres. */
    at: THREE.Vector3;
    /** How high the lowest corner of it is. */
    low: number;
    /** How far the ankle is from its hip, as a share of how long the leg is. */
    stretched: number;
}

/** Who can go about: birds and people, whose legs are alike in `walkingFeet.ts` and not in how they bend. */
export type Walker = 'birdDancer' | 'birdHexdealer' | 'birdWarden' | 'witch' | 'humanWardenMan';

/** Has a body do what is in these frames, and tells what its feet did. */
export function follow(name: Walker, frames: readonly RoamingFrame[]): RoamingFoot[][] {
    const model = createActorModel({ name, color: 0xffffff, height: 2 }, 0.5, vec3(0));
    const feet: THREE.Object3D[] = [];
    model.body.traverse((one) => void (one.name === 'foot' && feet.push(one)));
    /** Some of the corners of each foot, with what moves them. */
    const soles = feet.map((foot) => {
        const corners: { part: THREE.Object3D; own: THREE.Vector3 }[] = [];
        foot.traverse((part) => {
            if (!(part instanceof THREE.Mesh)) return;
            const position = (part as THREE.Mesh).geometry.getAttribute('position');
            const all = Array.from({ length: position.count }, (_, index) =>
                new THREE.Vector3().fromBufferAttribute(position, index),
            );
            // Only what can touch the ground, once for all faces that share it.
            const lowest = Math.min(...all.map(({ y }) => y));
            const found = new Map(
                all.filter(({ y }) => y < lowest + 0.03).map((own) => [own.toArray().join(), own]),
            );
            for (const own of found.values()) corners.push({ part, own });
        });
        return corners;
    });
    const hip = new THREE.Vector3();
    const corner = new THREE.Vector3();
    return frames.map(({ clock, step, x, y, facing, pose }) => {
        placeBody(model, { x, y }, facing, 0.5, pose);
        model.sway?.(clock, step, 0, pose, 1, { worn: 1, isChanged: false });
        model.body.updateMatrixWorld(true);
        return feet.map((foot, index) => {
            const at = foot.getWorldPosition(new THREE.Vector3());
            const thigh = foot.parent?.parent;
            thigh?.getWorldPosition(hip);
            let low = Infinity;
            for (const { part, own } of soles[index] ?? [])
                low = Math.min(low, corner.copy(own).applyMatrix4(part.matrixWorld).y);
            const [knee, size] = [foot.parent, model.body.children[0]?.scale.x ?? 1];
            const long = ((knee?.position.length() ?? 0) + foot.position.length()) * size;
            return { at, low, stretched: at.distanceTo(hip) / long };
        });
    });
}

/** What the feet of someone did at worst, all the way. */
export interface RoamingWorst {
    /** For how long one was in the air, and went against the way of its owner there, in seconds. */
    inAir: number;
    backwards: number;
    /** The furthest that one was from its hip, where 1 is as far as the leg reaches. */
    stretched: number;
    /** How far one leapt within a frame, in metres, over what the fastest step does. */
    leapt: number;
}

/**
 * Lower than this and slower, in metres and metres a second, a foot is on the ground, also while it turns there because the
 * hips do. One that brushes over it on its way goes faster than anyone runs.
 */
const STANDS = { low: 0.025, slow: 3.5 };
/** Slower than this, in metres a second, nobody goes any way, and slower against it a foot doesn't go back. */
const GOES = { body: 1, foot: 0.3 };
/** No foot goes faster than this in a step, compared to its owner, in metres a second. */
const FASTEST = 25;
/** In a roll, and until it is over, feet are in the air anyway. The first frames are for settling. */
const SETTLES = 60;

export function findWorst(
    frames: readonly RoamingFrame[],
    seen: readonly RoamingFoot[][],
): RoamingWorst {
    const worst: RoamingWorst = { inAir: 0, backwards: 0, stretched: 0, leapt: 0 };
    for (const side of [0, 1]) {
        let [inAir, backwards] = [0, 0];
        for (let index = SETTLES; index < frames.length; index++) {
            const [frame, before] = [frames[index], frames[index - 1]];
            const [now, was] = [seen[index]?.[side], seen[index - 1]?.[side]];
            if (!frame || !before || !now || !was) continue;
            worst.stretched = Math.max(worst.stretched, now.stretched);
            const { step, pose } = frame;
            const [dx, dz] = [now.at.x - was.at.x, now.at.z - was.at.z];
            const [wayX, wayZ] = [frame.x - before.x, frame.y - before.y];
            const far = Math.hypot(wayX, wayZ);
            if (pose?.name !== 'roll' && before.pose?.name !== 'roll')
                worst.leapt = Math.max(
                    worst.leapt,
                    Math.hypot(dx - wayX, dz - wayZ) - FASTEST * step,
                );
            const isStanding = now.low < STANDS.low && Math.hypot(dx, dz) < STANDS.slow * step;
            if (isStanding || pose?.name === 'roll') {
                inAir = backwards = 0;
                continue;
            }
            inAir += step;
            worst.inAir = Math.max(worst.inAir, inAir);
            const along = (dx * wayX + dz * wayZ) / Math.max(1e-9, far);
            const isBack = far > GOES.body * step && along < -GOES.foot * step;
            backwards = isBack ? backwards + step : 0;
            worst.backwards = Math.max(worst.backwards, backwards);
        }
    }
    return worst;
}
