import * as THREE from 'three/webgpu';
import { shadeBody } from './shadows.ts';
import type { GarmentName, HatName, WeaponName, WornModel, WornView } from '../renderer.ts';
import type { BuildWorn, BuiltWorn, CreateMaterial } from './builtWorn.ts';
import { buildPainted } from './builtWorn.ts';
import { getGarments } from './garments/allGarments.ts';
import type { HeadParts } from './hatModels.ts';
import { hatModels, hideUnderHat } from './hatModels.ts';
import type { Garment } from './personShapes.ts';
import type { HeldWeapons } from './weaponHands.ts';
import type { WeaponShape } from './weapons/weaponParts.ts';
import { weaponModels } from './weaponShapes.ts';

/** Places on a body where worn things go. Each actor model has those that make sense for it. */
export type Anchor = 'head' | 'back' | 'mainHand' | 'offHand';

const GOLD = 0xffc65a;

function addMesh(
    parent: THREE.Object3D,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    at: readonly [number, number, number],
    turnZ = 0,
) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...at);
    mesh.rotation.z = turnZ;
    parent.add(mesh);
}

/** A leather pad across the back, with a bag hanging on either side. */
const saddlebags: BuildWorn = ({ color }, createMaterial) => {
    const object = new THREE.Group();
    const leather = createMaterial(color);
    const dark = createMaterial(new THREE.Color(color).multiplyScalar(0.6).getHex());
    const gold = createMaterial(GOLD);
    addMesh(object, new THREE.BoxGeometry(0.5, 0.05, 0.5), leather, [0, 0.01, 0]);
    addMesh(object, new THREE.BoxGeometry(0.07, 0.03, 0.64), dark, [0, 0.04, 0]);
    for (const side of [-1, 1]) {
        addMesh(object, new THREE.BoxGeometry(0.36, 0.3, 0.13), leather, [0, -0.2, side * 0.31]);
        addMesh(object, new THREE.BoxGeometry(0.37, 0.11, 0.14), dark, [0, -0.1, side * 0.315]);
        addMesh(object, new THREE.BoxGeometry(0.05, 0.05, 0.02), gold, [0, -0.14, side * 0.39]);
    }
    return { object, materials: [leather, dark, gold] };
};

/** How far apart cards lie in a hand of them, in metres, and how far spread they are at rest. */
const FAN = { gap: 0.011, atRest: 0.22 };

/** A weapon, and how it opens up while it is used, if it does. */
function buildWeapon(
    createMaterial: CreateMaterial,
    { body, shine, fan }: WeaponShape,
): BuiltWorn & { open?: (used: number) => void } {
    const built = buildPainted(createMaterial, [body], shine ? [shine] : []);
    if (!fan) return built;
    const cards = fan.cards.map((card, index) => {
        const made = buildPainted(createMaterial, [card.body], card.shine ? [card.shine] : []);
        made.object.position.z = (index - (fan.cards.length - 1) / 2) * FAN.gap;
        built.object.add(made.object);
        return made;
    });
    const open = (used: number) => {
        const spread = FAN.atRest + (1 - FAN.atRest) * used;
        for (const [index, { object }] of cards.entries())
            object.rotation.z = (index / Math.max(1, cards.length - 1) - 0.5) * fan.angle * spread;
    };
    open(0);
    return {
        ...built,
        materials: [...built.materials, ...cards.flatMap((one) => one.materials)],
        open,
    };
}

/**
 * How to build what hangs on a body besides hats and weapons, and where it goes. Garments take the shape
 * of the body instead, see `garments/allGarments.ts`.
 */
const wornModels: Record<
    Exclude<WornModel['name'], GarmentName | HatName | WeaponName>,
    { anchor: Anchor; build: BuildWorn }
> = {
    saddlebags: { anchor: 'back', build: saddlebags },
};

/** An actor that can be dressed: what it wears, and every material that lights up with it. */
export interface Dressed {
    body: THREE.Object3D;
    anchors?: Partial<Record<Anchor, THREE.Object3D>>;
    headParts?: HeadParts;
    /** Puts on garments, and one's own clothes where those leave a place free. */
    wear?: (garments: readonly Garment[]) => void;
    /** Takes weapons in hand, which are drawn at the anchors of the hands. */
    hold?: (weapons: HeldWeapons) => void;
    materials: readonly THREE.MeshStandardNodeMaterial[];
    worn: BuiltWorn[];
    lit: readonly THREE.MeshStandardNodeMaterial[];
}

const isHung = (name: WornModel['name']): name is keyof typeof wornModels =>
    Object.hasOwn(wornModels, name);

const isHat = (name: WornModel['name']): name is HatName => Object.hasOwn(hatModels, name);

const isWeapon = (name: WornModel['name']): name is WeaponName => Object.hasOwn(weaponModels, name);

/** Differs whenever someone has to be dressed anew. */
export const getWornKey = (worn: readonly WornView[]): string =>
    worn.map(({ name, color, trim, slot }) => `${name}:${color}:${trim}:${slot}`).join();

/** Puts on what is worn, after taking off what was. */
export function dressActor(
    model: Dressed,
    worn: readonly WornView[],
    createMaterial: CreateMaterial,
): void {
    for (const { object } of model.worn) {
        object.removeFromParent();
        object.traverse((child) => {
            if (child instanceof THREE.Mesh) (child.geometry as THREE.BufferGeometry).dispose();
        });
    }
    const held: HeldWeapons = {};
    model.worn = worn.flatMap((wornModel) => {
        const { name, slot } = wornModel;
        if (isWeapon(name)) {
            const weapon = weaponModels[name];
            const isOff = slot === 'offHand';
            const hand = model.anchors?.[isOff ? 'offHand' : 'mainHand'];
            if (!hand) return [];
            const shape = weapon.create(wornModel);
            shape.body.computeBoundingBox();
            const behind = Math.max(0, -(shape.body.boundingBox?.min.x ?? 0));
            const built = buildWeapon(createMaterial, shape);
            held[isOff ? 'off' : 'main'] = { ...weapon, behind, open: built.open };
            hand.add(built.object);
            return [built];
        }
        if (!isHat(name) && !isHung(name)) return [];
        const { anchor, build } = isHat(name)
            ? { anchor: 'head' as const, build: hatModels[name].build }
            : wornModels[name];
        const place = model.anchors?.[anchor];
        if (!place) return [];
        const built = build(wornModel, createMaterial);
        place.add(built.object);
        return [built];
    });
    hideUnderHat(
        model.headParts,
        worn.flatMap(({ name }) => (isHat(name) ? hatModels[name].hides : [])),
    );
    model.hold?.(held);
    model.wear?.(getGarments(worn));
    shadeBody(model.body);
    model.lit = [...model.materials, ...model.worn.flatMap(({ materials }) => materials)];
}
