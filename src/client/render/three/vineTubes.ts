import * as THREE from 'three/webgpu';
import {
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

type Value = THREE.Node<'float'>;

/** What shaders are told of a vine, all in metres, radians and seconds. Its way decides what most of it means. */
export const readVine = () => {
    const [place, shape, begins, state] = [
        four('place'),
        four('shape'),
        four('begins'),
        four('state'),
    ];
    return {
        /** The middle of the attack or of whoever is hit, which way it goes, and the seconds since it began. */
        ...{ x: place.x, z: place.y, facing: place.z, seconds: place.w },
        /** How far it reaches, how far around, and to which side: 1 to the right or -1. */
        ...{ radius: shape.x, arc: shape.y, way: shape.z, seed: shape.w },
        /** How far out and how high it begins. */
        ...{ reach: begins.x, height: begins.y },
        /** Half as thick as it is, and how far out it winds around others, where on its way around them it begins. */
        ...{ thick: begins.z, winds: begins.w, turned: state.y },
        /** How much of it has withered, from 0 to 1. */
        withered: state.x,
    };
};

interface VineWay {
    /** Where its middle is, so far along it, from 0 at its tail to 1 at its tip. It never points straight up. */
    at: (part: Value) => THREE.Node<'vec3'>;
    /** Seconds since it got there. Below 0 before that. */
    since: (part: Value) => Value;
    /** How long it is. */
    metres: Value;
    /** How much longer than usual its thorns are there. */
    thorny: (part: Value) => Value;
    /** From where on it gets thinner towards its tip. */
    pointed: number;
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

/**
 * Living vines, as round as something real: knotted, with thorns that come out once they are there. They wither from their
 * tail, drying up and getting thinner until nothing is left, so that they never pop. Something solid, which hides what is
 * behind it and lies in front of light.
 */
export function createVineTubes(
    stage: Stage,
    { at, since, metres, thorny, pointed }: VineWay,
    { thorns, capacity }: { thorns: number; capacity: number },
) {
    const { seed, thick, withered } = readVine();
    const { x: own, y: around, z: out } = positionGeometry;
    const part = own.add(uv().x.div(metres.max(0.1))).clamp(0, 1);
    const along = part.mul(metres);

    const back = at(part.sub(0.006));
    const ahead = at(part.add(0.006));
    const forward = normalize(ahead.sub(back).add(vec3(0.00001, 0, 0)));
    const side = normalize(cross(vec3(0, 1, 0), forward).add(vec3(0, 0, 0.00001)));
    const over = cross(forward, side);
    const outwards = side.mul(cos(around)).add(over.mul(sin(around)));

    const age = since(part);
    const uneven = sin(along.mul(5.3).add(seed.mul(3)))
        .mul(sin(along.mul(2.1).add(seed)))
        .mul(0.09);
    const gone = withered.mul(2.1).sub(part.mul(0.9)).sub(0.09).add(uneven).clamp(0, 1);
    // Knots where something grew once, none of them as far from the next as the last one.
    const spaced = fract(along.mul(1.9).add(sin(along.mul(1.3).add(seed)).mul(0.4)))
        .sub(0.5)
        .mul(6.5);
    const knot = spaced.mul(spaced).negate().exp();
    const tapered = ramp(0, 0.16, part)
        .mul(0.85)
        .add(0.15)
        .mul(ramp(1.02, pointed, part));
    const isThere = ramp(0, 0.03, age);
    const left = gone.mul(gone).oneMinus();
    const wide = thick.mul(tapered).mul(knot.mul(0.38).add(0.9)).mul(isThere).mul(left);
    const grown = ramp(0.01, 0.14, age).mul(ramp(0.95, 0.45, gone));
    const thorn = out
        .mul(uv().y.mul(0.7).add(0.6))
        .mul(THORN.long)
        .mul(thorny(part))
        .mul(ramp(0, 0.05, wide))
        .mul(grown);
    // The foot of a thorn is a little within the vine.
    const middle = at(part);
    const placed = middle.add(outwards.mul(wide.mul(0.96).add(thorn)));

    const material = new THREE.MeshBasicNodeMaterial({ transparent: true });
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
    const [dried, lived, tip, bump] = [varying(gone), varying(age), varying(out), varying(knot)];
    const wood = vec3(0.13, 0.075, 0.03);
    const mossy = ramp(-0.25, 0.45, grain.add(lit.mul(0.35)).sub(0.1));
    const living = mix(wood, main.mul(vec3(0.2, 0.17, 0.3)), mossy.mul(0.62));
    const dead = vec3(0.13, 0.085, 0.045);
    const bark = mix(living, dead, ramp(0, 0.55, dried)).mul(bump.mul(0.35).add(1));
    const shade = ramp(0.12, 0.95, lit).mul(1.1).add(0.12).mul(strand.mul(0.45).add(0.72));
    // Sap still shines in it where it has just grown.
    const fresh = lived.max(0).mul(-14).exp();
    const pale = ramp(0.3, 1, tip).mul(ramp(0.7, 0, dried));
    material.colorNode = mix(bark.mul(shade), hot.mul(lit.mul(0.6).add(0.35)), pale.mul(0.8)).add(
        main.mul(fresh.mul(0.1)),
    );
    // Frays only at the very end, when it is hardly thicker than a thread.
    material.opacityNode = ramp(1, 0.86, dried.add(grain.mul(0.08)));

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
        .mul(SHADOW.dark)
        .mul(ramp(1, 0.5, dried));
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
