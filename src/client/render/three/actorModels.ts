import type { Folds } from './foldedBodies.ts';
import type { Foot } from './kickingFeet.ts';
import * as THREE from 'three/webgpu';
import { allowCoats, allowLeaving } from './bodyCoats.ts';
import { shadeBody } from './shadows.ts';
import type { Vec2 } from '../../../sim/world.ts';
import type { ActorModel, ActorView, DressView, ModelLight, PlainActorModel } from '../renderer.ts';
import { tipBody } from './tippedBodies.ts';
import { createBirdDancer, createBirdHexdealer, createBirdWarden } from './birdModel.ts';
import { createDancer, createDancerEnby, createDancerMan } from './dancerModel.ts';
import { createHonse } from '../../../content/items/honseMask/honseShape.ts';
import { createDryad, createDryadEnby, createDryadMan } from './dryadModel.ts';
import { createDiva } from './monsters/divaModel.ts';
import { createLoudspeaker } from './monsters/loudspeakerModel.ts';
import { createDoorbuster } from './monsters/doorbusterModel.ts';
import { createBrowser } from './monsters/browserModel.ts';
import { createBrute } from './monsters/bruteModel.ts';
import { createDockworker } from './monsters/dockworkerModel.ts';
import { createMender } from './monsters/menderModel.ts';
import { createRimeling } from './monsters/rimelingModel.ts';
import { createSpitter } from './monsters/spitterModel.ts';
import { createFloorModel } from './monsters/floorModelModel.ts';
import { createVendling } from './monsters/vendlingModel.ts';
import { createStray } from './monsters/strayModel.ts';
import { createUnhugged } from './monsters/unhuggedModel.ts';
import { createWaiter } from './monsters/waiterModel.ts';
import { createCouple } from './monsters/coupleModel.ts';
import { createSteamerTrunk } from './monsters/steamerTrunkModel.ts';
import { createFootsteps } from './monsters/footstepsModel.ts';
import { createRat } from './ratModel.ts';
import { createWitchDeer, createWitchDeerEnby, createWitchDeerMan } from './witchDeer.ts';
import {
    createHumanWarden,
    createHumanWardenEnby,
    createHumanWardenMan,
    createWitch,
    createWitchEnby,
    createWitchMan,
} from './witchModel.ts';
import type { Garment } from './personShapes.ts';
import type { HeldWeapons } from './weaponHands.ts';
import type { HeadParts } from './hatModels.ts';
import type { Anchor } from './wornModels.ts';

/** Where someone sits on another's back, in the world. */
export interface Seat {
    at: THREE.Vector3;
    /** Which way it points, as `rotation.y`, and how far up, in radians. */
    turn: number;
    pitch: number;
}

/** An actor as it stands in the scene. */
export interface BuiltActor {
    body: THREE.Group;
    /** How far something of theirs can rise over their `height`, such as a crest, in metres. Bars leave room for it. */
    crest?: number;
    /** Lit up when it is hit. */
    materials: readonly THREE.MeshStandardNodeMaterial[];
    /** Where worn things go, on those that can wear them. They move along with the body. */
    anchors?: Partial<Record<Anchor, THREE.Object3D>>;
    /** The ends of their legs, on those who can kick. */
    feet?: readonly Foot[];
    /** What gives way to a blow, on those who can be knocked about. */
    folds?: Folds;
    /** What hats can hide, on those whose heads don't fit into every hat. */
    headParts?: HeadParts;
    /** Puts on garments, on those whose clothes can change. */
    wear?: (garments: readonly Garment[]) => void;
    /** Which way the weapon of a move in use sweeps, on those with hands, see `Mover.getSweep`. */
    getSweep?: (isLeft?: boolean) => 1 | -1 | undefined;
    /** Has the weapon of a move in use go this far down to whom it is meant for, on those with hands, see `Mover.aim`. */
    aim?: (slope: number) => void;
    /** For each foot, whether it is on the ground, on those whose footfalls are heard. */
    getFeetDown?: () => readonly boolean[];
    /** Has them sit there, or stand again without one, on those who can. Call before `sway`. */
    sit?: (seat: Seat | undefined) => void;
    /** Takes weapons in hand, on those who have hands for them. */
    hold?: (weapons: HeldWeapons) => void;
    /**
     * Moves parts of the body, if they can. `step` is the time since the last call, and `health` what
     * is left of it, from 0 to 1. `dress` and `state` are those of
     * `ActorView`.
     */
    sway?: (
        clock: number,
        step: number,
        flash: number,
        pose: ActorView['pose'],
        health?: number,
        dress?: DressView,
        state?: ActorView['state'],
    ) => void;
    height: number;
    color: number;
    light: ModelLight | undefined;
}

