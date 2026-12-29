import { cos, float, mix, normalize, select, sin, vec3 } from 'three/tsl';
import type * as THREE from 'three/webgpu';
import type { Theme } from '../../renderer.ts';
import { ramp } from '../colorRamp.ts';
import type { ReusedFour } from '../instances.ts';
import { createFour, setFour, setRgb } from '../instances.ts';
import type { Stage } from '../stage.ts';
import { TAU } from '../stage.ts';
import { EDGE_HEIGHT } from '../sweptAir.ts';
import {
    getPassed,
    getThrust,
    rolledOut,
    secondsUntil,
    SWEEP_SECONDS,
    THRUST_SECONDS,
} from '../sweeps.ts';
import { createVineTubes, meander, PIECE_SECONDS, readVine } from '../vineTubes.ts';
import type { HitView, Lash } from './elementLook.ts';

type Value = THREE.Node<'float'>;
type Point = readonly [number, number, number];

/** The most that wind around each other. */
const STRANDS = 3;
/** How many strands of one kind can be drawn. Even four players who hit crowds all the time have fewer, as none stays for long. */
const CAPACITY = 256;
/** How far a vine gets, as a part of how far the attack does, so that its thorns end where that does. */
const REACH = 0.94;
/** How much further its way goes than the attack, in metres: down, until all of it is below the ground. */
const DIVE = 0.75;
/** How high it is on that, so many metres after it began. It leaps once more before it goes in. */
const dive = (after: Value): Value => after.mul(0.5).sub(after.mul(after).mul(2.8));
/** Those that wind around each other come loose at their tails as they run. */
const loosen = (tail: Value, body: Value): Value =>
    ramp(0.05, 0.6, tail).mul(body.oneMinus()).mul(1.6).add(1);

/** Along the arc of a swing, right behind the weapon: from where that ends out to the edge, and into the ground where it stops. */
const createSwung = (stage: Stage) => {
    const { place, shape, begins, seconds, seed, winds, turned, tail } = readVine();
    const [radius, arc, turn] = [shape.x, shape.y, shape.z];
    const metres = arc.mul(radius);
    return createVineTubes(
        stage,
        {
            ...{ metres, pointed: 0.6 },
            thorny: () => float(1),
            at(way, body) {
                const along = way.mul(metres);
                const swung = way.clamp(0, 1);
                const after = along.sub(metres).max(0);
                const rolled = rolledOut(seconds.sub(secondsUntil(swung)));
                const around = along.mul(2.4).add(turned);
                // At their tips, too, like the ends of a root.
                const wound = winds
                    .mul(ramp(0.72, 1, body).mul(1.5).add(1))
                    .mul(loosen(tail, body));
                // Waves run through it all the time.
                const wave = sin(along.mul(2.6).sub(seconds.mul(38))).mul(
                    ramp(0.03, 0.12, seconds).mul(0.1),
                );
                const far = mix(begins.x, radius.mul(REACH), rolled)
                    .add(meander(along, seed, 2.2).mul(0.12).sub(0.12))
                    .add(wave)
                    .add(cos(around).mul(wound))
                    .sub(after.mul(0.35))
                    .min(radius);
                const high = mix(begins.y, float(EDGE_HEIGHT), rolled)
                    .add(meander(along, seed.add(2), 3.1).mul(0.1))
                    .add(wave.mul(0.7))
                    .add(sin(around).mul(wound))
                    .add(dive(after));
                const angle = place.w.add(
                    swung.sub(0.5).mul(arc).add(after.mul(0.6).div(radius)).mul(turn),
                );
                return vec3(
                    place.x.add(cos(angle).mul(far)),
                    high,
                    place.z.add(sin(angle).mul(far)),
                );
            },
        },
        { thorns: 42, capacity: CAPACITY },
    );
};

/** How far out it winds around a weapon, in metres. */
const AROUND = 0.12;

