import * as THREE from 'three/webgpu';
import {
    abs,
    attribute,
    cameraPosition,
    cos,
    faceDirection,
    float,
    fract,
    max,
    mix,
    mx_fractal_noise_float,
    mx_noise_float,
    normalize,
    sin,
    varying,
    vec3,
} from 'three/tsl';
import { ramp } from './colorRamp.ts';
import { createLayer, createSheerMaterial, four } from './instances.ts';

type Point = THREE.Node<'vec3'>;
type Value = THREE.Node<'float'>;

/** How many sides it is cut by, and how soft the edges between them are. */
const CUT = { sides: 15, soft: 26 };
/** How finely it is divided, and into how many pieces it breaks. */
const DETAIL = 7;
const PIECES = 22;
/** Seconds that it takes to break, and how fast its pieces fall, in metres. */
const BREAK_SECONDS = 0.9;
const FALL = 7;

/** The same every time, as all of them share one shape. */
function createRandom(start: number): () => number {
    let state = start;
    return () => {
        state = (state * 16807) % 2147483647;
        return state / 2147483647;
    };
}

/**
 * A rough block that stands on the ground, 1 high and about 1 in radius: a round body that is cut by planes, with edges
 * that are a little worn. Each corner knows the middle of the piece that it breaks off with, and
 * how far inside of it it is.
 */
export function createIceShape(): THREE.BufferGeometry {
    const random = createRandom(4711);
    const sides = Array.from({ length: CUT.sides }, (_, index) => {
        // Evenly around a ball, and then a little off.
        const up = 1 - (2 * (index + 0.5)) / CUT.sides;
        const angle = index * 2.4 + random() * 0.7;
        const flat = Math.sqrt(1 - up * up);
        return {
            way: new THREE.Vector3(
                Math.cos(angle) * flat,
                up * 0.8,
                Math.sin(angle) * flat,
            ).normalize(),
            far: 0.78 + random() * 0.2,
        };
    });
    const round = new THREE.IcosahedronGeometry(1, DETAIL);
    const position = round.getAttribute('position') as THREE.BufferAttribute;
    const point = new THREE.Vector3();
    const shapeAt = (way: THREE.Vector3) => {
        // The nearest of all sides, with a soft change from one to the next.
        let sum = 0;
        for (const side of sides)
            sum += Math.exp((CUT.soft * Math.max(0, way.dot(side.way))) / side.far);
        return CUT.soft / Math.log(sum);
    };
    const around = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const;
    const place = (way: THREE.Vector3, out: THREE.Vector3) =>
        out.copy(way).multiplyScalar(shapeAt(way));
    /** Its lower part is squeezed towards the ground and spread out, as ice does that grew there. */
    const stand = ({ x, y, z }: THREE.Vector3) => {
        const up = Math.min(1, Math.max(0, y * 0.62 + 0.4));
        const wide = 1 + 0.5 * (1 - up) ** 2;
        return new THREE.Vector3(x * wide, up, z * wide);
    };
    const normals = new Float32Array(position.count * 3);
    const points = new Float32Array(position.count * 3);
    const [aside, along] = [new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i < position.count; i++) {
        point.fromBufferAttribute(position, i).normalize();
        // Its slope there, from two neighbours, so that no triangle shows.
        aside.set(point.y, point.z, point.x).cross(point).normalize();
        along.crossVectors(point, aside);
        place(point, around[0]);
        place(aside.multiplyScalar(0.01).add(point).normalize(), around[1]);
        place(along.multiplyScalar(0.01).add(point).normalize(), around[2]);
        const [here, one, other] = around;
        points.set(stand(here).toArray(), i * 3);
        const normal = stand(one)
            .sub(stand(here))
            .cross(stand(other).sub(stand(here)))
            .normalize();
        if (normal.dot(point) < 0) normal.negate();
        normals.set([normal.x, normal.y, normal.z], i * 3);
    }
    const middles = Array.from({ length: PIECES }, (_, index) => {
        const up = 1 - (2 * (index + 0.5)) / PIECES;
        const angle = index * 2.4 + random();
        const flat = Math.sqrt(1 - up * up);
        const way = new THREE.Vector3(Math.cos(angle) * flat, up, Math.sin(angle) * flat);
        const at = place(way, new THREE.Vector3());
        return stand(at);
    });
    const pieces = new Float32Array(position.count * 4);
    for (let i = 0; i < position.count; i += 3) {
        point.set(0, 0, 0);
        for (let corner = 0; corner < 3; corner++)
            point.add(new THREE.Vector3().fromArray(points, (i + corner) * 3));
        point.divideScalar(3);
        const byDistance = middles.toSorted((a, b) => a.distanceTo(point) - b.distanceTo(point));
        const nearest = byDistance[0]!;
        for (let corner = 0; corner < 3; corner++) {
            const here = new THREE.Vector3().fromArray(points, (i + corner) * 3);
            const others = byDistance.slice(1).map((middle) => middle.distanceTo(here));
            const inside = Math.min(...others) - nearest.distanceTo(here);
            pieces.set([nearest.x, nearest.y, nearest.z, inside], (i + corner) * 4);
        }
    }
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.BufferAttribute(points, 3));
    shape.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    shape.setAttribute('piece', new THREE.BufferAttribute(pieces, 4));
    return shape;
}

/** Turns something around the upright axis. */
const turnAround = (at: Point, angle: Value): Point =>
    vec3(
        at.x.mul(cos(angle)).sub(at.z.mul(sin(angle))),
        at.y,
        at.x.mul(sin(angle)).add(at.z.mul(cos(angle))),
    );