type Shape = Pick<
    BuiltActor,
    | 'body'
    | 'materials'
    | 'crest'
    | 'sway'
    | 'sit'
    | 'wear'
    | 'hold'
    | 'getSweep'
    | 'aim'
    | 'getFeetDown'
    | 'anchors'
    | 'feet'
    | 'folds'
    | 'headParts'
>;
type CreateMaterial = (color: number) => THREE.MeshStandardNodeMaterial;
export type CreateShape<Model extends ActorModel = ActorModel> = (
    model: Model,
    radius: number,
    createMaterial: CreateMaterial,
) => Shape;

/** A capsule with a wedge pointing where it faces. */
export function createCapsule(
    model: PlainActorModel,
    radius: number,
    createMaterial: CreateMaterial,
): Shape {
    const body = new THREE.Group();
    const material = createMaterial(model.color);
    const capsule = new THREE.Mesh(
        new THREE.CapsuleGeometry(radius, model.height - radius * 2, 8, 24),
        material,
    );
    capsule.position.y = model.height / 2;

    const pointer = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.5, radius, 4), material);
    pointer.rotation.z = -Math.PI / 2;
    pointer.position.set(radius * 1.4, model.height / 2, 0);

    const limbs = [capsule, pointer];
    if (model.arms) {
        for (const side of [-1, 1]) {
            const length = model.height * 0.42;
            const arm = new THREE.Mesh(
                new THREE.CapsuleGeometry(radius * 0.22, length, 4, 10),
                material,
            );
            // Reaching forwards and outwards.
            arm.rotation.set(Math.PI / 2, 0, -side * 0.75);
            arm.position.set(radius * 0.95, model.height * 0.6, side * radius * 1.15);
            limbs.push(arm);
        }
    }
    body.add(...limbs);
    return { body, materials: [material] };
}

/** A straw figure on a post, with a target on its chest. It wobbles when hit. */
function createDummy(
    model: PlainActorModel,
    _radius: number,
    createMaterial: CreateMaterial,
): Shape {
    const body = new THREE.Group();
    const figure = new THREE.Group();
    const wood = createMaterial(0x6b4630);
    const straw = createMaterial(model.color);
    const rope = createMaterial(0x7a4a2a);
    const red = createMaterial(0xd8343c);
    const white = createMaterial(0xf4ead8);
    const add = (
        parent: THREE.Group,
        geometry: THREE.BufferGeometry,
        material: THREE.Material,
        ...at: [number, number, number]
    ) => {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(...at);
        parent.add(mesh);
        return mesh;
    };

    add(body, new THREE.CylinderGeometry(0.5, 0.58, 0.14, 10), wood, 0, 0.07, 0);
    body.add(figure);
    add(figure, new THREE.CylinderGeometry(0.1, 0.12, 1, 8), wood, 0, 0.5, 0);
    add(figure, new THREE.CapsuleGeometry(0.36, 0.5, 6, 14), straw, 0, 1.2, 0);
    add(figure, new THREE.SphereGeometry(0.28, 14, 10), straw, 0, 2, 0);
    const beam = add(figure, new THREE.CylinderGeometry(0.08, 0.08, 1.6, 8), wood, 0, 1.5, 0);
    beam.rotation.x = Math.PI / 2;
    for (const side of [-1, 1]) {
        add(figure, new THREE.SphereGeometry(0.17, 10, 8), straw, 0, 1.5, side * 0.78);
    }
    for (const [y, size] of [
        [0.86, 0.33],
        [1.72, 0.2],
    ] as const) {
        const ring = add(figure, new THREE.TorusGeometry(size, 0.045, 6, 18), rope, 0, y, 0);
        ring.rotation.x = Math.PI / 2;
    }
    for (const [index, size] of [0.3, 0.2, 0.1].entries()) {
        const disc = new THREE.CylinderGeometry(size, size, 0.06, 20);
        const layer = add(figure, disc, index === 1 ? white : red, 0.34 + index * 0.025, 1.22, 0);
        layer.rotation.z = Math.PI / 2;
    }

    let strength = 0;
    return {
        body,
        materials: [wood, straw, rope, red, white],
        // Its post stands in the ground.
        folds: { chest: figure, share: 0.5 },
        sway(clock, step, flash) {
            strength = Math.max(flash, strength * Math.exp(-step * 3.5));
            figure.rotation.z = Math.sin(clock * 17) * strength * 0.13;
            figure.rotation.x = Math.sin(clock * 13 + 1) * strength * 0.08;
        },
    };
}