/** Around the weapon and on from where that ends, thorns first, to where the attack does, turning like a drill. */
const createThrown = (stage: Stage) => {
    const { place, shape, begins, seconds, seed, winds, turned, tail } = readVine();
    const [from, tip, end] = [place.xyz, shape.xyz, vec3(begins.x, place.w, begins.y)];
    const [held, free] = [tip.sub(from), end.sub(tip)];
    const [shaft, ahead] = [held.length().max(0.01), free.length().max(0.01)];
    const metres = shaft.add(ahead);
    // The same all the way, so that it doesn't jump where it leaves the weapon.
    const onwards = normalize(end.sub(from));
    const aside = normalize(vec3(onwards.z.negate(), 0, onwards.x));
    const upwards = vec3(
        onwards.x.mul(onwards.y).negate(),
        onwards.x.mul(onwards.x).add(onwards.z.mul(onwards.z)),
        onwards.z.mul(onwards.y).negate(),
    );
    return createVineTubes(
        stage,
        {
            ...{ metres, pointed: 0.84 },
            thorny: (body) => ramp(0.6, 0.92, body).mul(1.1).add(0.9),
            at(way, body) {
                const along = way.mul(metres);
                const after = along.sub(metres).max(0);
                const beyond = along.sub(shaft).div(ahead);
                const straight = select(
                    along.lessThan(shaft),
                    from.add(held.mul(along.div(shaft))),
                    tip.add(free.mul(beyond.clamp(0, 1))),
                );
                const turns = seconds.mul(-20).add(along.mul(5.2)).add(seed);
                const out = mix(
                    float(AROUND).sub(winds).max(0.02),
                    float(0.04),
                    ramp(0, 1, beyond),
                );
                const around = along.mul(3.4).add(turned);
                const wound = winds
                    .mul(ramp(0.75, 1, body).mul(1.4).add(1))
                    .mul(loosen(tail, body));
                return straight
                    .add(aside.mul(cos(turns).mul(out).add(cos(around).mul(wound))))
                    .add(upwards.mul(sin(turns).mul(out).add(sin(around).mul(wound))))
                    .add(vec3(onwards.x, 0, onwards.z).mul(after.mul(0.3)))
                    .add(vec3(0, dive(after), 0));
            },
        },
        { thorns: 26, capacity: CAPACITY },
    );
};

/** Seconds until a vine has cracked down on someone, and until it snaps, after it has drawn itself tight. */
const CRACK = { takes: 0.08, snaps: 0.17 };
/**
 * How far away from the middle of whoever is hit it coils around them, if they are as large as a person, how often it does,
 * and how much of it comes down before that. In metres.
 */
const COIL = { radius: 0.45, turns: 0.95, comes: 1.4 };
const measureCoil = (size: number) => COIL.radius * COIL.turns * TAU * size;
/** The part of it that comes down before the rest coils, which is the same for everybody. */
const COMES = COIL.comes / (COIL.comes + measureCoil(1));

/** Comes down from above, coils around whoever is hit, draws tight and snaps. */
const createCracked = (stage: Stage) => {
    const { place, shape, seconds, seed, winds, turned } = readVine();
    const [facing, radius, turn] = [place.w, shape.x, shape.y];
    const around = COIL.turns * TAU;
    const large = radius.div(COIL.radius);
    const comes = large.mul(COIL.comes);
    const coils = radius.mul(around);
    const metres = comes.add(coils);
    const [ax, az] = [cos(facing), sin(facing)];
    return createVineTubes(
        stage,
        {
            ...{ metres, pointed: 0.6 },
            thorny: () => float(0.7),
            snapped: { since: seconds.sub(CRACK.snaps), from: place.xyz },
            at(way) {
                const along = way.mul(metres);
                const [before, on] = [along.sub(comes).min(0), along.sub(comes).max(0).div(coils)];
                const down = ramp(0, CRACK.takes, seconds);
                const tight = ramp(CRACK.takes * 0.7, CRACK.snaps, seconds);
                // Closer and closer, so that it is no ring.
                const wide = radius
                    .mul(on.mul(-0.4).add(1.6).sub(tight.mul(0.26)))
                    .add(meander(along, seed.add(4), 3.3).mul(large).mul(0.07));
                const angle = on.mul(around).add(tight.mul(0.7));
                const wound = along.mul(5).add(turned);
                // Touches them on the side that the blow came from, and comes from there.
                const behind = before.div(comes).negate();
                const ahead = cos(angle).mul(wide.negate()).sub(behind.mul(comes).mul(0.62));
                const right = sin(angle).mul(wide).sub(behind.mul(comes).mul(0.62));
                const arch = behind
                    .mul(behind)
                    .mul(mix(1.7, 0.35, down))
                    .mul(large);
                const high = place.y
                    .add(arch)
                    .add(on.sub(0.4).mul(-0.6).mul(large))
                    .add(meander(along, seed, 4).mul(0.03))
                    .add(sin(wound).mul(winds));
                const aside = right.add(cos(wound).mul(winds)).mul(turn);
                return vec3(
                    place.x.add(ax.mul(ahead)).sub(az.mul(aside)),
                    high,
                    place.z.add(az.mul(ahead)).add(ax.mul(aside)),
                );
            },
        },
        { thorns: 26, capacity: CAPACITY },
    );
};

