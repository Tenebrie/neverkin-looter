import { vec3 } from 'three/tsl';
import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import type { GarmentName, HatName } from '../renderer.ts';
import { createActorModel } from './actorModels.ts';
import { GARMENT_NAMES } from './garments/allGarments.ts';
import { hatModels } from './hatModels.ts';
import { dressActor } from './wornModels.ts';

it('has a hat whose brim shows from above all the way around', () => {
    const createMaterial = (color: number) => new THREE.MeshStandardNodeMaterial({ color });
    const head = new THREE.Group();
    const body = new THREE.Group().add(head);
    dressActor(
        { body, anchors: { head }, materials: [], worn: [], lit: [] },
        [{ name: 'pointedHat', color: 0x3a2560, slot: 'head' }],
        createMaterial,
    );
    body.updateMatrixWorld(true);
    const down = new THREE.Vector3(0, -1, 0);
    for (let around = 0.1; around < Math.PI * 2; around += 0.3) {
        const from = new THREE.Vector3(Math.cos(around) * 0.5, 3, Math.sin(around) * 0.5);
        const [hit] = new THREE.Raycaster(from, down).intersectObject(body);
        // Only faces that look this way are hit, and the top of the brim is the first of them.
        expect(hit?.point.y, `at ${around}`).toBeGreaterThan(0.015);
    }
});

it.each(['dryad', 'witch'] as const)('casts and takes shadows in whatever a %s wears', (name) => {
    const createMaterial = (color: number) => new THREE.MeshStandardNodeMaterial({ color });
    const model = {
        ...createActorModel({ name, color: 0xffffff, height: 2 }, 0.5, vec3(0)),
        worn: [],
        lit: [],
    };
    for (const garment of GARMENT_NAMES) {
        dressActor(model, [{ name: garment, color: 0x808080, slot: 'body' }], createMaterial);
        const unlit: THREE.Object3D[] = [];
        model.body.traverse((child) => {
            if (!(child instanceof THREE.Mesh)) return;
            const casts = child.userData['castsShadow'] !== false;
            if (!child.receiveShadow || child.castShadow !== casts) unlit.push(child);
        });
        expect(unlit, garment).toEqual([]);
    }
});

const createMaterial = (color: number) => new THREE.MeshStandardNodeMaterial({ color });
const createDressed = (name: 'dancer' | 'dryad' | 'witch') => ({
    ...createActorModel({ name, color: 0xffffff, height: 2 }, 0.5, vec3(0)),
    worn: [],
    lit: [],
});
/** How many shapes can be seen of someone, without what they wear. */
const countSeen = ({ body, worn }: ReturnType<typeof createDressed>): number => {
    const hung = new Set<THREE.Object3D>();
    for (const { object } of worn as { object: THREE.Object3D }[])
        object.traverse((child) => hung.add(child));
    let count = 0;
    body.traverseVisible((child) => {
        if (child instanceof THREE.Mesh && !hung.has(child)) count++;
    });
    return count;
};

it.each(['dancer', 'dryad', 'witch'] as const)(
    'hides the head of a %s in a closed hat, and shows it again without',
    (name) => {
        const model = createDressed(name);
        const before = countSeen(model);
        dressActor(
            model,
            [{ name: 'divingHelmet', color: 0xffffff, slot: 'head' }],
            createMaterial,
        );
        expect(model.headParts?.all.visible).toBe(false);
        expect(countSeen(model)).toBeLessThan(before);
        dressActor(model, [], createMaterial);
        expect(countSeen(model)).toBe(before);
    },
);

it('hides a knot of hair under a cap, and leaves the face', () => {
    const model = createDressed('dancer');
    const { all, crest } = model.headParts ?? {};
    dressActor(model, [{ name: 'peakedCap', color: 0xffffff, slot: 'head' }], createMaterial);
    expect([all?.visible, crest?.visible]).toEqual([true, false]);
    dressActor(model, [{ name: 'orrery', color: 0xffffff, slot: 'head' }], createMaterial);
    expect([all?.visible, crest?.visible]).toEqual([true, true]);
});

it.each(Object.entries(hatModels))('builds %s without gaps in its numbers', (name, { build }) => {
    const { object } = build({ name: name as HatName, color: 0x808080 }, createMaterial);
    object.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        const { attributes } = child.geometry as THREE.BufferGeometry;
        for (const attribute of ['position', 'normal', 'color'])
            expect(attributes[attribute]?.array.every(Number.isFinite), attribute).toBe(true);
    });
});