const MODELS: { [Name in ActorModel['name']]: CreateShape<Extract<ActorModel, { name: Name }>> } = {
    capsule: createCapsule,
    dummy: createDummy,
    witch: createWitch,
    witchMan: createWitchMan,
    witchEnby: createWitchEnby,
    humanWarden: createHumanWarden,
    humanWardenMan: createHumanWardenMan,
    humanWardenEnby: createHumanWardenEnby,
    witchDeer: createWitchDeer,
    witchDeerMan: createWitchDeerMan,
    witchDeerEnby: createWitchDeerEnby,
    dancer: createDancer,
    dancerMan: createDancerMan,
    dancerEnby: createDancerEnby,
    dryad: createDryad,
    dryadMan: createDryadMan,
    dryadEnby: createDryadEnby,
    birdDancer: createBirdDancer,
    birdHexdealer: createBirdHexdealer,
    birdWarden: createBirdWarden,
    honse: createHonse,
    spitter: createSpitter,
    browser: createBrowser,
    doorbuster: createDoorbuster,
    fountainDiva: createDiva,
    loudspeaker: createLoudspeaker,
    stray: createStray,
    floorModel: createFloorModel,
    vendling: createVendling,
    brute: createBrute,
    mender: createMender,
    dockworker: createDockworker,
    rimeling: createRimeling,
    unhugged: createUnhugged,
    waiter: createWaiter,
    couple: createCouple,
    steamerTrunk: createSteamerTrunk,
    footsteps: createFootsteps,
    rat: createRat,
};

export const ACTOR_MODEL_NAMES = Object.keys(MODELS) as ActorModel['name'][];

/** `glow` is how the fixed lights reach it, shared by all actors. */
export function createActorModel(
    model: ActorModel,
    radius: number,
    glow: THREE.Node<'vec3'>,
): BuiltActor {
    const createMaterial = (color: number) => {
        const material = new THREE.MeshStandardNodeMaterial({ color, roughness: 0.6 });
        material.emissiveNode = glow;
        allowCoats(material);
        return material;
    };
    // Each kind is built from a model of its own kind.
    const create = MODELS[model.name] as CreateShape<ActorModel>;
    const shape = create(model, radius, createMaterial);
    shadeBody(shape.body);
    allowLeaving(shape.body);

    const { height, color, light } = model;
    return {
        ...shape,
        height,
        color,
        light,
    };
}

/** Puts the body somewhere, in the middle of whatever it is doing. */
export function placeBody(
    model: BuiltActor,
    position: Vec2,
    facing: number,
    radius: number,
    pose: ActorView['pose'],
): void {
    const { name, progress, heading = facing } = pose ?? { name: 'roll', progress: 0 };
    const { body } = model;
    const roll = name === 'roll' ? Math.max(0, progress) : 0;
    tumble(model, position, { facing, heading }, radius, roll);
    if (name === 'glide' || name === 'leap') {
        // Forwards and backwards they lean by themselves, as the move says.
        const part = Math.sin(Math.min(1, Math.max(0, progress)) * Math.PI);
        tipBody(body, facing, heading, part * 0.2 * Math.abs(Math.sin(heading - facing)));
    }
}

/** Rolls the body over once towards `heading`, from 0 to 1. */
function tumble(
    { body, height }: BuiltActor,
    { x, y }: Vec2,
    { facing, heading }: { facing: number; heading: number },
    radius: number,
    roll: number,
): void {
    // Back on its feet slightly early, so that the end never looks cut off.
    const part = Math.min(1, roll / 0.92);
    const angle = part * Math.PI * 2;
    const curled = 1 - 0.35 * Math.sin(part * Math.PI);
    const centre = (height / 2) * curled;
    // Turn around the middle, which is lower while lying down.
    const aside = Math.sin(angle) * centre;
    const middle = radius + (centre - radius) * Math.abs(Math.cos(angle));
    body.position.set(
        x - aside * Math.cos(heading),
        middle - Math.cos(angle) * centre,
        y - aside * Math.sin(heading),
    );
    tipBody(body, facing, heading, angle);
    body.scale.y = curled;
}

/**
 * The box around every mesh of a body, in the body's own space, so that it moves, turns and grows
 * with it. Measured as it stands now, so call it again when what it wears changes.
 */
export function measureBody(body: THREE.Object3D, box = new THREE.Box3()): THREE.Box3 {
    box.makeEmpty();
    body.updateMatrixWorld(true);
    const toBody = new THREE.Matrix4().copy(body.matrixWorld).invert();
    const toPart = new THREE.Matrix4();
    const part = new THREE.Box3();
    body.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        const { geometry } = child as THREE.Mesh;
        if (!geometry.boundingBox) geometry.computeBoundingBox();
        if (!geometry.boundingBox) return;
        toPart.multiplyMatrices(toBody, child.matrixWorld);
        box.union(part.copy(geometry.boundingBox).applyMatrix4(toPart));
    });
    return box;
}
