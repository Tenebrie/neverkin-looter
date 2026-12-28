import type * as THREE from 'three/webgpu';
import { float, mix, select, vec2 } from 'three/tsl';
import { ramp } from './colorRamp.ts';
import type { FloorPaint } from './floorPaint.ts';
import { createFloorMaterial } from './floorPaint.ts';
import { four } from './instances.ts';
import type { Stage } from './stage.ts';
import type { LaySwept, SweptSpot } from './sweptAreas.ts';
import { createSweptSpot, isWithin, keepAreas, placeCorner, readArea } from './sweptAreas.ts';

type Value = THREE.Node<'float'>;

/** A place in it, with what most traces go by. */
export interface TraceSpot extends SweptSpot {
    /** Uneven in four sizes, from the largest to the smallest, see `createFloorNoise`. */
    noise: THREE.Node<'vec4'>;
    /** The same, but drawn out along the way of the weapon, as whatever it sweeps along lies. */
    swept: THREE.Node<'vec4'>;
    /** 1 as it is swept, and gone soon after. */
    fresh: Value;
    hot: THREE.Node<'vec3'>;
    main: THREE.Node<'vec3'>;
}

/** What an element leaves on the floor below a swing or a thrust. */
export interface TraceLook {
    /** Seconds that it stays. */
    lasts: number;
    /** How far its sides stray, in metres. */
    strays: number;
    paint: (spot: TraceSpot) => FloorPaint;
}

/** How strong it is of a light attack, which are many. Enough to see where they hit, and not more than who stands there. */
export const TRACE = 0.8;

/** Seconds in which most of the wind of a weapon is over. */
const GUST = 0.13;

/**
 * The floor that a swing or a thrust hits, all of it and nothing else: wind presses on it and drives dust along, and
 * then it shows a trace of what the weapon is made of.
 */
export function createSweptFloor(stage: Stage, { lasts, strays, paint }: TraceLook): LaySwept {
    const material = createFloorMaterial();
    const { radius, reach, strength, seed, facing, x, z, isLane, isCircle } = readArea();
    const { corner, spot } = createSweptSpot(lasts, {
        from: reach.mul(select(isLane.or(isCircle), 0, 0.3)),
        to: radius,
    });
    material.positionNode = placeCorner(corner, float(0.024));

    const { flow, since, aged, ground } = spot;
    const own = vec2(seed.mul(1.7).add(x), seed.mul(3.1).add(z).add(facing));
    const noise = stage.floorNoise.at(ground.add(own));
    // It is driven outwards, or ahead, for a moment, and then lies still.
    const driven = since.max(0).mul(-9).exp().oneMinus().mul(0.5);
    const moved = select(
        spot.isAhead.greaterThan(0.5).or(isCircle),
        vec2(driven, 0),
        vec2(driven, driven.mul(0.6)),
    );
    const swept = stage.floorNoise.at(flow.sub(moved).mul(vec2(0.3, 1.5)).add(own));
    const fresh = since.max(0).div(GUST).negate().exp();
    const [hot, main] = [four('hot').xyz, four('main').xyz];
    const painted = paint({ ...spot, noise, swept, fresh, hot, main });

    // Pressed down where the gust is, and lighter around that, where dust is on its way.
    const lines = ramp(-0.05, 0.35, swept.x.mul(0.7).add(swept.z.mul(0.5)));
    const pressed = fresh.mul(lines.mul(0.5).add(0.12));
    const dust = ramp(0.05, 0.4, swept.y.add(swept.w.mul(0.4)))
        .mul(ramp(0.05, 0.25, since))
        .mul(since.mul(-4).exp());
    const isThere = ramp(0, 0.03, since).mul(isWithin(spot, noise.x.add(noise.y).mul(strays)));
    const left = ramp(1, 0.4, aged).mul(isThere).mul(strength.clamp(0, 1));
    // What a push drives before it is left lying at the edge of its circle.
    const bank = select(isCircle, ramp(0.42, 0.06, spot.toEdge), float(0))
        .mul(lines.mul(0.6).add(0.4))
        .mul(since.max(0).mul(-3.2).exp());
    const wind = pressed.negate().add(dust.mul(0.35)).add(bank.mul(0.5)).add(1);
    material.colorNode = painted.light.add(main.mul(bank).mul(0.22)).mul(left);
    material.opacityNode = mix(1, painted.floor.mul(wind), left);
    return keepAreas(stage, material, { lasts, order: -4 });
}
