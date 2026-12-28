import type * as THREE from 'three/webgpu';
import { abs, cos, float, max, min, mix, select, sin, uv, vec2 } from 'three/tsl';
import { ramp } from './colorRamp.ts';
import { createSheerMaterial, four } from './instances.ts';
import type { Stage } from './stage.ts';
import { passedAfter, rolledOut, secondsUntil, secondsUntilThrust, thrustAfter } from './sweeps.ts';
import type { LaySwept } from './sweptAreas.ts';
import {
    createSweptSpot,
    followPush,
    isWithin,
    keepAreas,
    placeCorner,
    readArea,
} from './sweptAreas.ts';

type Value = THREE.Node<'float'>;

/** What the air between a weapon and the edge of its attack looks like, as what the attack is made of moves it. */
export interface AirGrain {
    /** How many streaks are side by side in a metre. */
    fine: number;
    /** How often they are torn, from 0 for never to 1. */
    torn: number;
    /** How far they sway, in metres. */
    sways: number;
    /** How much of it there is, from 0 to 1. */
    much: number;
    /** How bright it is where it is new: 0 for its own colour only, and 1 for white-hot. */
    hot: number;
}

/** How fine the threads are that every streak is made of, as `AirGrain.fine` is. */
const THREADS = 34;
/** Seconds that it stays. */
const LASTS = 0.42;
/** How high above the ground the edge of an attack is. So low that it is seen where it hits. */
export const EDGE_HEIGHT = 0.55;
/** The same for what slides off a thrust, and how quickly it does, per second. */
const LOWEST = 0.12;
const SLIDES = 13;
/** How high a push lifts the air in front of it, in metres. */
const CREST = 0.5;

/**
 * The air that a weapon takes along: thin streaks from the blade to the edge. Behind a swing they roll outwards after it. A
 * thrust pushes them apart, and they slide off along both sides of the weapon until they are as wide as what it hits. A push
 * drives them before it over all of a circle.
 */
