import * as THREE from 'three/webgpu';
import type { Vec2 } from '../../../sim/world.ts';
import type { ActorModel, ActorView, ModelLight, PlainActorModel } from '../renderer.ts';
import { createDryad } from './dryadModel.ts';
import { createBrute } from './monsters/bruteModel.ts';
import { createDockworker } from './monsters/dockworkerModel.ts';
import { createMender } from './monsters/menderModel.ts';
import { createRimeling } from './monsters/rimelingModel.ts';
import { createSpitter } from './monsters/spitterModel.ts';
import { createUnhugged } from './monsters/unhuggedModel.ts';
import { createRat } from './ratModel.ts';
import { createWitch } from './witchModel.ts';
import type { Garment } from './personShapes.ts';
import type { Anchor } from './wornModels.ts';

const HEALTH_BAR_WIDTH = 1.2;
// The barrier's bar, just above the health bar.
const BARRIER_OFFSET = 0.12;
const BARRIER_THICKNESS = 0.08;
const BARRIER_COLOR = 0xc4ecff;
// A buff that fills up, such as static buildup, just below it.
const METER_OFFSET = -0.12;
const METER_THICKNESS = 0.07;

/** An actor as it stands in the scene. */
export interface BuiltActor {
    body: THREE.Group;
    /** Lit up when it is hit. */
    materials: readonly THREE.MeshStandardNodeMaterial[];
    /** Where worn things go, on those that can wear them. They move along with the body. */
    anchors?: Partial<Record<Anchor, THREE.Object3D>>;
    /** Puts on garments, on those whose clothes can change. */
    wear?: (garments: readonly Garment[]) => void;
    /**
     * Moves parts of the body, if they can. `step` is the time since the last call, and `health` what
     * is left of it, from 0 to 1.
     */
    sway?: (
        clock: number,
        step: number,
        flash: number,
        pose: ActorView['pose'],
        health?: number,
    ) => void;
    height: number;
    color: number;
    light: ModelLight | undefined;
    bar: THREE.Group;
    barFill: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
    /** Behind the fill, for health that is being lost or gained. */
    barChange: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
    /** A thinner bar on top, for those with a barrier. */
    barrier: THREE.Group;
    barrierFill: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
    /** A thinner bar below, for a buff that fills up, see `ActorView.meter`. */
    meter: THREE.Group;
    meterFill: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
}

type Shape = Pick<BuiltActor, 'body' | 'materials' | 'sway' | 'wear' | 'anchors'>;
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
    dryad: createDryad,
    spitter: createSpitter,
    brute: createBrute,
    mender: createMender,
    dockworker: createDockworker,
    rimeling: createRimeling,
    unhugged: createUnhugged,
    rat: createRat,
};

/** `glow` is how the fixed lights reach it, shared by all actors. */
export function createActorModel(
    model: ActorModel,
    radius: number,
    glow: THREE.Node<'vec3'>,
): BuiltActor {
    const createMaterial = (color: number) => {
        const material = new THREE.MeshStandardNodeMaterial({ color, roughness: 0.6 });
        material.emissiveNode = glow;
        return material;
    };
    // Each kind is built from a model of its own kind.
    const create = MODELS[model.name] as CreateShape<ActorModel>;
    const shape = create(model, radius, createMaterial);
    // Parts too thin to cast a shadow worth drawing say so, see `ratModel.ts`.
    shape.body.traverse((child) => {
        child.castShadow = child.userData.castsShadow !== false;
        child.receiveShadow = true;
    });

    const bar = new THREE.Group();
    const barPart = (color: number, renderOrder: number, parent = bar, thickness = 0.14) => {
        const part = new THREE.Mesh(
            new THREE.PlaneGeometry(HEALTH_BAR_WIDTH, thickness),
            new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true }),
        );
        part.renderOrder = renderOrder;
        parent.add(part);
        return part;
    };
    barPart(0x101018, 1);
    const barChange = barPart(0xffffff, 2);
    const barFill = barPart(model.color, 3);
    const barrier = new THREE.Group();
    barrier.position.y = BARRIER_OFFSET;
    bar.add(barrier);
    barPart(0x101018, 1, barrier, BARRIER_THICKNESS).material.opacity = 0.8;
    const barrierFill = barPart(BARRIER_COLOR, 3, barrier, BARRIER_THICKNESS * 0.6);
    const meter = new THREE.Group();
    meter.position.y = METER_OFFSET;
    bar.add(meter);
    barPart(0x101018, 1, meter, METER_THICKNESS).material.opacity = 0.8;
    const meterFill = barPart(0xffffff, 3, meter, METER_THICKNESS * 0.6);

    const { height, color, light } = model;
    return {
        ...shape,
        height,
        color,
        light,
        bar,
        barFill,
        barChange,
        barrier,
        barrierFill,
        meter,
        meterFill,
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
    const { name, progress } = pose ?? { name: 'roll', progress: 0 };
    tumble(model, position, facing, radius, name === 'roll' ? Math.max(0, progress) : 0);
    const { body } = model;
    if (name === 'leap') {
        const part = Math.max(0, progress);
        body.position.y += Math.sin(part * Math.PI) * 1.1;
        body.rotation.z = Math.cos(part * Math.PI) * 0.35 * Math.min(1, part * 8);
    } else if (name === 'kick') {
        // She turns around, gathers herself, and then strikes all at once.
        const part = 1 + Math.min(0, progress);
        const back = Math.max(0, (progress - 0.4) / 0.6);
        const turned = Math.min(1, part / 0.7) * (1 - back);
        const struck = Math.max(0, (part - 0.7) / 0.3) * (1 - back);
        body.rotation.y += turned * turned * (3 - 2 * turned) * Math.PI;
        body.rotation.z = turned * 0.12 - struck * 0.65;
        body.position.y += struck * 0.35;
    }
}

/** Rolls the body forwards once, from 0 to 1. */
function tumble(
    { body, height }: BuiltActor,
    { x, y }: Vec2,
    facing: number,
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
        x - aside * Math.cos(facing),
        middle - Math.cos(angle) * centre,
        y - aside * Math.sin(facing),
    );
    body.rotation.set(0, -facing, -angle);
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

/** Fills a part of the health bar from the left. */
export function fillBar(part: THREE.Object3D, amount: number): void {
    part.scale.x = Math.max(amount, 0.001);
    part.position.x = ((amount - 1) * HEALTH_BAR_WIDTH) / 2;
}

export function disposeActorModel({ body, bar }: BuiltActor) {
    for (const root of [body, bar]) {
        root.removeFromParent();
        root.traverse((child) => {
            if (!(child instanceof THREE.Mesh)) return;
            const mesh = child as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
            mesh.geometry.dispose();
            mesh.material.dispose();
            if (child instanceof THREE.SkinnedMesh) (child as THREE.SkinnedMesh).skeleton.dispose();
        });
    }
}
