import * as THREE from 'three/webgpu';
import { addSharedShine } from './sharedShine.ts';
import { attribute, color } from 'three/tsl';
import type { ActorView, RatModel } from '../renderer.ts';
import { QUILL_SHOTS } from '../renderer.ts';
import type { CreateShape } from './actorModels.ts';
import { mergeShapes } from './loftShapes.ts';
import { createPlantedLegs } from './monsters/plantedLegs.ts';
import { RAT_FRAME, getRatShapes } from './ratShapes.ts';

type Pose = NonNullable<ActorView['pose']>;

/**
 * How it scurries and how it bounds: how much ground a full stride covers, how long each foot is on it, and how high they
 * get, as shares of its length.
 */
const PACE = {
    walk: { stride: 0.44, carries: 0.56, lift: 0.045 },
    run: { stride: 1.05, carries: 0.24, lift: 0.085 },
    tips: 3.5,
};
/** When each foot is down, as a share of a stride: in diagonal pairs, or first the hind ones and then those in front. */
const TURNS = {
    walk: (isHind: boolean, isLeft: boolean) => (isHind === isLeft ? 0 : 0.5),
    run: (isHind: boolean, isLeft: boolean) => (isHind ? 0.45 : 0) + (isLeft ? 0.05 : 0),
};
/** From this speed on, in its lengths per second, it runs in bounds rather than walking. */
const RUN_PACE = 3.4;
/** How bright the Bloom on it glows, where its shine is full. */
const SHINE = 2.2;
/** How far it rears up for a bite, in radians, and how far it turns for its spines. */
const REAR = 1.05;

const smooth = (part: number) => part * part * (3 - 2 * part);
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const mix = (from: number, to: number, part: number) => from + (to - from) * part;

/**
 * How far it is up on its hind legs, from 0 to 1, and how far its head has struck down after it.
 * Up through the wind-up, then down at once with its teeth, and slowly back.
 */
function getRear(pose: Pose | undefined): { up: number; strike: number } {
    if (pose?.name !== 'rear') return { up: 0, strike: 0 };
    const { progress } = pose;
    if (progress < 0) return { up: smooth(clamp((1 + progress) / 0.6)), strike: 0 };
    const down = clamp(progress / 0.12);
    const back = smooth(clamp((progress - 0.3) / 0.7));
    return { up: 1 - down, strike: down * (1 - back) };
}

/** When the last of several spines leaves its back, as a part of `quillShot`'s recovery, which a test checks. */
export const LAST_SPINE = 0.8;

/**
 * How far it has turned its back, from 0 to 1, how far its spines stand up, and how hard they shake
 * as they come loose. It turns back once they have flown.
 */
function getBristle(pose: Pose | undefined): { turned: number; raised: number; shake: number } {
    if (pose?.name !== 'bristle' && pose?.name !== 'bristleOn')
        return { turned: 0, raised: 0, shake: 0 };
    const { progress } = pose;
    if (progress < 0) {
        const part = 1 + progress;
        return {
            turned: smooth(clamp(part / 0.45)),
            raised: smooth(clamp((part - 0.3) / 0.6)),
            shake: 0,
        };
    }
    if (pose.name === 'bristleOn') {
        const isShaking = progress < LAST_SPINE + 1 / QUILL_SHOTS;
        const since = (progress / LAST_SPINE) * (QUILL_SHOTS - 1);
        return {
            turned: 1 - smooth(clamp((progress - LAST_SPINE) / (1 - LAST_SPINE))),
            raised: 1 - smooth(clamp((progress - LAST_SPINE + 0.1) / 0.2)),
            shake: isShaking ? 1 - (since % 1) : 0,
        };
    }
    return {
        turned: 1 - smooth(clamp((progress - 0.35) / 0.65)),
        raised: 1 - smooth(clamp(progress / 0.3)),
        shake: 1 - clamp(progress / 0.25),
    };
}

/**
 * A dock rat with the Bloom growing on its back. It walks slowly, runs in bounds, sniffs the air
 * when it stops, rears up to bite, and turns its back to shake its spines loose, if it has them.
 */
