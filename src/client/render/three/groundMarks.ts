import * as THREE from 'three/webgpu';
import {
    abs,
    atan,
    cos,
    float,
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
import type { Four } from './instances.ts';
import { createLayer, four, createGlowingMaterial } from './instances.ts';
import { ramp } from './colorRamp.ts';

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

/**
 * Shockwaves. `state` is progress, a seed and brightness. Many may overlap, so only the glowing band
 * is drawn, and its noise is worked out at the corners of its triangles instead of at every pixel.
 */
export function createRings(scene: THREE.Scene) {
    const place = four('place');
    const state = four('state');
    const material = createGlowingMaterial();

    const turn = positionGeometry.x.add(0.5).mul(TAU);
    const direction = vec2(cos(turn), sin(turn));
    const front = state.x.oneMinus().max(0).pow(3).oneMinus().mul(0.95);
    const uneven = mx_noise_float(vec3(direction.mul(5), state.y.add(front.mul(2)))).mul(0.06);
    const outside = front.add(uneven);
    const distance = max(outside.sub(mix(0.32, -0.03, positionGeometry.y.add(0.5))), 0);
    const at = direction.mul(distance).mul(place.z);
    material.positionNode = vec3(place.x.add(at.x), 0.06, place.y.add(at.y));

    const behind = varying(outside.sub(distance));
    const streaks = varying(
        mx_noise_float(vec3(direction.mul(16), state.y))
            .mul(0.5)
            .add(0.6),
    );
    const band = ramp(-0.03, 0.01, behind).mul(ramp(0.32, 0, behind));
    material.colorNode = mix(four('main').xyz, four('hot').xyz, band.max(0).pow(4));
    material.opacityNode = band
        .mul(band.add(streaks))
        .mul(state.x.oneMinus().max(0).pow(1.5))
        .mul(state.z);

    const strip = new THREE.PlaneGeometry(1, 1, 256, 1);
    return createLayer(scene, strip, material, ['place', 'state', 'hot', 'main'], 256);
}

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
        const head = state.x.mul(3).clamp(0, 1).oneMinus().max(0).pow(2).oneMinus().mul(1.1);
        const swept = ramp(0, 0.08, head.sub(along));
        const tip = ramp(0.14, 0, abs(head.sub(along).sub(0.04))).mul(distance);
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

/** Magic circles. `state` is how far it is drawn, rotation and brightness. */
export const createSigils = (scene: THREE.Scene) =>
    createGroundLayer(scene, 0.05, ['state', 'hot', 'main'], 128, (point) => {
        const state = four('state');
        const distance = point.length();
        const line = (off: THREE.Node<'float'>, width: number) =>
            ramp(width, width * 0.25, abs(off));
        const angle = atan(point.y, point.x);
        const triangle = (turn: THREE.Node<'float'>, size: number) => {
            const third = TAU / 3;
            const folded = angle
                .add(turn)
                .add(TAU * 4)
                .mod(third)
                .sub(third / 2);
            return line(cos(folded).mul(distance).sub(size), 0.025);
        };
        const runes = ramp(0.1, 0.3, sin(angle.add(state.y.mul(1.5)).mul(14)))
            .mul(ramp(0, 0.4, sin(angle.sub(state.y).mul(5)).add(0.6)))
            .mul(line(distance.sub(0.83), 0.07));
        const lines = line(distance.sub(0.95), 0.03)
            .add(line(distance.sub(0.71), 0.02))
            .add(triangle(state.y, 0.35))
            .add(triangle(state.y.negate().add(Math.PI / 3), 0.35))
            .add(runes);
        const drawn = ramp(0, 0.05, state.x.mul(TAU * 1.05).sub(angle.add(Math.PI)));
        const haze = ramp(1, 0.2, distance).mul(0.12);
        return {
            color: mix(four('main').xyz, four('hot').xyz, lines.clamp(0, 1).mul(0.5)),
            opacity: lines
                .mul(drawn)
                .add(haze)
                .mul(state.z)
                .mul(ramp(1, 0.98, distance)),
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
