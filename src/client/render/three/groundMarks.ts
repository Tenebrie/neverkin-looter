import * as THREE from 'three/webgpu';
import {
    abs,
    atan,
    cos,
    float,
    fract,
    max,
    min,
    mix,
    mx_noise_float,
    positionGeometry,
    select,
    sin,
    uv,
    varying,
    vec2,
    vec3,
} from 'three/tsl';
import type { AreaView } from '../renderer.ts';
import { EFFECT_SECONDS } from '../renderer.ts';
import type { Four } from './instances.ts';
import { createLayer, four, createGlowingMaterial } from './instances.ts';
import { ramp } from './colorRamp.ts';
import { ROLL_SECONDS, secondsUntil } from './sweeps.ts';

const TAU = Math.PI * 2;

/**
 * Flat shapes on the floor. `place` is x, z, radius and angle. The middle of the shape is at (0, 0)
 * in `point`, and its edge is at distance 1.
 */
function createGroundLayer(
    scene: THREE.Scene,
    height: number,
    names: string[],
    capacity: number,
    paint: (point: THREE.Node<'vec2'>) => {
        color: THREE.Node<'vec3'>;
        opacity: THREE.Node<'float'>;
    },
    blending: THREE.Blending = THREE.AdditiveBlending,
) {
    const material = new THREE.MeshBasicNodeMaterial({
        transparent: true,
        depthWrite: false,
        blending,
    });
    const place = four('place');
    const corner = positionGeometry.xy.mul(2);
    const turned = vec2(
        corner.x.mul(cos(place.w)).sub(corner.y.mul(sin(place.w))),
        corner.x.mul(sin(place.w)).add(corner.y.mul(cos(place.w))),
    ).mul(place.z);
    material.positionNode = vec3(place.x.add(turned.x), height, place.y.add(turned.y));
    material.side = THREE.DoubleSide;
    const { color, opacity } = paint(uv().mul(2).sub(1));
    material.colorNode = color;
    material.opacityNode = opacity;
    const shape = new THREE.PlaneGeometry(1, 1);
    return createLayer(scene, shape, material, ['place', ...names], capacity);
}

/** How far a lane's rim reaches, as that of a circle with this radius. */
const LANE_RIM = 3;

/** What `createAreas` wants to know about one: its place, and its `shape`. */
export const describeAreaShape = ({
    position,
    radius,
    facing,
    arc = 0,
    width = 0,
    opacity,
}: AreaView): [place: Four, shape: Four] => [
    [position.x, position.y, radius, facing],
    // A lane that has no length yet has no shape either.
    [arc, opacity, width / 2 / Math.max(0.01, radius), radius / LANE_RIM],
];

/**
 * Attack areas. `shape` is the angle of a slice, the opacity, and for a lane half its width and how much finer
 * its rim is, both by its length.
 */
export const createAreas = (scene: THREE.Scene) =>
    createGroundLayer(
        scene,
        0.03,
        ['shape', 'tint'],
        512,
        (point) => {
            const shape = four('shape');
            const distance = point.length();
            const angle = abs(atan(point.y, point.x));
            const isSlice = shape.x.lessThan(TAU - 0.01);
            const toSide = select(
                isSlice,
                select(
                    angle.lessThan(shape.x.mul(0.5)),
                    sin(min(shape.x.mul(0.5).sub(angle), Math.PI / 2)).mul(distance),
                    float(-1),
                ),
                float(1),
            );
            const isLane = shape.z.greaterThan(0);
            const toEdge = min(min(point.x, point.x.oneMinus()), shape.z.sub(abs(point.y)));
            const inside = select(isLane, toEdge.mul(shape.w), min(distance.oneMinus(), toSide));
            const rim = ramp(0.07, 0.015, inside).mul(1.6);
            const out = select(isLane, point.x, distance);
            const fill = mix(0.35, 1, out.mul(out));
            return {
                color: four('tint').xyz.mul(rim.add(1)),
                opacity: shape.y.mul(fill.add(rim)).mul(ramp(0, 0.015, inside)),
            };
        },
        THREE.NormalBlending,
    );

/** How far the light of a shockwave reaches back from its front at most, and how soft that front is, by its radius. */
const WAKE = 0.55;
const FRONT = 0.07;

/**
 * Shockwaves: light that rolls outwards, in rays of different lengths that trail behind its front. `state` is progress,
 * a seed and brightness. Many may overlap, so only the glowing band is drawn, and its noise is worked out at the
 * corners of its triangles instead of at every pixel.
 */