const BODIES = [
    ...(['dancer', 'dancerMan', 'dancerEnby', 'witch', 'witchMan', 'witchEnby'] as const),
    ...(['dryad', 'dryadMan', 'dryadEnby', 'witchDeer', 'witchDeerMan', 'witchDeerEnby'] as const),
    ...(['birdDancer', 'birdHexdealer', 'birdWarden'] as const),
];
const CLOSED = [
    ...([
        'flatCap',
        'souwester',
        'hardHat',
        'cyclingCap',
        'strawHat',
        'veiledHat',
        'plumedHat',
    ] as const),
];

it.each(BODIES.flatMap((name) => CLOSED.map((hat) => [name, hat] as const)))(
    'keeps the hair of a %s inside of the %s',
    (name, hat) => {
        const model = {
            ...createActorModel({ name, color: 0xffffff, height: 2 }, 0.5, vec3(0)),
            worn: [],
            lit: [],
        };
        dressActor(model, [{ name: hat, color: 0x808080, slot: 'head' }], createMaterial);
        model.body.updateMatrixWorld(true);
        const place = model.anchors?.head;
        const [worn] = place?.children ?? [];
        if (!place || !worn || !model.headParts) throw new Error('No head to put a hat on');
        worn.traverse((child) => {
            if (child instanceof THREE.Mesh)
                (child.material as THREE.Material).side = THREE.DoubleSide;
        });
        const toHat = place.matrixWorld.clone().invert();
        const up = new THREE.Vector3(0, 1, 0).transformDirection(place.matrixWorld);
        const [corner, inHat] = [new THREE.Vector3(), new THREE.Vector3()];
        const bare: string[] = [];
        model.headParts.all.traverseVisible((child) => {
            if (!(child instanceof THREE.Mesh)) return;
            const { position } = (child.geometry as THREE.BufferGeometry).attributes;
            for (let index = 0; index < (position?.count ?? 0); index++) {
                corner.fromBufferAttribute(position as THREE.BufferAttribute, index);
                inHat.copy(child.localToWorld(corner)).applyMatrix4(toHat);
                // What is higher than the edge of every one of these hats has to be under it.
                if (inHat.y < 0) continue;
                const hits = new THREE.Raycaster(corner, up).intersectObject(worn);
                if (hits.length === 0)
                    bare.push(
                        inHat
                            .toArray()
                            .map((one) => one.toFixed(2))
                            .join(),
                    );
            }
        });
        expect(bare).toEqual([]);
    },
);

it('ties a tail lower under a cap, where it has no room', () => {
    const model = createDressed('dancer');
    const { loose, tucked } = model.headParts?.tail ?? {};
    expect([loose?.visible, tucked?.visible]).toEqual([true, false]);
    dressActor(model, [{ name: 'flatCap', color: 0xffffff, slot: 'head' }], createMaterial);
    expect([loose?.visible, tucked?.visible]).toEqual([false, true]);
    dressActor(model, [], createMaterial);
    expect([loose?.visible, tucked?.visible]).toEqual([true, false]);
});

/** How many corners there are around either hand, the left one first. */
const countAtHands = ({ body, anchors }: ReturnType<typeof createDressed>): [number, number] => {
    body.updateMatrixWorld(true);
    const count = (hand: THREE.Object3D | undefined) => {
        const at = hand?.getWorldPosition(new THREE.Vector3());
        if (!at) throw new Error('No hand');
        const corner = new THREE.Vector3();
        let near = 0;
        body.traverse((child) => {
            if (!(child instanceof THREE.Mesh) || child.name === 'cloth') return;
            const position = (child.geometry as THREE.BufferGeometry).getAttribute('position');
            for (let index = 0; index < (position?.count ?? 0); index++) {
                corner.fromBufferAttribute(position, index);
                if (child.localToWorld(corner).distanceTo(at) < 0.35) near++;
            }
        });
        return near;
    };
    return [count(anchors?.offHand), count(anchors?.mainHand)];
};

it.each(['witch', 'dryad'] as const)(
    'puts a large glove on the left hand of a %s alone, and takes it off again',
    (name) => {
        const model = createDressed(name);
        model.sway?.(0, 1 / 60, 0, undefined, 1, { worn: 1, isChanged: false });
        const wear = (glove: GarmentName | undefined) => {
            const worn = glove ? [{ name: glove, color: 0x5c3520, slot: 'hands' }] : [];
            dressActor(model, worn, createMaterial);
            return countAtHands(model);
        };
        const bare = wear(undefined);
        const [left, right] = wear('falconryGlove').map((count, side) => count - (bare[side] ?? 0));
        expect(right).toBeGreaterThan(0);
        expect(left).toBeGreaterThan((right ?? 0) * 2);
        expect(wear(undefined)).toEqual(bare);
    },
);