export function createSweptAir(
    stage: Stage,
    { fine, torn, sways, much, hot: heat }: AirGrain,
): LaySwept {
    const material = createSheerMaterial();
    const area = readArea();
    const { seconds, radius, reach, height, passed, way, strength, seed } = area;
    const { isAhead, isLane, isCircle, straight } = area;
    // A lane is as wide at its user as at its end, so more of it is seen there.
    const swungFrom = select(isAhead, reach.mul(select(isLane, 0.25, 0.45)), reach.mul(0.6));
    const from = select(isCircle, float(0), swungFrom);
    const to = select(isAhead, max(radius.mul(thrustAfter(seconds)), reach), radius);
    const { corner, spot } = createSweptSpot(LASTS, { from, to });
    const sinceCorner = seconds.sub(secondsUntil(corner.turned.div(area.arc).mul(way).add(0.5)));
    const rolled = select(isAhead.or(isCircle), 1, rolledOut(sinceCorner));
    // Only as far out as it has rolled, which makes it a spiral that begins at the weapon.
    const reaches = min(corner.reaches, mix(reach, radius, rolled).max(from));
    const outer = reaches.sub(reach).div(radius.sub(reach).max(0.1)).clamp(0, 1);
    // What a thrust pushes aside sinks as it slides off, down to the ground that is hit.
    const pushedFor = seconds.sub(secondsUntilThrust(reaches.div(radius.max(0.01)))).max(0);
    const sunk = pushedFor.mul(-SLIDES).exp().oneMinus();
    // A push falls off from where it began, and what it drives before it is lifted as it passes.
    const push = followPush(
        cos(corner.turned).mul(corner.reaches),
        sin(corner.turned).mul(corner.reaches),
    );
    const late = seconds.sub(push.until).mul(17);
    const crest = late.mul(late).negate().exp().mul(CREST);
    const fallen = mix(LOWEST, height, push.away.mul(-1.3).exp()).add(crest);
    const swept = select(isAhead, mix(height, LOWEST, sunk), mix(height, EDGE_HEIGHT, outer));
    material.positionNode = placeCorner({ ...corner, reaches }, select(isCircle, fallen, swept));

    const { flow, part, since, aged } = spot;
    const own = seed.mul(1.7);
    const sway = stage.floorNoise.at(flow.mul(0.6).add(own)).x.mul(sways).mul(aged.add(0.25));
    const read = (along: Value, across: Value, slides: Value) => {
        const at = vec2(
            along.mul(0.15 + torn * 0.4).add(own),
            across
                .add(sway)
                .mul(fine * 0.3)
                .add(slides),
        );
        const broad = stage.floorNoise.at(at);
        // Threads within them, so that wide ones have no plain surface.
        const thin = stage.floorNoise.at(at.mul(vec2(1.7, THREADS / fine)).add(0.37));
        const body = ramp(
            -0.08,
            0.42,
            broad.x.mul(0.5).add(broad.y.mul(0.55)).add(thin.y.mul(0.35)),
        );
        return body.mul(ramp(-0.35, 0.3, thin.x.mul(0.5).add(thin.z.mul(0.6))));
    };

    // Behind a swing.
    const { x: along, y: across } = flow;
    const streaks = read(along, across, since.mul(-1.4));
    // Thickest behind the edge, and again by the weapon. One sees through it in between.
    const dense = ramp(0.45, 0.95, part)
        .mul(0.75)
        .add(ramp(0.55, 0.15, part).mul(0.35))
        .add(0.3);
    // By the weapon it goes by where that is by now, and further out by how far the swing has got.
    const u = uv().x;
    const head = mix(passed, passedAfter(seconds), ramp(0.2, 0.9, part));
    const isThere = ramp(0, 0.05, head.sub(u));
    const front = ramp(0.16, 0, head.sub(u)).mul(isThere);
    const behind = streaks
        .mul(0.85)
        .add(0.13)
        .mul(dense)
        .add(front.mul(streaks.mul(0.6).add(0.25)));
    // Every streak begins and ends somewhere else.
    const ends = ramp(0, 0.3, spot.toEnd.add(streaks.mul(0.4)).sub(0.2));
    const swung = behind.mul(isThere).mul(ends);

    // On both sides of a thrust.
    const aside = abs(across);
    const half = spot.toSide.add(aside);
    const spread = since.max(0).mul(-SLIDES).exp().oneMinus().mul(half);
    const off = aside.sub(spread);
    const bow = ramp(0.1, 0, abs(off)).mul(ramp(0, 0.02, since));
    const wake = ramp(0.03, -0.04, off).mul(ramp(-0.9, 0.05, off));
    // The same streaks for what is pushed out over a circle, which has none of its own to save the work.
    const { onwards } = spot;
    const slides = read(
        select(isCircle, along.sub(since.mul(3.2)), along.sub(since.mul(3))),
        select(isCircle, across, aside.sub(spread)),
        float(0),
    );
    const begins = ramp(0, 0.7, along.sub(from));
    const pushed = bow
        .mul(slides.mul(0.8).add(0.4))
        .add(wake.mul(slides.mul(0.9).add(0.12)))
        .mul(begins);

    // Thickest ahead, where it goes, and only a breath of it behind. It banks up at the edge, which stays to be seen.
    const isPushed = ramp(0, 0.012, since);
    const crested = since.max(0).mul(-17).exp().mul(isPushed);
    const facing = mix(float(1), ramp(-0.55, 0.8, onwards).mul(1.35).add(0.06), straight);
    const banked = ramp(0.5, 0.05, spot.toEdge).mul(0.55);
    const driven = slides
        .mul(0.8)
        .add(0.06)
        .add(crested.mul(slides.mul(0.7).add(0.45)))
        .mul(facing)
        .add(banked.mul(slides.mul(0.7).add(0.3)).mul(facing.mul(0.6).add(0.4)))
        .mul(isPushed)
        .mul(ramp(0, 0.4, spot.out));

    const fades = aged.oneMinus().max(0).pow(1.7);
    const shown = select(isCircle, driven, select(isAhead, pushed, swung))
        .mul(isWithin(spot, float(0), 0.05))
        .mul(fades)
        .mul(much);
    const [hot, main] = [four('hot').xyz, four('main').xyz];
    const glow = shown.mul(strength).clamp(0, 1);
    material.colorNode = mix(
        main,
        hot,
        select(isCircle, crested, max(front, bow))
            .mul(heat)
            .add(streaks.mul(heat * 0.4))
            .clamp(0, 1),
    ).mul(glow);
    material.opacityNode = glow.mul(0.6);
    return keepAreas(stage, material, { lasts: LASTS, order: 4 });
}
