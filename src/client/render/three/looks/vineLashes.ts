import { cos, float, mix, sin, vec3 } from 'three/tsl';
import type * as THREE from 'three/webgpu';
import type { Theme } from '../../renderer.ts';
import { ramp } from '../colorRamp.ts';
import { createFour, setFour, setRgb } from '../instances.ts';
import type { Stage } from '../stage.ts';
import { TAU } from '../stage.ts';
import { EDGE_HEIGHT } from '../sweptAir.ts';
import { rolledOut, secondsUntil, secondsUntilThrust } from '../sweeps.ts';
import { createVineTubes, meander, readVine } from '../vineTubes.ts';
import type { HitView, Lash } from './elementLook.ts';

type Value = THREE.Node<'float'>;

/** The most that there are at once. Whatever hits more than that at once has enough to show. */
export const MOST_VINES = 40;
/** The most that wind around each other. */
const STRANDS = 3;
const CAPACITY = MOST_VINES * STRANDS;

/** How far a vine gets, as a part of how far the attack does, so that its thorns end where that does. */
const REACH = 0.94;
/** As close to the ground as it hangs, in metres. */
const LOWEST = 0.1;

/** How far a vine still swings back and forth after a crack of the whip went through it, in metres. */
const whip = (since: Value, metres: Value, far: number): Value => {
    const later = since.max(0);
    return later
        .mul(-7)
        .exp()
        .mul(sin(later.mul(34).sub(metres.mul(2.6))))
        .mul(ramp(0, 0.05, later))
        .mul(far);
};
/** How far it hangs through by now, some of it more than the rest. */
const sag = (since: Value, metres: Value, seed: Value, far: number): Value => {
    const later = since.max(0);
    return meander(metres, seed, 1.4).mul(0.5).add(0.8).mul(later.mul(later)).mul(far);
};

/** Along the arc of a swing, right behind the weapon: from where that ends out to the edge. */
const createSwung = (stage: Stage) => {
    const vine = readVine();
    const { x, z, facing, seconds, radius, arc, way, seed, reach, height, winds, turned } = vine;
    const metres = arc.mul(radius);
    const since = (part: Value) => seconds.sub(secondsUntil(part));
    return createVineTubes(
        stage,
        {
            ...{ since, metres, pointed: 0.6 },
            thorny: () => float(1),
            at(part) {
                const [along, age] = [part.mul(metres), since(part)];
                const rolled = rolledOut(age);
                const around = along.mul(2.4).add(turned);
                // Those that wind around each other let go at their tips, like the ends of a root.
                const wound = winds.mul(ramp(0.72, 1, part).mul(1.5).add(1));
                const far = mix(reach, radius.mul(REACH), rolled)
                    .add(meander(along, seed, 2.2).mul(0.14).sub(0.1))
                    .add(whip(age, along, 0.13))
                    .add(cos(around).mul(wound))
                    .min(radius);
                const high = mix(height, float(EDGE_HEIGHT), rolled)
                    .add(meander(along, seed.add(2), 3.1).mul(0.1))
                    .add(sin(around).mul(wound))
                    .sub(sag(age, along, seed, 0.42))
                    .max(LOWEST);
                const angle = facing.add(part.sub(0.5).mul(arc).mul(way));
                return vec3(x.add(cos(angle).mul(far)), high, z.add(sin(angle).mul(far)));
            },
        },
        { thorns: 42, capacity: CAPACITY },
    );
};

/** Straight ahead, thorns first, winding as it shoots out. */
const createThrown = (stage: Stage) => {
    const vine = readVine();
    const { x, z, facing, seconds, radius, seed, reach, height, winds, turned } = vine;
    const begins = reach.sub(0.45).min(radius.mul(0.3)).max(0.3);
    const metres = radius.mul(REACH + 0.03).sub(begins);
    const since = (part: Value) =>
        seconds.sub(secondsUntilThrust(begins.add(part.mul(metres)).div(radius)));
    return createVineTubes(
        stage,
        {
            ...{ since, metres, pointed: 0.84 },
            thorny: (part) => ramp(0.6, 0.92, part).mul(1.1).add(0.9),
            at(part) {
                const [along, age] = [part.mul(metres), since(part)];
                const around = along.mul(3.4).add(turned);
                const wound = winds.mul(ramp(0.75, 1, part).mul(1.4).add(1));
                const ahead = begins.add(along);
                const right = meander(along, seed, 2.6)
                    .mul(0.09)
                    .add(whip(age, along, 0.1))
                    .add(cos(around).mul(wound));
                const high = height
                    .sub(ramp(0.75, 0, part).mul(0.5))
                    .sub(ramp(0.7, 1, part).mul(0.2))
                    .add(meander(along, seed.add(2), 3).mul(0.07))
                    .add(sin(around).mul(wound))
                    .sub(sag(age, along, seed, 0.5))
                    .max(LOWEST);
                const [ax, az] = [cos(facing), sin(facing)];
                return vec3(
                    x.add(ax.mul(ahead)).sub(az.mul(right)),
                    high,
                    z.add(az.mul(ahead)).add(ax.mul(right)),
                );
            },
        },
        { thorns: 34, capacity: CAPACITY },
    );
};