export function createRings(scene: THREE.Scene) {
    const place = four('place');
    const state = four('state');
    const material = createGlowingMaterial();

    const turn = positionGeometry.x.add(0.5).mul(TAU);
    const direction = vec2(cos(turn), sin(turn));
    const front = state.x.oneMinus().max(0).pow(3).oneMinus().mul(0.95);
    const noise = (fine: number, shift: number) =>
        mx_noise_float(vec3(direction.mul(fine), state.y.add(shift).add(front)));
    // It bulges here and there, but never further than its radius.
    const outside = front.mul(noise(1.6, 0).mul(0.09).add(noise(5, 7).mul(0.06)).add(0.94));
    const distance = max(outside.sub(mix(WAKE, -FRONT, positionGeometry.y.add(0.5))), 0);
    const at = direction.mul(distance).mul(place.z);
    material.positionNode = vec3(place.x.add(at.x), 0.06, place.y.add(at.y));

    const behind = varying(outside.sub(distance));
    const ray = varying(noise(9, 3).mul(0.55).add(0.5).clamp(0, 1));
    const patch = varying(noise(1.3, 11).mul(0.8).add(0.75).clamp(0.2, 1));
    const wake = ramp(mix(0.14, WAKE, ray), 0, behind)
        .max(0)
        .pow(2);
    const band = ramp(-FRONT, FRONT * 0.6, behind).mul(wake);
    material.colorNode = mix(four('main').xyz, four('hot').xyz, band.mul(ray).max(0).pow(2));
    material.opacityNode = band
        .mul(ray.mul(0.9).add(0.35))
        .mul(patch)
        .mul(state.x.oneMinus().max(0).pow(1.5))
        .mul(state.z);

    const strip = new THREE.PlaneGeometry(1, 1, 256, 1);
    return createLayer(scene, strip, material, ['place', 'state', 'hot', 'main'], 256);
}

/**
 * Light that wells up out of the ground and soaks back into it, in veins that flow towards the middle. `state` is
 * progress, a seed and brightness.
 */
export const createWells = (scene: THREE.Scene) =>
    createGroundLayer(scene, 0.05, ['state', 'hot', 'main'], 32, (point) => {
        const state = four('state');
        const [progress, seed] = [state.x, state.y];
        const inward = point.mul(progress.mul(0.7).add(1));
        const warp = mx_noise_float(vec3(inward.mul(2.2), seed.add(progress)));
        const flowing = vec3(inward.mul(3.6).add(warp.mul(1.3)), seed.sub(progress.mul(1.4)));
        const veins = abs(mx_noise_float(flowing)).mul(1.5).oneMinus().max(0).pow(4);
        const uneven = point.length().add(warp.mul(0.16));
        const opened = progress.mul(5).clamp(0, 1).oneMinus().max(0).pow(3).oneMinus();
        const pool = ramp(opened, opened.mul(0.45), uneven).mul(ramp(1, 0.9, point.length()));
        // The veins stay a little longer than the light between them.
        const left = progress.oneMinus();
        const light = veins.mul(left.max(0).pow(1.2)).add(left.max(0).pow(2.5).mul(0.28));
        return {
            color: mix(four('main').xyz, four('hot').xyz, veins.mul(0.7)),
            opacity: light.mul(pool).mul(state.z),
        };
    });

/**
 * The ground under a blade that swings: all of its slice, brightest where it is strongest. `shape` is the angle, the
 * part of the radius where that begins, and which way it goes: 1 or -1. `state` is progress, a seed and brightness.
 */
export const createSweptGround = (scene: THREE.Scene) =>
    createGroundLayer(scene, 0.07, ['shape', 'state', 'hot', 'main'], 64, (point) => {
        const [shape, state] = [four('shape'), four('state')];
        const distance = point.length();
        const angle = atan(point.y, point.x);
        // From 0 where the blade begins to 1 where it ends.
        const along = angle.mul(shape.z).div(max(shape.x, 0.01)).add(0.5);
        // It fades towards both sides, so that no straight line shows where the slice ends. A whole circle has no sides.
        const side = mix(0.3, 0.02, ramp(TAU * 0.75, TAU * 0.95, shape.x));
        const inside = ramp(0, side, along)
            .mul(ramp(1, side.oneMinus(), along))
            .mul(ramp(1, 0.985, distance));
        // It comes from below the blade that rolls out over it.
        const rolls = distance.mul(distance).mul(ROLL_SECONDS * 0.6);
        const since = state.x.mul(EFFECT_SECONDS.slash).sub(secondsUntil(along)).sub(rolls);
        const swept = ramp(0, 0.012, since);
        const tip = ramp(0.03, 0, since).mul(swept).mul(distance);
        const streaks = mx_noise_float(vec3(distance.mul(14), angle.mul(1.5), state.y));
        const isEdge = ramp(shape.y.sub(0.015), shape.y.add(0.015), distance);
        const lines = ramp(0.022, 0.006, abs(distance.sub(shape.y)))
            .mul(0.7)
            .add(ramp(0.95, 0.985, distance));
        const fill = mix(0.3, 0.65, isEdge).mul(streaks.mul(0.7).add(0.9));
        return {
            color: mix(four('main').xyz, four('hot').xyz, lines.add(tip.mul(0.6)).clamp(0, 1)),
            opacity: fill
                .add(lines)
                .add(tip.mul(0.6))
                .mul(swept)
                .mul(inside)
                .mul(state.x.oneMinus().max(0).pow(1.3))
                .mul(state.z),
        };
    });

