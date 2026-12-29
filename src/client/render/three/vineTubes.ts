import * as THREE from 'three/webgpu';
import {
    float,
    floor,
    rotate,
    cos,
    cross,
    dot,
    fract,
    mix,
    mx_noise_float,
    normalize,
    positionGeometry,
    sin,
    uv,
    varying,
    vec3,
} from 'three/tsl';
import { ramp } from './colorRamp.ts';
import type { Four } from './instances.ts';
import { createLayer, four } from './instances.ts';
import type { Stage } from './stage.ts';
import { pick } from './tendrils.ts';

type Value = THREE.Node<'float'>;

/** What shaders are told of every vine. The rest of its numbers belong to its way: all of `place`, and what is left here. */
export const readVine = () => {
    const [place, shape, begins, state] = [
        four('place'),
        four('shape'),
        four('begins'),
        four('state'),
    ];
    return {
        ...{ place, shape, begins, seed: shape.w },
        /** Half as thick as it is, and how far out it winds around others, where on its way around them it begins. */
        ...{ thick: begins.z, winds: begins.w, turned: state.z },
        /** Where its tail and its tip are on its way by now, where 1 is as far as the attack gets. Beyond that it goes into the ground. */
        ...{ tail: state.x, head: state.y },
        /** Since the attack began. */
        seconds: state.w,
    };
};

interface VineWay {
    /**
     * A place on its way, which goes on after 1. `body` is which part of the vine is there, from 0 at its tail to 1 at its tip.
     * It never points straight up or down.
     */
    at: (way: Value, body: Value) => THREE.Node<'vec3'>;
    /** How long its way is up to 1. */
    metres: Value;
    /** How much longer than usual its thorns are there. */
    thorny: (body: Value) => Value;
    /** From where on it gets thinner towards its tip. */
    pointed: number;
    /** Seconds since it broke, below 0 before that, and what its pieces fly away from. */
    snapped?: { since: Value; from: THREE.Node<'vec3'> };
}

/** Corners along a vine and around it. More aren't seen from the game's camera. */
const CORNERS = { along: 64, around: 7 };
/** How long a thorn is and half as wide as it is where it comes out, in metres, and how far around the vine that goes, in radians. */
const THORN = { long: 0.13, half: 0.035, around: 0.55 };

/**
 * A tube with thorns, before it is bent into any shape: how far along it a corner is, the angle around it, and how far out
 * on a thorn, from 0 to 1. `uv` is how many metres further along it is, and something random for each thorn.
 */
function createTubeShape(thorns: number): THREE.BufferGeometry {
    const { along, around } = CORNERS;
    const corners: number[] = [];
    const besides: number[] = [];
    const faces: number[] = [];
    for (let ring = 0; ring <= along; ring++)
        for (let side = 0; side <= around; side++) {
            corners.push(ring / along, (side / around) * Math.PI * 2, 0);
            besides.push(0, 0);
            if (ring === along || side === around) continue;
            const here = ring * (around + 1) + side;
            const next = here + around + 1;
            faces.push(here, here + 1, next, here + 1, next + 1, next);
        }
    for (let index = 0; index < thorns; index++) {
        const first = corners.length / 3;
        const wild = (index * 0.618) % 1;
        const part = (index + 0.2 + wild * 0.6) / thorns;
        // Around it as leaves grow, so that some stick out on every side.
        const angle = index * 2.4 + wild;
        corners.push(part, angle, 0, part, angle + THORN.around, 0, part, angle - THORN.around, 0);
        corners.push(part, angle, 1);
        besides.push(-THORN.half, wild, THORN.half, wild, THORN.half, wild, THORN.half * 1.6, wild);
        for (const [one, other] of [
            [0, 1],
            [1, 2],
            [2, 0],
        ] as const)
            faces.push(first + one, first + other, first + 3);
    }
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
    shape.setAttribute('uv', new THREE.Float32BufferAttribute(besides, 2));
    shape.setIndex(faces);
    return shape;
}

/** Which way the light comes from that its sides are painted by, as all effects are without the lamps around. */
const LIGHT = new THREE.Vector3(-0.35, 0.85, 0.4).normalize();
/** How far its shadow lies aside for each metre that it is above the ground, how dark it is, and how high that is drawn. */
const SHADOW = { aside: [0.28, 0.2], dark: 0.34, height: 0.035 } as const;

