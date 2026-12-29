import * as THREE from 'three/webgpu';
import {
    abs,
    cos,
    float,
    min,
    positionGeometry,
    select,
    sin,
    uv,
    varying,
    vec2,
    vec3,
} from 'three/tsl';
import type { Theme } from '../renderer.ts';
import { ramp } from './colorRamp.ts';
import type { ReusedFour } from './instances.ts';
import { createFour, createLayer, four, setFour, setRgb } from './instances.ts';
import type { Stage } from './stage.ts';
import type { SwungWeapon } from './sweeps.ts';
import { ROLL_SECONDS, secondsUntil, secondsUntilPush, secondsUntilThrust } from './sweeps.ts';

type Value = THREE.Node<'float'>;

/** Where a push begins that rolls out over a circle: at one point, or at two side by side, as of two hooves. */
export interface PushSource {
    /** How far behind the middle of the circle, and how far each of two is from the line between them, in metres. */
    behind: number;
    apart: number;
    height: number;
    /** 1 if all of it goes the way that it faces, and 0 if it goes out to all sides alike. */
    straight: number;
}

/** What is swept over, which way, and by what. */
type SweptShape =
    /** A slice, by its full angle: around to the right (1) or to the left (-1), or straight ahead, as a punch does. */
    (
        | { arc: number; width?: undefined; way: 1 | -1 | 'ahead' }
        /** A lane, by its width in metres. */
        | { width: number; arc?: undefined; way: 'ahead' }
    ) & { weapon: Readonly<SwungWeapon> };
/** A circle around its place. */
type PushedShape = { way: 'out'; source: PushSource };

interface SweptPlace {
    x: number;
    y: number;
    facing: number;
    /** How far it reaches. */
    radius: number;
    theme: Theme;
    seed: number;
    /** How much there is of it, where 1 is that of a swing alone. */
    strength: number;
}
/** The ground that a weapon hits as it swings or is thrust, exactly. */
export type WeaponArea = SweptShape & SweptPlace;
/** The same for anything that sweeps or rolls over it. */
export type SweptArea = WeaponArea | (PushedShape & SweptPlace);

/** How much ground it is, in square metres. */
export const measureArea = (area: SweptArea): number => {
    const { radius } = area;
    if (area.way === 'out') return Math.PI * radius ** 2;
    return area.width === undefined ? (area.arc / 2) * radius ** 2 : area.width * radius;
};

/** Somewhere on it, as likely in one place as in another. */
export function pickSpotIn(area: SweptArea): { x: number; y: number } {
    const { x, y, facing, radius } = area;
    const aside = Math.random() - 0.5;
    if (area.way !== 'out' && area.width !== undefined) {
        const [ahead, right] = [Math.random() * radius, aside * area.width];
        const [dx, dy] = [Math.cos(facing), Math.sin(facing)];
        return { x: x + dx * ahead - dy * right, y: y + dy * ahead + dx * right };
    }
    const angle = facing + aside * (area.way === 'out' ? Math.PI * 2 : area.arc);
    const out = Math.sqrt(Math.random()) * radius;
    return { x: x + Math.cos(angle) * out, y: y + Math.sin(angle) * out };
}

/** What shaders are told of the way, besides 1 and -1. */
const WAYS = { slice: 0, lane: 2, circle: 3 } as const;

/** Numbers may come out a little off between the corners of a triangle. */
const isWay = (way: Value, which: number) => abs(way.sub(which)).lessThan(0.5);

type Numbers = [ReusedFour, ReusedFour];
/** Fills in what shaders are told of the shape and of what sweeps over it, see `readArea`. */
function writeShape([shape, by]: Numbers, area: SweptArea, strength: number): void {
    const { radius, seed } = area;
    if (area.way === 'out') {
        const { behind, apart, height, straight } = area.source;
        setFour(shape, radius, apart, WAYS.circle, seed);
        setFour(by, behind, height, straight, strength);
        return;
    }
    const { way, weapon, width } = area;
    const straight = width === undefined ? WAYS.slice : WAYS.lane;
    setFour(shape, radius, width ?? area.arc, way === 'ahead' ? straight : way, seed);
    setFour(by, weapon.reach, weapon.height, weapon.passed, strength);
}

/** How much longer a push takes to get to what is behind it, as it goes the other way. */
const LATE_BEHIND = 0.9;

/** How far the sides of a lane stay behind its middle at its end, as a part of its width. */
const POINTED = 0.22;
/** Metres in which a lane comes in at its user, so that it doesn't begin with a line. */
const BEGINS = 0.6;

const NAMES = ['place', 'shape', 'weapon', 'hot', 'main'];
/** Corners along the way of a swing, and from its user outwards. */
const CORNERS = [40, 14] as const;
const WHOLE_TURN = Math.PI * 1.98;