/** Seconds after a swing or a thrust got to its end that the tail of its vine has caught up with its tip. */
const RUNS = { light: 0.22, heavy: 0.3 };
/** Seconds after which that tail sets off, when most of the vine is out. */
const SETS_OFF = 0.055;
/** When the tail of one around somebody has come all the way to them. */
const DRAWN = { from: 0.05, until: CRACK.snaps, part: COMES * 0.9, power: 2 };

/** How many leaves let go of one as it goes, besides all that fly about anyway. */
const LEAVES = { light: 4, heavy: 9, crack: 1, heavyCrack: 3 };

/** Half as thick as a vine is, in metres. */
const THICK = { light: 0.07, heavy: 0.088, crack: 0.047, heavyCrack: 0.066 };
/** How thick each of those is that wind around each other, and how far they are from their middle, compared with that. */
const STRAND_THICK = [1, 0.82, 0.64] as const;
const WINDS = 0.95;
/**
 * How far back from its tip a vine begins on a weapon, as a part of how long that is and in metres. Never behind the hand, as
 * whoever dashes with a weapon would run through it.
 */
const HELD = { part: 0.9, most: 1.9, least: 0.45 };
/** How far ahead of a weapon it still goes at least, in metres. */
const AHEAD = 0.5;

/** When the tail of a vine sets off and arrives, how much of its way that is, and how much faster it gets. */
interface Run {
    from: number;
    until: number;
    part: number;
    power: number;
}
/** The part of its way that a tail has run after so many seconds. */
const getRun = ({ from, until, part, power }: Run, seconds: number): number =>
    part * Math.min(1, Math.max(0, (seconds - from) / (until - from))) ** power;
/** The other way around: after how many seconds it gets to a part. */
const getSecondsTo = ({ from, until, part, power }: Run, to: number): number =>
    from + (until - from) * Math.min(1, to / part) ** (1 / power);

/** With a weapon that takes `takes` seconds to the end of its attack, off which it runs on. */
const runAfter = (takes: number, isHeavy: boolean): Run => ({
    ...{ from: SETS_OFF, part: 1, power: 1.7 },
    until: takes + (isHeavy ? RUNS.heavy : RUNS.light),
});
/** How far on it is that the tip of a vine has shot past the end of an attack, which it doesn't stop at. */
const shootOn = (seconds: number, from: number): number => 40 * Math.max(0, seconds - from) ** 2;

interface Vine {
    tubes: ReturnType<typeof createVineTubes>;
    born: number;
    /** Seconds until it is gone. */
    lasts: number;
    theme: Theme;
    seed: number;
    thick: number;
    winds: number;
    strands: number;
    run: Run;
    /** How long its way is, and how much more it goes into the ground, in metres. */
    metres: number;
    dives: number;
    /** How far its tip is, where 1 is as far as the attack gets. */
    getHead: (seconds: number) => number;
    /** What only its own way knows of, see `createSwung` and the others. All of it may change while it is there. */
    place: ReusedFour;
    shape: [number, number, number];
    begins: [number, number];
    /** For one that stays with something that moves. */
    follow?: (vine: Vine) => void;
}