/** How deep into the ground a vine is still drawn, in metres, as not every floor hides what is below it. */
const DEEP = 0.07;
/** Seconds until its pieces are gone, once it broke. */
export const PIECE_SECONDS = 0.2;
/** How many there are, which has to divide the corners along it, how fast they fly apart and up, and how fast they fall. */
const PIECES = { count: CORNERS.along / 8, apart: 3.2, up: 2.2, falls: 14 };

/** Moves what is in a piece along with it: apart, tumbling, and down. `width` is how thick it still is there, from 1 to 0. */
function breakApart(
    { at, snapped }: Pick<VineWay, 'at'> & { snapped: NonNullable<VineWay['snapped']> },
    { own, tail, head, seed }: { own: Value; tail: Value; head: Value; seed: Value },
) {
    const { count, apart, up, falls } = PIECES;
    const later = snapped.since.max(0);
    const piece = floor(own.mul(count)).min(count - 1);
    const within = own.mul(count).sub(piece);
    const middle = piece.add(0.5).div(count);
    const from = at(mix(tail, head, middle), middle);
    const wild = pick(piece.add(floor(seed.mul(7))));
    const away = normalize(
        from
            .sub(snapped.from)
            .mul(vec3(1, 0, 1))
            .add(vec3(0.001, 0, 0)),
    );
    const flown = away
        .mul(later.mul(wild.mul(0.8).add(0.6)).mul(apart))
        .add(vec3(0, later.mul(up).sub(later.mul(later).mul(falls)), 0));
    const turn = vec3(wild.sub(0.5).mul(16), wild.mul(9), sin(wild.mul(40)).mul(11)).mul(later);
    // Pointed where it broke. Its first and last corners are at one spot, or something would span the gap.
    const broken = ramp(0, 0.3, within).mul(ramp(0.87, 0.55, within));
    const isBroken = ramp(0, 0.02, later);
    return {
        move: (point: THREE.Node<'vec3'>) => from.add(rotate(point.sub(from), turn)).add(flown),
        width: mix(float(1), broken.mul(1.25), isBroken).mul(
            ramp(PIECE_SECONDS, PIECE_SECONDS * 0.5, later),
        ),
    };
}

/**
 * Living vines, as round as something real: knotted, and with thorns. One is a body that runs along its way, tail after tip, so
 * that it moves for as long as it is there and never fades: it gets thinner from its tail, and is gone once that has caught up with
 * the tip, below the ground, or once it broke into pieces. Something solid, which hides what is behind it and lies below light.
 */