/** A place in a swept area, for what is painted there. All in metres and seconds. */
export interface SweptSpot {
    /** On the ground: ahead of the user, and to their right. */
    ground: THREE.Node<'vec2'>;
    /** Which way it was swept, and across that. */
    flow: THREE.Node<'vec2'>;
    /** How far from the user, and the same as a part of the whole reach. */
    out: Value;
    part: Value;
    /** How far it is from the closer side of the area. */
    toSide: Value;
    /** How far along the way of a swing it is from where that begins or ends, also for a whole turn. */
    toEnd: Value;
    /** Since it was swept over. Below 0 before that. */
    since: Value;
    /** The same as a part of its time there, from 0 to 1. */
    aged: Value;
    seed: Value;
    /** 1 for a thrust and 0 for a swing. */
    isAhead: Value;
    /** How far it is from where the area ends. */
    toEdge: Value;
    /** How far the front of a thrust stays behind here compared with its middle, so that it is pointed. */
    lags: Value;
    /** For a circle: how far its push looks ahead from here, from 1 to -1 for what is behind where it began. */
    onwards: Value;
}

/** What the shaders of areas read of theirs. `place` is x, z, the angle and the seconds. `shape` is radius, the angle or the width, way and seed. */
export const readArea = () => {
    const [place, shape, weapon] = [four('place'), four('shape'), four('weapon')];
    return {
        ...{ x: place.x, z: place.y, facing: place.z, seconds: place.w },
        ...{ radius: shape.x, seed: shape.w },
        arc: select(isWay(shape.z, WAYS.circle), float(Math.PI * 2), shape.y),
        /** 1 to the right and -1 to the left, and 1 for all that doesn't turn. */
        way: select(isWay(shape.z, -1), float(-1), float(1)),
        /** Straight ahead, whether over a slice or a lane. */
        isAhead: isWay(shape.z, WAYS.slice).or(isWay(shape.z, WAYS.lane)),
        isLane: isWay(shape.z, WAYS.lane),
        isCircle: isWay(shape.z, WAYS.circle),
        /** Of a circle only, see `PushSource`. */
        ...{ behind: weapon.x, apart: shape.y, straight: weapon.z },
        /** How far out and how high the weapon was, how much of the arc it has passed, and how strong all of it is. */
        ...{ reach: weapon.x, height: weapon.y, passed: weapon.z, strength: weapon.w },
    };
};

/** A corner of the mesh: an angle and a distance from the user, and for a lane how far beside its middle it is. */
interface SweptCorner {
    turned: Value;
    beside: Value;
    reaches: Value;
}

/** How a push has got to a place in its circle, so far ahead of the middle and to the right of it. */
export function followPush(ahead: Value, right: Value) {
    const { radius, behind, apart, straight } = readArea();
    // From the closer one of the two points.
    const [x, y] = [ahead.add(behind), abs(right).sub(apart)];
    const away = x.mul(x).add(y.mul(y)).sqrt();
    const onwards = x.div(away.max(0.01));
    const late = onwards
        .oneMinus()
        .mul(LATE_BEHIND / 2)
        .mul(straight)
        .add(1);
    const longest = radius.add(behind).mul(straight.mul(0.35).add(1)).max(0.01);
    const part = away.mul(late).div(longest);
    return { away, onwards, part, until: secondsUntilPush(part) };
}

/** Its corners lie on a slice, a circle or a lane that has rolled out this far, between two distances from the user. */
export function createSweptSpot(lasts: number, stretch: { from: Value; to: Value }) {
    const { seconds, radius, arc, way, seed, isAhead, isLane, isCircle, straight } = readArea();
    const across = positionGeometry.x.add(0.5);
    const wide = across.sub(0.5).mul(arc);
    const turned = select(isLane, float(0), wide.mul(way));
    const beside = select(isLane, wide, float(0));
    const reaches = stretch.from.add(stretch.to.sub(stretch.from).mul(positionGeometry.y.add(0.5)));
    // The corners in between would cut off what is round.
    const outside = float(1).div(cos(arc.div(CORNERS[0]).mul(0.5)));
    const corner: SweptCorner = {
        turned,
        beside,
        reaches: reaches.mul(select(isLane, float(1), outside)),
    };

    const u = uv().x;
    const fromMiddle = varying(corner.reaches);
    const angle = u.sub(0.5).mul(arc);
    const push = followPush(cos(angle).mul(fromMiddle), sin(angle).mul(fromMiddle));
    const out = select(isCircle, push.away, fromMiddle);
    const aside = select(isLane, angle, angle.mul(fromMiddle));
    // From 0 in the middle of a lane to 1 at its sides.
    const sideways = abs(u.sub(0.5)).mul(2);
    const lags = select(isLane, sideways.mul(sideways).mul(arc).mul(POINTED), float(0));
    const part = select(isCircle, push.part, out.add(lags).div(radius.max(0.01)));
    const toEnd = u.oneMinus().min(u).mul(arc);
    const isWhole = arc.greaterThan(WHOLE_TURN).and(isLane.not());
    const toSide = select(
        isLane,
        toEnd,
        select(isWhole, float(9), sin(min(toEnd, Math.PI / 2)).mul(out)),
    );
    // What rolls out over it takes a moment to get there.
    const swung = secondsUntil(u).add(part.mul(part).mul(ROLL_SECONDS * 0.6));
    const swept = select(isAhead, secondsUntilThrust(part), swung);
    const since = seconds.sub(select(isCircle, push.until, swept));
    // A whole turn meets itself where it began, so nothing may differ there between its two ends.
    const along = select(isWhole, abs(angle), u.mul(arc));
    const ground = select(
        isLane,
        vec2(out, aside),
        vec2(cos(angle).mul(fromMiddle), sin(angle).mul(fromMiddle).mul(way)),
    );
    // All that is pushed goes the same way, or straight outwards. Both ends of a circle meet, as those of a whole turn do.
    const isStraight = straight.greaterThan(0.5);
    const pushed = select(isStraight, ground, vec2(out, abs(angle).mul(radius).mul(0.7)));
    // Fanned out a little on the way, as it gets wider.
    const fanned = vec2(pushed.x, pushed.y.div(select(isStraight, out.mul(0.32).add(1), 1)));
    const flow = select(
        isCircle,
        fanned,
        select(isAhead, vec2(out, aside), vec2(along.mul(out), out)),
    );
    const spot: SweptSpot = {
        ...{ ground, flow, onwards: push.onwards },
        ...{ out, part, toSide, since, seed, toEnd: toEnd.mul(out) },
        aged: since.div(lasts).clamp(0, 1),
        isAhead: select(isAhead, float(1), float(0)),
        toEdge: radius.sub(fromMiddle).sub(lags),
        lags,
    };
    return { corner, spot };
}