/** Has a leaf let go there, after so many seconds. */
type Shed = (theme: Theme, at: Point, delay: number) => void;

/**
 * Vines that strike: along the arc of a swing, around a weapon that is thrust and on ahead of it, or around whoever is hit. They are
 * there for the blow and gone right after it. The first two run on into the ground, and the last one snaps.
 */
export function createVineLashes(stage: Stage, shed: Shed) {
    const [swung, thrown, cracked] = [
        createSwung(stage),
        createThrown(stage),
        createCracked(stage),
    ];
    const layers = [swung, thrown, cracked];
    const written = {
        ...{ place: createFour(), shape: createFour(), begins: createFour() },
        ...{ state: createFour(), hot: createFour(), main: createFour() },
    };
    let vines: Vine[] = [];

    const isOver = ({ born, lasts }: Vine) => stage.clock - born >= lasts;
    const draw = (vine: Vine): void => {
        vine.follow?.(vine);
        const { tubes, theme, seed, thick, strands, place, shape, begins } = vine;
        const { state, hot, main } = written;
        const seconds = stage.clock - vine.born;
        const far = 1 + vine.dives / vine.metres;
        const tail = getRun(vine.run, seconds) * far;
        const head = Math.min(far, vine.getHead(seconds));
        setFour(written.shape, shape[0], shape[1], shape[2], seed);
        setRgb(hot, theme.hot);
        setRgb(main, theme.main);
        for (let strand = 0; strand < strands; strand++) {
            const own = thick * STRAND_THICK[strand]!;
            setFour(written.begins, begins[0], begins[1], own, vine.winds);
            setFour(state, tail, Math.max(tail, head), seed + (strand / strands) * TAU, seconds);
            tubes.add(place, written.shape, written.begins, state, hot, main);
        }
    };
    stage.layer({
        flush() {
            if (vines.some(isOver)) vines = vines.filter((vine) => !isOver(vine));
            for (const vine of vines) draw(vine);
            for (const tubes of layers) tubes.flush();
        },
    });
    const keep = (vine: Omit<Vine, 'born'>): Vine => {
        const kept = { ...vine, born: stage.clock };
        vines.push(kept);
        return kept;
    };
    /** The last leaves, wherever its tail runs by. `at` is where a part of its way is. */
    const shedAlong = (
        { theme, run, metres, dives }: Vine,
        count: number,
        at: (part: number) => Point,
    ): void => {
        for (let index = 0; index < count; index++) {
            const part = 0.3 + (0.7 * (index + Math.random())) / count;
            shed(theme, at(part), getSecondsTo(run, part / (1 + dives / metres)));
        }
    };

    const lashAround = (lash: Lash, own: Pick<Vine, 'theme' | 'seed' | 'thick' | 'strands'>) => {
        const { x, y, facing, radius, arc = 0, way, weapon, isHeavy } = lash;
        const run = runAfter(SWEEP_SECONDS, isHeavy);
        const vine = keep({
            ...own,
            ...{ tubes: swung, run, lasts: run.until, metres: arc * radius, dives: DIVE },
            winds: isHeavy ? THICK.heavy * WINDS : 0,
            getHead: (seconds) => getPassed(seconds) + shootOn(seconds, SWEEP_SECONDS * 0.5),
            place: [x, 0, y, facing],
            shape: [radius, arc, way === 'ahead' ? 1 : way],
            begins: [weapon.reach, weapon.height],
        });
        shedAlong(vine, isHeavy ? LEAVES.heavy : LEAVES.light, (part) => {
            const angle = facing + (part - 0.5) * arc * vine.shape[2];
            const out = radius * REACH;
            return [x + Math.cos(angle) * out, EDGE_HEIGHT, y + Math.sin(angle) * out];
        });
    };

    const lashAhead = (lash: Lash, own: Pick<Vine, 'theme' | 'seed' | 'thick' | 'strands'>) => {
        const { x, y, facing, radius, weapon, isHeavy, follows } = lash;
        const run = runAfter(THRUST_SECONDS, isHeavy);
        const [ahead, aside] = [Math.cos(facing), Math.sin(facing)];
        const findEnd = stage.watchWeaponEnd();
        const follow = (vine: Vine): void => {
            const end = findEnd({ ...(follows !== undefined && { follows }), facing });
            const {
                x: tipX,
                y: high,
                z: tipZ,
            } = end?.tip ?? {
                ...{ x: x + ahead * weapon.reach, y: weapon.height, z: y + aside * weapon.reach },
            };
            const along = end?.along ?? { x: ahead, y: 0, z: aside };
            const held = Math.min(HELD.most, Math.max(HELD.least, (end?.length ?? 0) * HELD.part));
            // To the end of the attack, which its user may have dashed along by now. Its last bit goes down.
            const gone = (tipX - x) * ahead + (tipZ - y) * aside;
            const left = Math.max(AHEAD, radius - DIVE * 0.3 - gone);
            const low = (high + EDGE_HEIGHT) / 2;
            setFour(
                vine.place,
                tipX - along.x * held,
                high - along.y * held,
                tipZ - along.z * held,
                low,
            );
            const { shape, begins } = vine;
            shape[0] = tipX;
            shape[1] = high;
            shape[2] = tipZ;
            begins[0] = tipX + ahead * left;
            begins[1] = tipZ + aside * left;
            vine.metres = held + Math.hypot(left, high - low);
        };
        const vine = keep({
            ...own,
            ...{ tubes: thrown, run, lasts: run.until, metres: 1, dives: DIVE, follow },
            winds: isHeavy ? THICK.heavy * WINDS : 0,
            getHead: (seconds) => getThrust(seconds) + shootOn(seconds, THRUST_SECONDS * 0.7),
            ...{ place: createFour(), shape: [0, 0, 0], begins: [0, 0] },
        });
        follow(vine);
        const { shape: tip, begins: end, place } = vine;
        shedAlong(vine, isHeavy ? LEAVES.heavy : LEAVES.light, (part) => [
            tip[0] + (end[0] - tip[0]) * part,
            tip[1] + (place[3] - tip[1]) * part,
            tip[2] + (end[1] - tip[2]) * part,
        ]);
    };

    return {
        /** Along with a weapon, wherever that goes. */
        lash: (lash: Lash): void => {
            const { theme, seed, way, isHeavy } = lash;
            const thick = isHeavy ? THICK.heavy : THICK.light;
            const own = { theme, seed, thick, strands: isHeavy ? STRANDS : 1 };
            if (way === 'ahead') lashAhead(lash, own);
            else lashAround(lash, own);
        },
        /** Onto someone. Call what it returns with where they are by now. */
        crack(
            effect: HitView,
            { seed, isHeavy }: { seed: number; isHeavy: boolean },
        ): (hit: HitView) => void {
            const { theme, facing } = effect;
            // As wide as whoever it goes around, however large the rest of the hit is.
            const size = stage.findSize(effect);
            const radius = COIL.radius * size;
            const place = createFour();
            const follow = ({ position: { x, y }, level }: HitView): void => {
                setFour(
                    place,
                    x + Math.cos(facing) * radius,
                    level,
                    y + Math.sin(facing) * radius,
                    facing,
                );
            };
            follow(effect);
            const thick = isHeavy ? THICK.heavyCrack : THICK.crack;
            keep({
                ...{ tubes: cracked, lasts: CRACK.snaps + PIECE_SECONDS, run: DRAWN },
                ...{ theme, seed, thick: thick * Math.sqrt(size), strands: isHeavy ? 2 : 1 },
                winds: isHeavy ? thick * WINDS * size : 0,
                ...{ metres: (COIL.comes + measureCoil(1)) * size, dives: 0 },
                getHead: (seconds) => (seconds / CRACK.takes) ** 1.5,
                ...{ place, shape: [radius, Math.random() < 0.5 ? 1 : -1, 0], begins: [0, 0] },
            });
            const { x, y } = effect.position;
            for (let index = isHeavy ? LEAVES.heavyCrack : LEAVES.crack; index > 0; index--)
                shed(theme, [x, effect.level, y], CRACK.snaps);
            return follow;
        },
    };
}