/** Seconds that a vine takes to crack down on someone, when it lets go of them, and how long that takes. */
const CRACK = { takes: 0.1, holds: 0.24, opens: 0.4 };
/**
 * How far away from the middle of whoever is hit it coils around them, if they are as large as a person, how often it does,
 * and how much of it comes down before that. In metres.
 */
const COIL = { radius: 0.45, turns: 0.95, comes: 1.4 };

/** Comes down from above and coils around whoever is hit. `radius` is that of the coil. */
const createCracked = (stage: Stage) => {
    const { x, z, facing, seconds, radius, way, seed, height, winds, turned } = readVine();
    const around = COIL.turns * TAU;
    const large = radius.div(COIL.radius);
    const comes = large.mul(COIL.comes);
    const coils = radius.mul(around);
    const metres = comes.add(coils);
    // It gets around them as it comes down, faster and faster.
    const since = (part: Value) => seconds.sub(part.mul(CRACK.takes));
    return createVineTubes(
        stage,
        {
            ...{ since, metres, pointed: 0.6 },
            thorny: () => float(0.7),
            at(part) {
                const along = part.mul(metres);
                const [before, on] = [along.sub(comes).min(0), along.sub(comes).max(0).div(coils)];
                const later = seconds.sub(CRACK.holds).max(0);
                const opened = ramp(0, CRACK.opens, later);
                const down = ramp(0, CRACK.takes, seconds);
                // Lets go by opening its coil, as a spring does.
                // Closer and closer, so that it is no ring.
                const wide = radius
                    .mul(opened.mul(0.35).add(1.2).sub(on.mul(0.55)))
                    .add(meander(along, seed.add(4), 3.3).mul(large).mul(0.07))
                    .add(opened.mul(on).mul(0.25));
                const angle = on.mul(around).mul(opened.mul(-0.5).add(1));
                const wound = along.mul(5).add(turned);
                // Touches them on the side that the blow came from, and comes from there.
                const behind = before.div(comes).negate();
                const ahead = cos(angle).mul(wide.negate()).sub(behind.mul(comes).mul(0.62));
                const right = sin(angle).mul(wide).sub(behind.mul(comes).mul(0.62));
                const arch = behind
                    .mul(behind)
                    .mul(mix(1.5, 0.35, down))
                    .mul(large);
                const high = height
                    .add(arch)
                    .add(on.sub(0.4).mul(-0.6).mul(large))
                    .add(meander(along, seed, 4).mul(0.03))
                    .add(sin(wound).mul(winds))
                    .sub(later.mul(later).mul(0.9))
                    .max(LOWEST);
                const aside = right.add(cos(wound).mul(winds)).mul(way);
                const [ax, az] = [cos(facing), sin(facing)];
                return vec3(
                    x.add(ax.mul(ahead)).sub(az.mul(aside)),
                    high,
                    z.add(az.mul(ahead)).add(ax.mul(aside)),
                );
            },
        },
        { thorns: 26, capacity: CAPACITY },
    );
};

/** Seconds that a vine stays as it is, and in which it then withers, if there are few of them. */
const LASTS = {
    lash: { stays: 0.3, withers: 0.7 },
    crack: { stays: 0.24, withers: 0.42 },
};
/** How much faster one withers for the ones that came after it: a little for a few, and in no time for many. */
const CROWD = { few: 3, many: 9 };
/** Those that begin within so many seconds of each other are of the same attack, and none of them makes room for another. */
const TOGETHER = 0.05;
/** Half as thick as a vine is, in metres. */
const THICK = { light: 0.07, heavy: 0.088, crack: 0.047, heavyCrack: 0.066 };
/** How thick each of those is that wind around each other, and how far they are from their middle, compared with that. */
const STRAND_THICK = [1, 0.82, 0.64] as const;
const WINDS = 0.95;
/** How high a heavy thrust is, compared with its weapon. */
const LOW = 0.75;

const getPace = (after: number): number => 1 + after / CROWD.few + (after / CROWD.many) ** 3;