/** The orbits of a circle of stars: how far out, how many stars are on each, and how fast they go, also backwards. */
const ORBITS = [
    { out: 0.9, stars: 5, pace: 0.55 },
    { out: 0.66, stars: 3, pace: -0.8 },
    { out: 0.4, stars: 2, pace: 1.2 },
] as const;

/**
 * Circles of stars, each of which draws its orbit behind it. `state` is how much of it is there, from the outside to the
 * inside, where 1.5 is all of it, then how far it has turned, and brightness.
 */
export const createSigils = (scene: THREE.Scene) =>
    createGroundLayer(scene, 0.05, ['state', 'hot', 'main'], 128, (point) => {
        const state = four('state');
        const distance = point.length();
        const around = atan(point.y, point.x).div(TAU).add(0.5);
        const dust = mx_noise_float(vec3(point.mul(2.6), state.y.mul(0.12)));
        let light: THREE.Node<'float'> = float(0);
        let heat: THREE.Node<'float'> = float(0);
        for (const [index, { out, stars, pace }] of ORBITS.entries()) {
            const way = Math.sign(pace);
            const own = fract(
                around.mul(stars * way).sub(state.y.mul((Math.abs(pace) * stars) / TAU)),
            );
            // It is at the front of its part, a little before the end, so that all of it fits in.
            const ahead = own.sub(0.9).mul((TAU / stars) * out);
            const off = distance.sub(out).add(dust.mul(0.012));
            const behind = ramp(0.905, 0.895, own).mul(own.div(0.9).max(0).pow(1.8));
            const tail = off.mul(off).mul(-5200).exp().mul(behind);
            const haze = off.mul(off).mul(-240).exp().mul(behind);
            const away = ahead.mul(ahead).add(off.mul(off)).sqrt();
            const rays = float(0.0006)
                .div(abs(ahead.mul(off)).add(0.0006))
                .mul(ramp(0.13, 0.01, away).max(0).pow(2));
            const shown = ramp(index * 0.4, index * 0.4 + 0.6, state.x);
            const star = rays.add(away.mul(away).mul(-1500).exp());
            light = light.add(tail.mul(0.8).add(haze.mul(0.2)).add(star.mul(1.5)).mul(shown));
            heat = heat.add(tail.mul(behind).mul(0.6).add(star));
        }
        const cloud = ramp(1, 0.1, distance).mul(dust.mul(0.6).add(0.55).max(0)).mul(0.16);
        return {
            color: mix(four('main').xyz, four('hot').xyz, heat.clamp(0, 1)),
            opacity: light
                .add(cloud.mul(ramp(0, 1, state.x)))
                .mul(state.z)
                .mul(ramp(1, 0.96, distance)),
        };
    });

/**
 * The mark under whoever our aim is locked on to: a ring broken in four places, with a point facing
 * in through each gap. The ring is at 0.8 of the radius. It is painted over the ground with a dark edge,
 * rather than added to its light, so that it keeps its colour under every lamp. `tint` is its colour and
 * how much of it shows.
 */
export const createLockOnMarks = (scene: THREE.Scene) =>
    createGroundLayer(
        scene,
        0.04,
        ['tint'],
        4,
        (point) => {
            const tint = four('tint');
            const distance = point.length();
            const quarter = TAU / 4;
            // 0 in the middle of a gap, and a quarter of a turn between gaps.
            const fromGap = abs(
                atan(point.y, point.x)
                    .add(TAU)
                    .mod(quarter)
                    .sub(quarter / 2),
            );
            /** The same shape, wider by this much all around. */
            const draw = (more: number) => {
                const ring = ramp(0.06 + more, 0.04 + more, abs(distance.sub(0.8))).mul(
                    ramp(0.28 - more, 0.32 - more, fromGap),
                );
                const points = ramp(
                    -more,
                    0.02 - more,
                    distance.sub(0.66).mul(0.9).sub(fromGap),
                ).mul(ramp(0.94 + more, 0.92 + more, distance));
                return max(ring, points);
            };
            const lines = draw(0);
            return {
                color: mix(vec3(0.004, 0.003, 0.01), tint.xyz, lines),
                opacity: max(lines, draw(0.05).mul(0.65)).mul(tint.w),
            };
        },
        THREE.NormalBlending,
    );