export const createRat: CreateShape<RatModel> = (model, _radius, createMaterial) => {
    const body = new THREE.Group();
    // Turns it around for its spines, and rears it up on its hind feet.
    const turner = new THREE.Group();
    const figure = new THREE.Group();
    figure.scale.setScalar(model.length);
    turner.add(figure);
    body.add(turner);

    // One material for all of it, with its colours painted on its shapes, see `ratShapes.ts`. The
    // Bloom on it glows by itself.
    const painted = createMaterial(0xffffff);
    painted.vertexColors = true;
    addSharedShine(painted, `rat ${model.color}`, () =>
        attribute<'float'>('shine', 'float').mul(color(model.color)).mul(SHINE),
    );
    const shapes = getRatShapes(model);
    /** A bone at a spot, to turn what it holds around there. */
    const joint = (parent: THREE.Object3D, at: readonly number[] = [0, 0, 0]) => {
        const bone = new THREE.Bone();
        bone.position.set(at[0] ?? 0, at[1] ?? 0, at[2] ?? 0);
        parent.add(bone);
        return bone;
    };

    // Its parts move on bones. It is drawn as two meshes that bend with them, rather than one for
    // each part, as a swarm has many of it: its body, which casts its shadow, and its legs, tail and
    // growth, too thin to cast one worth the cost.
    const torso = joint(figure);
    const neck = joint(torso, RAT_FRAME.neck);
    const head = joint(neck);
    // The body bends a little in the middle when it bounds, as the growth on it sways.
    const growth = joint(torso, shapes.growthAt);
    const legs = RAT_FRAME.legs.map(({ at, isHind }, index) => ({
        hip: joint(figure, at),
        isHind,
        isLeft: index % 2 === 0,
    }));
    let parent = joint(torso, RAT_FRAME.rump);
    const tail = shapes.tail.map((_shape, index) => {
        parent = joint(parent, index === 0 ? [0, 0, 0] : [-RAT_FRAME.tailPart, 0, 0]);
        return parent;
    });
    const bones = [torso, neck, head, growth, ...legs.map(({ hip }) => hip), ...tail];
    body.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(bones);
    const toFigure = figure.matrixWorld.clone().invert();
    /** A part where its bone holds it now, in the space of the figure, that bends with the bone. */
    const fasten = (shape: THREE.BufferGeometry, bone: THREE.Bone) => {
        const part = shape.clone().applyMatrix4(toFigure.clone().multiply(bone.matrixWorld));
        const { count } = part.getAttribute('position');
        const index = new Uint16Array(count * 4);
        const weight = new Float32Array(count * 4);
        for (let corner = 0; corner < count; corner++) {
            index[corner * 4] = bones.indexOf(bone);
            weight[corner * 4] = 1;
        }
        part.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(index, 4));
        part.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4));
        return part;
    };
    const createSkin = (parts: THREE.BufferGeometry[], castsShadow: boolean) => {
        const mesh = new THREE.SkinnedMesh(mergeShapes(parts), painted);
        // See `createActorModel`.
        mesh.userData.castsShadow = castsShadow;
        figure.add(mesh);
        mesh.updateMatrixWorld(true);
        mesh.bind(skeleton);
        return mesh;
    };
    createSkin([fasten(shapes.torso, torso), fasten(shapes.head, head)], true);
    const limbs = [
        fasten(shapes.growth, growth),
        ...legs.map(({ hip, isHind }) => fasten(isHind ? shapes.hindLeg : shapes.frontLeg, hip)),
    ];
    const thin = createSkin(
        [...limbs, ...shapes.tail.map((shape, index) => fasten(shape, tail[index] ?? torso))],
        false,
    );
    // Without the tail, which is as long as the rest of it and mostly empty air to point at.
    const reach = new THREE.Box3();
    for (const limb of limbs) {
        limb.computeBoundingBox();
        if (limb.boundingBox) reach.union(limb.boundingBox);
    }
    thin.geometry.boundingBox = reach;

    const isQuilled = model.growthKind === 'quills';
    const seed = Math.random() * 100;
    const pace = { ...PACE.walk, tips: PACE.tips };
    const planted = createPlantedLegs(
        body,
        figure,
        legs.map(({ hip, isHind }) => ({
            bone: hip,
            long: isHind ? RAT_FRAME.soles.hind : RAT_FRAME.soles.front,
            offset: 0,
        })),
        pace,
    );
    const steps = legs.map(({ hip, isHind, isLeft }, index) => ({
        ...{ hip, isHind, leg: planted.legs[index]!, place: planted.places[index]! },
        ...{ walks: TURNS.walk(isHind, isLeft), runs: TURNS.run(isHind, isLeft) },
    }));
    /** How much it runs rather than walks, smoothed, from 0 to 1. */
    let running = 0;
    return {
        body,
        materials: [painted],
        folds: { chest: torso, head: neck, share: 0.55 },
        sway(clock, step, flash, pose) {
            const { turned, raised, shake } = getBristle(pose);
            const { phase, gait, still, ahead, aside } = planted.walk(step, turned * Math.PI);
            if (step <= 0) return;
            const goes = gait > 0.05 ? Math.hypot(ahead, aside) / model.length : 0;
            running += (Number(goes > RUN_PACE) - running) * (1 - Math.exp(-step * 8));
            const { walk, run } = PACE;
            pace.stride = mix(walk.stride, run.stride, running);
            pace.carries = mix(walk.carries, run.carries, running);
            pace.lift = mix(walk.lift, run.lift, running);
            // Bounding, the front ones go together and the hind ones after them, and the back bends with it.
            for (const { place, walks, runs } of steps) place.offset = mix(walks, runs, running);

            const bound = Math.sin(phase) * running * gait;
            const bob = Math.abs(Math.sin(phase)) * 0.012 * (1 - running) * gait;
            figure.position.y = (bob + Math.max(0, bound) * 0.035) * model.length;
            torso.rotation.z = bound * 0.12;
            // Low and stretched out when it runs.
            figure.rotation.z = -0.05 * running * gait;

            // Standing, it sniffs the air in bouts, its head bobbing quickly.
            const sniffing = clamp(still / 0.3) * (Math.sin(clock * 1.7 + seed) > -0.3 ? 1 : 0);
            const sniff = Math.sin(clock * 22 + seed) * 0.06 * sniffing;
            const look = Math.sin(clock * 0.9 + seed) * 0.35 * clamp(still / 0.6);
            head.rotation.set(0, look, sniff + 0.15 * sniffing - 0.08 * running * gait);

            // The bite: up on its hind legs, front paws off the ground, then down with its head.
            const { up, strike } = getRear(pose);
            const rear = up * REAR - strike * 0.12;
            const hind = RAT_FRAME.haunch * model.length;
            turner.rotation.z = rear;
            turner.position.set(hind * (1 - Math.cos(rear)), -hind * Math.sin(rear), 0);
            neck.rotation.z = -up * 0.55 - strike * 0.5;
            head.rotation.z += up * 0.35 - strike * 0.25;
            for (const { hip, leg, isHind } of steps) {
                if (isHind) continue;
                hip.rotation.z = up * 1.1;
                leg.free = clamp(up * 3);
            }

            // The spines: it turns its back, hunches, raises them, and shakes them loose.
            turner.rotation.y = turned * Math.PI;
            if (isQuilled) {
                const quiver = Math.sin(clock * 70) * 0.06 * (raised + shake);
                growth.scale.set(1, 1 + 1.3 * raised + quiver, 1 + 0.35 * raised);
                torso.rotation.z += raised * 0.12;
                figure.position.y += shake * Math.sin(clock * 55) * 0.01;
            } else {
                // Fronds sway with every move, and stand up a little when it rears.
                growth.rotation.x = Math.sin(clock * 2.3 + seed) * 0.08 + bound * 0.1;
                growth.scale.y = 1 + 0.25 * up + 0.1 * Math.max(0, bound);
            }

            // Its tail drags behind it, curving from side to side, raised when it turns its back.
            const wave = (index: number) =>
                Math.sin(clock * (1.3 + goes * 0.9) + seed - index * 0.9) * (0.28 - 0.1 * running);
            tail.forEach((part, index) => {
                const lift = index === 0 ? 0.25 - 0.55 * raised : -0.12 + 0.1 * raised;
                // Flat along the ground when it rears up, as it sits on its haunches.
                part.rotation.set(0, wave(index), lift * (1 - up) - (index === 0 ? rear : 0));
            });
            figure.rotation.x = flash * 0.15 * Math.sin(clock * 40);
            planted.stand();
        },
    };
};