/** Turns something over, as it falls. */
const tumble = (at: Point, angle: Value): Point =>
    vec3(
        at.x,
        at.y.mul(cos(angle)).sub(at.z.mul(sin(angle))),
        at.y.mul(sin(angle)).add(at.z.mul(cos(angle))),
    );

/**
 * Blocks of clear ice. `place` is where one stands and its radius. `state` is its height, a seed, how much of it has
 * formed, and how far it is broken, from 0 to 1.
 */
export function createIceBlocks(scene: THREE.Scene) {
    const [place, state] = [four('place'), four('state')];
    const material = createSheerMaterial();
    const piece = attribute<'vec4'>('piece', 'vec4');
    const size = vec3(place.w, state.x, place.w);
    const whole = attribute<'vec3'>('position', 'vec3').mul(size);
    const broken = state.w;
    const time = broken.mul(BREAK_SECONDS);

    // Each piece flies off, turns over, falls and lies there.
    const middle = piece.xyz.mul(size);
    /** Something random for each piece. */
    const own = fract(sin(piece.xyz.dot(vec3(127.1, 311.7, 74.7))).mul(4375.85));
    const spin = time.mul(own.mul(9).sub(4.5));
    const loose = whole.sub(middle);
    const thrown = tumble(turnAround(loose, spin), spin.mul(0.8));
    const away = time.mul(-3.2).exp().oneMinus().div(3.2);
    const out = vec3(piece.x, 0, piece.z).mul(own.mul(1.9).add(1.1)).mul(away);
    const height = middle.y
        .add(time.mul(own.mul(2.4).add(0.6)))
        .sub(time.mul(time).mul(FALL))
        .max(0.05);
    const isBroken = ramp(0, 0.02, broken);
    const flown = vec3(middle.x, height, middle.z)
        .add(out)
        .add(thrown.mul(broken.mul(0.45).oneMinus()));
    const local = mix(whole, vec3(flown.x, flown.y.max(0.02), flown.z), isBroken);
    material.positionNode = turnAround(local, state.y).add(place.xyz);

    const normal = attribute<'vec3'>('normal', 'vec3').div(size.max(0.001));
    const turned = mix(normal, tumble(turnAround(normal, spin), spin.mul(0.8)), isBroken);
    const facing = varying(turnAround(turned, state.y));
    const seen = varying(turnAround(local, state.y).add(place.xyz));
    const inside = varying(whole.add(vec3(state.y.mul(3.1), 0, state.y)));
    const [part, formed, gone, within] = [
        varying(whole.y.div(size.y.max(0.001))),
        varying(state.z),
        varying(broken),
        varying(piece.w),
    ];

    const view = normalize(cameraPosition.sub(seen));
    const wavy = mx_noise_float(inside.mul(3.4)).toVar();
    const rough = normalize(
        normalize(facing).add(
            vec3(wavy, mx_noise_float(inside.mul(4.7).add(7)), wavy.negate()).mul(0.24),
        ),
    ).mul(faceDirection);
    const rim = abs(rough.dot(view)).oneMinus().max(0).pow(2.2);
    // Cracks and clouds in the middle of it, seen through its surface.
    const deeper = (far: number) => inside.sub(view.sub(rough.mul(0.35)).mul(far));
    const crack = (far: number, wide: number, offset: number) =>
        ramp(
            wide,
            0,
            abs(
                mx_noise_float(
                    deeper(far)
                        .mul(vec3(2.1, 1.3, 2.1))
                        .add(offset),
                ),
            ),
        );
    const cracks = max(crack(0.16, 0.022, 0), crack(0.34, 0.035, 13).mul(0.5));
    const cloud = ramp(-0.1, 0.75, mx_fractal_noise_float(deeper(0.2).mul(2.6), 3));
    // Rime on it, most of all at the foot.
    const rime = ramp(
        0.15,
        0.75,
        mx_fractal_noise_float(inside.mul(7), 2).mul(0.6).add(part.oneMinus().mul(0.62)),
    );
    const light = normalize(vec3(-0.45, 0.8, 0.4));
    const shine = max(rough.dot(normalize(light.add(view))), 0)
        .max(0)
        .pow(80);
    const upper = max(rough.y, 0);

    const [hot, main, deep] = [four('hot').xyz, four('main').xyz, four('deep').xyz];
    const color = mix(deep, main, 0.35)
        .mul(0.2)
        .add(main.mul(upper.mul(0.13).add(cloud.mul(0.12))))
        .add(mix(main, hot, 0.5).mul(rim.mul(0.62)))
        .add(hot.mul(cracks.mul(0.26).add(rime.mul(0.24)).add(shine.mul(0.28))));
    const cover = float(0.14)
        .add(rim.mul(0.4))
        .add(cloud.mul(0.1))
        .add(cracks.mul(0.12))
        .add(rime.mul(0.34));
    // It closes from the ground up, and its pieces melt away where they lie.
    const edge = part.add(wavy.mul(0.16));
    const there = ramp(0, 0.12, formed.mul(1.4).sub(edge)).mul(
        ramp(0.95, 0.45, gone.add(wavy.mul(0.12))),
    );
    // Its pieces are cut along clean lines, rather than along the triangles that they are made of.
    const cut = mix(float(1), ramp(0, 0.025, within.add(wavy.mul(0.05))), ramp(0, 0.03, gone));
    // Nothing of its underside, which lies in the ground.
    const shown = there.mul(cut).mul(ramp(0, 0.025, part));
    material.colorNode = color.mul(shown);
    material.opacityNode = cover.clamp(0, 0.85).mul(shown);
    const names = ['place', 'state', 'hot', 'main', 'deep'];
    const layer = createLayer(scene, createIceShape(), material, names, 128);
    layer.mesh.renderOrder = 5;
    return layer;
}