interface Vine {
    tubes: ReturnType<typeof createVineTubes>;
    lasts: { stays: number; withers: number };
    born: number;
    /** Seconds that it has lived, which go by faster among many. */
    lived: number;
    theme: Theme;
    /** What it is in or around, which may still move. */
    x: number;
    y: number;
    facing: number;
    radius: number;
    arc: number;
    way: 1 | -1;
    reach: number;
    height: number;
    seed: number;
    thick: number;
    winds: number;
    strands: number;
}

/**
 * Vines that strike: along the arc of a swing, straight ahead with a thrust, or around whoever is hit. They stay where they were
 * swung, hang through and wither from their tails. The more of them come after one, the sooner it is gone, so that they
 * never fill the air.
 */
export function createVineLashes(stage: Stage) {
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
    /** The oldest first. */
    let vines: Vine[] = [];
    let last = stage.clock;

    const isOver = ({ lived, lasts }: Vine) => lived >= lasts.stays + lasts.withers;
    const grow = (seconds: number): void => {
        // How many began after this one, and not together with it.
        let next = vines.length;
        for (let index = vines.length - 1; index >= 0; index--) {
            const vine = vines[index]!;
            while (next > index + 1 && vines[next - 1]!.born - vine.born > TOGETHER) next--;
            vine.lived += seconds * getPace(vines.length - next);
        }
        if (vines.some(isOver)) vines = vines.filter((vine) => !isOver(vine));
    };
    const draw = (vine: Vine): void => {
        const { tubes, lasts, theme, seed, thick, strands } = vine;
        const { place, shape, begins, state, hot, main } = written;
        const withered = Math.max(0, vine.lived - lasts.stays) / lasts.withers;
        setFour(place, vine.x, vine.y, vine.facing, stage.clock - vine.born);
        setRgb(hot, theme.hot);
        setRgb(main, theme.main);
        for (let strand = 0; strand < strands; strand++) {
            const own = thick * STRAND_THICK[strand]!;
            // Alike, or they would not wind around the same middle.
            setFour(shape, vine.radius, vine.arc, vine.way, seed);
            setFour(begins, vine.reach, vine.height, own, vine.winds);
            setFour(state, withered, seed + (strand / strands) * TAU, 0, 0);
            tubes.add(place, shape, begins, state, hot, main);
        }
    };
    stage.layer({
        flush() {
            const { clock } = stage;
            grow(Math.max(0, clock - last));
            last = clock;
            for (const vine of vines) draw(vine);
            for (const tubes of layers) tubes.flush();
        },
    });
    const keep = (vine: Omit<Vine, 'born' | 'lived'>): Vine | undefined => {
        if (vines.length >= MOST_VINES) return undefined;
        const kept = { ...vine, born: stage.clock, lived: 0 };
        vines.push(kept);
        return kept;
    };

    return {
        /** Along with a weapon, wherever that goes. */
        lash: (lash: Lash): void => {
            const { x, y, facing, radius, arc = 0, way, weapon, theme, seed, isHeavy } = lash;
            keep({
                tubes: way === 'ahead' ? thrown : swung,
                lasts: LASTS.lash,
                ...{ theme, x, y, facing, radius, arc, seed },
                way: way === 'ahead' ? 1 : way,
                reach: weapon.reach,
                // A heavy thrust also takes its user along, who would run into it.
                height: weapon.height * (isHeavy && way === 'ahead' ? LOW : 1),
                thick: isHeavy ? THICK.heavy : THICK.light,
                // A single one that is thrust winds as well, as if around the weapon.
                winds: isHeavy ? THICK.heavy * WINDS : way === 'ahead' ? THICK.light : 0,
                strands: isHeavy ? STRANDS : 1,
            });
        },
        /** Onto someone. Call what it returns with where they are by now. */
        crack(
            effect: HitView,
            { seed, isHeavy }: { seed: number; isHeavy: boolean },
        ): (hit: HitView) => void {
            const { theme, position, level, facing } = effect;
            // As wide as whoever it goes around, however large the rest of the hit is.
            const size = stage.findSize(effect);
            const radius = COIL.radius * size;
            const vine = keep({
                tubes: cracked,
                lasts: LASTS.crack,
                ...{ theme, facing, seed, radius, arc: 0, reach: 0, height: level },
                x: position.x + Math.cos(facing) * radius,
                y: position.y + Math.sin(facing) * radius,
                way: Math.random() < 0.5 ? 1 : -1,
                thick: (isHeavy ? THICK.heavyCrack : THICK.crack) * Math.sqrt(size),
                winds: isHeavy ? THICK.heavyCrack * WINDS * size : 0,
                strands: isHeavy ? 2 : 1,
            });
            return (now) => {
                if (!vine) return;
                vine.x = now.position.x + Math.cos(facing) * radius;
                vine.y = now.position.y + Math.sin(facing) * radius;
                vine.height = now.level;
            };
        },
    };
}
