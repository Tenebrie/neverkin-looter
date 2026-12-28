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
import { createFour, createLayer, four, setFour, setRgb } from './instances.ts';
import type { Stage } from './stage.ts';
import type { SwungWeapon } from './sweeps.ts';
import { ROLL_SECONDS, secondsUntil, secondsUntilThrust } from './sweeps.ts';

type Value = THREE.Node<'float'>;

/** The ground that a swing or a thrust hits, exactly. */
export interface SweptArea {
    x: number;
    y: number;
    facing: number;
    radius: number;
    /** The full angle. */
    arc: number;
    /** Which way it is swept: around to the right (1) or to the left (-1), or straight ahead. */
    way: 1 | -1 | 'ahead';
    weapon: Readonly<SwungWeapon>;
    theme: Theme;
    seed: number;
    /** How much there is of it, where 1 is that of a swing alone. */
    strength: number;
}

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
}

/** What the shaders of areas read of theirs. `place` is x, z, the angle and the seconds. `shape` is radius, arc, way and seed. */
export const readArea = () => {
    const [place, shape, weapon] = [four('place'), four('shape'), four('weapon')];
    return {
        ...{ x: place.x, z: place.y, facing: place.z, seconds: place.w },
        ...{ radius: shape.x, arc: shape.y, way: shape.z, seed: shape.w },
        /** How far out and how high the weapon was, how much of the arc it has passed, and how strong all of it is. */
        ...{ reach: weapon.x, height: weapon.y, passed: weapon.z, strength: weapon.w },
    };
};

/** Its corners lie on a slice that has rolled out this far, between two distances from the user. */
export function createSweptSpot(lasts: number, stretch: { from: Value; to: Value }) {
    const { seconds, radius, arc, way, seed } = readArea();
    const across = positionGeometry.x.add(0.5);
    const isAhead = way.equal(0);
    const turned = across
        .sub(0.5)
        .mul(arc)
        .mul(select(isAhead, 1, way));
    const reaches = stretch.from.add(stretch.to.sub(stretch.from).mul(positionGeometry.y.add(0.5)));
    // The corners in between would cut off what is round.
    const outside = float(1).div(cos(arc.div(CORNERS[0]).mul(0.5)));
    const corner = { turned, reaches: reaches.mul(outside) };

    const u = uv().x;
    const out = varying(corner.reaches);
    const angle = u.sub(0.5).mul(arc);
    const part = out.div(radius.max(0.01));
    const toEnd = u.oneMinus().min(u).mul(arc);
    const isWhole = arc.greaterThan(WHOLE_TURN);
    const toSide = select(isWhole, float(9), sin(min(toEnd, Math.PI / 2)).mul(out));
    // What rolls out over it takes a moment to get there.
    const swung = secondsUntil(u).add(part.mul(part).mul(ROLL_SECONDS * 0.6));
    const since = seconds.sub(select(isAhead, secondsUntilThrust(part), swung));
    const aside = angle.mul(out);
    // A whole turn meets itself where it began, so nothing may differ there between its two ends.
    const along = select(isWhole, abs(angle), u.mul(arc));
    const spot: SweptSpot = {
        ground: vec2(
            cos(angle).mul(out),
            sin(angle)
                .mul(out)
                .mul(select(isAhead, 1, way)),
        ),
        flow: select(isAhead, vec2(out, aside), vec2(along.mul(out), out)),
        ...{ out, part, toSide, since, seed, toEnd: toEnd.mul(out) },
        aged: since.div(lasts).clamp(0, 1),
        isAhead: select(isAhead, float(1), float(0)),
    };
    return { corner, spot };
}

export const placeCorner = (
    { turned, reaches }: { turned: Value; reaches: Value },
    height: Value,
) => {
    const { x, z, facing } = readArea();
    const angle = facing.add(turned);
    return vec3(x.add(cos(angle).mul(reaches)), height, z.add(sin(angle).mul(reaches)));
};

/** Whether a spot is within the area, with soft sides, so that one sees where it ends and yet no line. */
export const isWithin = (
    { toSide, out }: SweptSpot,
    uneven: Value | number = 0,
    soft = 0.14,
): Value => {
    const { radius } = readArea();
    return ramp(0, soft, toSide.add(uneven)).mul(ramp(0, soft * 0.7, radius.sub(out).add(uneven)));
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
    const [place, shape, weapon] = [createFour(), createFour(), createFour()];
    const [hot, main] = [createFour(), createFour()];
    stage.layer({
        flush() {
            const { clock } = stage;
            const isOver = ({ born }: Kept) => clock - born > lasts;
            if (kept.some(isOver)) kept = kept.filter((one) => !isOver(one));
            for (const { born, area, coveredAt } of kept) {
                const {
                    x,
                    y,
                    facing,
                    radius,
                    arc,
                    way,
                    seed,
                    theme,
                    strength,
                    weapon: from,
                } = area;
                layer.add(
                    setFour(place, x, y, facing, clock - born),
                    setFour(shape, radius, arc, way === 'ahead' ? 0 : way, seed),
                    setFour(
                        weapon,
                        from.reach,
                        from.height,
                        from.passed,
                        strength * getLeft(coveredAt, clock),
                    ),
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