export const placeCorner = ({ turned, beside, reaches }: SweptCorner, height: Value) => {
    const { x, z, facing } = readArea();
    const angle = facing.add(turned);
    const [ahead, right] = [cos(angle), sin(angle)];
    return vec3(
        x.add(ahead.mul(reaches)).sub(right.mul(beside)),
        height,
        z.add(right.mul(reaches)).add(ahead.mul(beside)),
    );
};

/** Whether a spot is within the area, with soft sides, so that one sees where it ends and yet no line. */
export const isWithin = (
    { toSide, toEdge, out }: SweptSpot,
    uneven: Value = float(0),
    soft = 0.14,
): Value => {
    const { isLane, isCircle } = readArea();
    // The mesh of a lane or a circle ends where it does, so nothing may stray outwards, or that would show.
    const strays = select(isLane.or(isCircle), uneven.min(0), uneven);
    const begins = select(isLane, ramp(0, BEGINS, out.add(uneven)), float(1));
    return ramp(0, soft, toSide.add(strays))
        .mul(ramp(0, soft * 0.7, toEdge.add(strays)))
        .mul(begins);
};

interface Kept {
    born: number;
    area: SweptArea;
    /** When the next one was laid over it. */
    coveredAt: number;
}

/** What is laid this close to where another came from lies over it, in metres. */
const SAME_PLACE = 1;
/** Seconds in which two belong together, as those of two weapons do. */
const TOGETHER = 0.1;
/** How much is left of what lies below, so that many swings in a row don't add up, and in how many seconds the rest goes. */
const COVERED = { left: 0.3, seconds: 0.25 };

const getLeft = (coveredAt: number, clock: number): number => {
    const part = Math.min(1, Math.max(0, clock - coveredAt) / COVERED.seconds);
    return 1 - (1 - COVERED.left) * part * part * (3 - 2 * part);
};

/**
 * Keeps areas for as long as they last, as what was swept stays longer than the swing itself. Call what it returns with a new
 * one. Its weapon may go on moving.
 */
export function keepAreas(
    stage: Stage,
    material: THREE.Material,
    { lasts, order }: { lasts: number; order: number },
) {
    const strip = new THREE.PlaneGeometry(1, 1, ...CORNERS);
    const layer = createLayer(stage.scene, strip, material, NAMES, 64);
    layer.mesh.renderOrder = order;
    let kept: Kept[] = [];
    const [place, shape, by] = [createFour(), createFour(), createFour()];
    const [hot, main] = [createFour(), createFour()];
    stage.layer({
        flush() {
            const { clock } = stage;
            const isOver = ({ born }: Kept) => clock - born > lasts;
            if (kept.some(isOver)) kept = kept.filter((one) => !isOver(one));
            for (const { born, area, coveredAt } of kept) {
                const { x, y, facing, theme, strength } = area;
                writeShape([shape, by], area, strength * getLeft(coveredAt, clock));
                layer.add(
                    setFour(place, x, y, facing, clock - born),
                    shape,
                    by,
                    setRgb(hot, theme.hot),
                    setRgb(main, theme.main),
                );
            }
            layer.flush();
        },
    });
    return (area: SweptArea): void => {
        const { clock } = stage;
        for (const one of kept) {
            const isClose = Math.hypot(one.area.x - area.x, one.area.y - area.y) < SAME_PLACE;
            if (isClose && clock - one.born > TOGETHER)
                one.coveredAt = Math.min(one.coveredAt, clock);
        }
        kept.push({ born: clock, area, coveredAt: Infinity });
    };
}
export type LaySwept = ReturnType<typeof keepAreas>;