export function createVineTubes(
    stage: Stage,
    { at, metres, thorny, pointed, snapped }: VineWay,
    { thorns, capacity }: { thorns: number; capacity: number },
) {
    const { seed, thick, tail, head, seconds } = readVine();
    const { x: own, y: around, z: out } = positionGeometry;
    const long = head.sub(tail).mul(metres);
    const body = own.add(uv().x.div(long.max(0.1))).clamp(0, 1);
    // Its bark belongs to it, wherever it has run to.
    const along = body.mul(metres);
    const way = mix(tail, head, body);

    const forward = normalize(
        at(way.add(0.006), body)
            .sub(at(way.sub(0.006), body))
            .add(vec3(0.00001, 0, 0)),
    );
    const side = normalize(cross(vec3(0, 1, 0), forward).add(vec3(0, 0, 0.00001)));
    const over = cross(forward, side);
    const outwards = side.mul(cos(around)).add(over.mul(sin(around)));

    // Knots where something grew once, none of them as far from the next as the last one.
    const spaced = fract(along.mul(1.9).add(sin(along.mul(1.3).add(seed)).mul(0.4)))
        .sub(0.5)
        .mul(6.5);
    const knot = spaced.mul(spaced).negate().exp();
    // The longer its tail runs, the further up it is thin.
    const released = ramp(0, 0.7, tail);
    const tapered = ramp(0, mix(float(0.18), float(0.85), released), body)
        .mul(0.94)
        .add(0.06)
        .mul(ramp(1.02, pointed, body));
    const middle = at(way, body);
    const pieces = snapped && breakApart({ at, snapped }, { own, tail, head, seed });
    const wide = thick
        .mul(tapered)
        .mul(knot.mul(0.38).add(0.9))
        .mul(ramp(0, 1.3, long))
        .mul(ramp(-DEEP, 0, middle.y))
        .mul(pieces?.width ?? float(1));
    const thorn = out
        .mul(uv().y.mul(0.7).add(0.6))
        .mul(THORN.long)
        .mul(thorny(body))
        .mul(ramp(0, 0.05, wide))
        .mul(ramp(0, 0.06, seconds))
        // They come closer together as it does, and would be a brush.
        .mul(ramp(0.2, 2, long));
    // The foot of a thorn is a little within the vine.
    const whole = middle.add(outwards.mul(wide.mul(0.96).add(thorn)));
    const placed = pieces ? pieces.move(whole) : whole;

    const material = new THREE.MeshBasicNodeMaterial();
    material.positionNode = placed;
    const normal = normalize(varying(outwards));
    const lit = dot(normal, vec3(LIGHT.x, LIGHT.y, LIGHT.z))
        .mul(0.5)
        .add(0.5);
    const [metre, angle] = [varying(along), varying(around)];
    // Sinews that wind around it.
    const strand = sin(angle.mul(2).add(metre.mul(9)).add(seed))
        .mul(0.5)
        .add(0.5);
    const grain = mx_noise_float(
        vec3(metre.mul(4), cos(angle).mul(1.1), sin(angle).mul(1.1).add(seed)),
    );
    const [hot, main] = [four('hot').xyz, four('main').xyz];
    const spent = snapped ? ramp(0, 0.1, snapped.since) : released.mul(body.mul(-0.9).add(1.2));
    const [dried, tip, bump] = [varying(spent.clamp(0, 1)), varying(out), varying(knot)];
    const wood = vec3(0.13, 0.075, 0.03);
    const mossy = ramp(-0.25, 0.45, grain.add(lit.mul(0.35)).sub(0.1));
    const living = mix(wood, main.mul(vec3(0.2, 0.17, 0.3)), mossy.mul(0.62));
    const dead = vec3(0.13, 0.085, 0.045);
    const bark = mix(living, dead, dried.mul(0.8)).mul(bump.mul(0.35).add(1));
    const shade = ramp(0.12, 0.95, lit).mul(1.1).add(0.12).mul(strand.mul(0.45).add(0.72));
    // Sap still shines in it where it has just grown.
    const fresh = seconds.mul(-14).exp();
    const pale = ramp(0.3, 1, tip).mul(ramp(0.7, 0, dried));
    material.colorNode = mix(bark.mul(shade), hot.mul(lit.mul(0.6).add(0.35)), pale.mul(0.8)).add(
        main.mul(fresh.mul(0.1)),
    );
    const shape = createTubeShape(thorns);
    const names = ['place', 'shape', 'begins', 'state', 'hot', 'main'];
    const layer = createLayer(stage.scene, shape, material, names, capacity);
    // Below everything that is made of light.
    layer.mesh.renderOrder = 3;

    // The same thing, pressed flat onto the ground. Only its upper side is drawn, so nothing darkens twice.
    const shadow = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    const high = placed.y.max(0);
    shadow.positionNode = vec3(
        placed.x.add(high.mul(SHADOW.aside[0])),
        SHADOW.height,
        placed.z.add(high.mul(SHADOW.aside[1])),
    );
    shadow.colorNode = vec3(0, 0, 0);
    shadow.opacityNode = ramp(1.9, 0.2, varying(high))
        .mul(ramp(-0.08, 0.04, varying(placed.y)))
        .mul(SHADOW.dark);
    const cast = new THREE.Mesh(layer.mesh.geometry, shadow);
    cast.frustumCulled = false;
    cast.renderOrder = 2;
    stage.scene.add(cast);

    return {
        add: (place: Four, bent: Four, begins: Four, state: Four, light: Four, own: Four): void =>
            layer.add(place, bent, begins, state, light, own),
        flush(): void {
            layer.flush();
            cast.visible = layer.mesh.visible;
        },
    };
}

/** For what winds: a smooth up and down along a way that never comes back to where it was. */
export const meander = (metres: Value, seed: Value, often: number): Value =>
    sin(metres.mul(often).add(seed))
        .add(sin(metres.mul(often * 2.3).add(seed.mul(2.7))).mul(0.45))
        .div(1.45);
