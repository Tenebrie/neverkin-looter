import { ramp } from './loftShapes.ts';

// How a deer runs: when each hoof lands, how it carries her, and what her body does meanwhile. A stride is one
// round of all four legs and goes from 0 to 1. The hind pair lands as it begins and throws her forward, the
// front pair catches her in the middle, and she is in the air after either.

/** Lengths are as seen from the deer, before she is scaled up, apart from those of strides. */
const GAIT = {
    /** The ground that a stride covers, at a run and at a walk, ahead and aside, in world units. */
    run: { ahead: 3.6, aside: 2.4 },
    walk: { ahead: 1.7, aside: 1.4 },
    /** How far a hoof goes from where it lands to where it leaves, which is as far as legs get. */
    sweep: 0.68,
    /** How high hooves are folded up on their way ahead. */
    lift: { front: 0.36, hind: 0.3, walk: 0.14 },
    /** How far they swing on past both ends, compared with going on as fast as the ground. */
    follow: 0.45,
};

/** When each leg lands at a run, and at a walk, where only one hoof at a time is up. */
export interface LegTimes {
    run: number;
    walk: number;
}

/** Where a stride is as she sets off: her hind legs push, and her front ones come up. */
export const SETS_OFF = 0.12;

/** What her body does in a run: how high it goes, how far it tips and bends, and how low it is on average. */
const BODY = { low: 0.065, bounce: 0.04, tip: 0.075, bend: 0.17 };

/** From 0 at a walk to 1 at a run, by how fast she is compared with her fastest. */
export const getRun = (pace: number): number => ramp(pace, 0.35, 0.8);

const mix = (from: number, to: number, part: number) => from + (to - from) * part;

/** How much ground a stride covers. `sideways` is from 0, straight ahead, to 1. */
export function getStrideLength(run: number, sideways: number): number {
    const { ahead, aside } = GAIT.walk;
    const quick = mix(GAIT.run.ahead, GAIT.run.aside, sideways);
    return mix(mix(ahead, aside, sideways), quick, run);
}

/** Where a hoof is, from where it belongs at rest. */
export interface HoofPlace {
    /** Along the way that she goes. */
    along: number;
    lift: number;
    /** How far it has come through the air, from 0 to 1. Undefined on the ground. */
    swing: number | undefined;
}

/**
 * Where a hoof is at some part of the stride. On the ground, it goes back exactly as fast as she goes ahead, so
 * that it stands still in the world. `order` is whose turn it is, from 0 for that of a walk to 1 for that of a run:
 * it may change only slowly, or else hooves would have their turn twice. `size` is how much larger she is than
 * her measures.
 */
export function placeHoof(
    stride: number,
    { run: runs, walk: walks }: LegTimes,
    {
        run,
        order,
        length,
        size,
        isHind,
    }: { run: number; order: number; length: number; size: number; isHind: boolean },
    out: HoofPlace,
): HoofPlace {
    const { sweep, follow, lift } = GAIT;
    /** The part of the stride that it stands. */
    const stands = (sweep * size) / length;
    const since = (((stride - mix(walks, runs, order)) % 1) + 1) % 1;
    if (since < stands) {
        out.along = sweep * (0.5 - since / stands);
        out.lift = 0;
        out.swing = undefined;
        return out;
    }
    const part = (since - stands) / (1 - stands);
    out.swing = part;
    // It leaves and lands moving back, as it does in between, so it swings out behind her and reaches ahead.
    const speed = -sweep * ((1 - stands) / stands) * follow;
    const [two, three] = [part * part, part * part * part];
    out.along =
        sweep * (3 * two - 2 * three - 0.5) + speed * (three - 2 * two + part + three - two);
    const high = mix(lift.walk, isHind ? lift.hind : lift.front, run);
    out.lift = high * Math.sin(Math.PI * part) ** 1.2;
    return out;
}

/** What her body does at some part of the stride. */
export interface BodyMotion {
    /** How much higher she is than at rest. */
    rise: number;
    /** How far her front is up, in radians. */
    tip: number;
    /** How far her back is bent, with her haunches under her. Less than 0 is stretched out. */
    bend: number;
}

export function moveBody(stride: number, pace: number, run: number): BodyMotion {
    const wave = (peak: number, times = 1) => Math.cos((stride - peak) * times * Math.PI * 2);
    return {
        // Legs that reach far need her lower. She is highest in the air, twice in a stride.
        rise:
            pace * (-BODY.low * mix(0.6, 1, run) + BODY.bounce * wave(0.44, 2) * mix(0.3, 1, run)),
        // Up as her hind legs push, and down onto the front ones.
        tip: BODY.tip * wave(0.33) * run,
        // Gathered as her hind hooves reach ahead to land, and stretched as they have pushed off.
        bend: BODY.bend * wave(0.97) * run,
    };
}

/** Where her back starts to bend and where all behind it has turned, and what it turns around. */
const BACK = { from: -0.08, to: -0.62, x: -0.3, y: 1.12, arch: 0.22 };

/** Moves a point of the deer along with her back when that is bent, and keeps what is in front of it. */
export function bendBack(at: { x: number; y: number }, bend: number): void {
    const part = ramp(at.x, BACK.from, BACK.to);
    if (part <= 0) return;
    const angle = bend * part * part * (3 - 2 * part);
    // For every corner of her in every frame, so without arrays, which would be garbage.
    const x = at.x - BACK.x;
    const y = at.y - BACK.y;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    at.x = BACK.x + x * cos - y * sin;
    at.y = BACK.y + x * sin + y * cos + BACK.arch * bend * Math.sin(part * Math.PI);
}
