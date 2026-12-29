import { vec3 } from 'three/tsl';
// @ts-expect-error three.js has no types for its insides, and this is about what they keep.
import RenderObjectsOfThree from 'three/src/renderers/common/RenderObjects.js';
import * as THREE from 'three/webgpu';
import { beforeEach, expect, it, vi } from 'vitest';
import type { TilesetDef } from '../../../sim/tileset.ts';
import type { ActorModel, EntityView, HatName, View, WeaponName } from '../renderer.ts';
import { ACTOR_MODEL_NAMES, createActorModel } from './actorModels.ts';
import { createBodyOutline } from './bodyOutline.ts';
import { borrowShape, discardObject } from './discardObject.ts';
import { createFragileProp } from './fragileProps.ts';
import { GARMENT_NAMES } from './garments/allGarments.ts';
import { hatModels } from './hatModels.ts';
import { createPlaces } from './places.ts';
import { weaponModels } from './weaponShapes.ts';
import { dressActor } from './wornModels.ts';

/** Of all that three.js has, what remembers what it has drawn. */
interface RenderObjects {
    get(
        object: THREE.Object3D,
        material: THREE.Material,
        ...drawnBy: unknown[]
    ): { getMaterialCacheKey(): number };
    _renderObjects: Set<{ object: THREE.Object3D }>;
}
const Remembered = RenderObjectsOfThree as new (...parts: unknown[]) => RenderObjects;

/** Draws as the renderer does, once for the shadows and once for the picture, up to where it needs a GPU. */
function createDrawing() {
    const nothing = () => undefined;
    const renderer = {
        _currentSourceMaterial: null,
        contextNode: { id: 0, version: 0 },
        backend: { isWebGPUBackend: true },
    };
    const nodes = { getCacheKey: () => 0, getCustomProgramCacheKey: () => '', delete: nothing };
    const geometries = { deleteVertexState: nothing, deleteNodeAttributes: nothing };
    const remembered = new Remembered(
        ...[renderer, nodes, geometries, { delete: nothing }, { deleteForRender: nothing }, {}],
    );
    const camera = new THREE.PerspectiveCamera();
    const lights = new THREE.EventDispatcher();
    const passes = [{ stateKey: 'shadow' }, { stateKey: 'picture' }];
    /** Those with buffers on the GPU. */
    const shapes = new Set<THREE.BufferGeometry>();
    return {
        draw: (scene: THREE.Object3D): void => {
            scene.traverseVisible((child) => {
                if (!(child instanceof THREE.Mesh)) return;
                const { geometry, material } = child as THREE.Mesh;
                if (!shapes.has(geometry)) {
                    shapes.add(geometry);
                    const forget = () => {
                        shapes.delete(geometry);
                        geometry.removeEventListener('dispose', forget);
                    };
                    geometry.addEventListener('dispose', forget);
                }
                for (const pass of passes)
                    for (const one of [material].flat())
                        remembered.get(child, one, scene, camera, lights, pass, null);
            });
        },
        /** What three.js still has, whether it is in the scene or not. */
        count: () => ({ drawn: remembered._renderObjects.size, shapes: shapes.size }),
        isRemembered: (object: THREE.Object3D) =>
            [...remembered._renderObjects].some((one) => one.object === object),
    };
}

const NOTHING = { drawn: 0, shapes: 0 };
const createMaterial = (color: number) => new THREE.MeshStandardNodeMaterial({ color });
const createBody = (name: ActorModel['name']) => ({
    ...createActorModel({ name, color: 0x808080, height: 2 } as ActorModel, 0.5, vec3(0)),
    worn: [],
    lit: [],
});

beforeEach(() => {
    vi.stubGlobal('window', { innerWidth: 1000, innerHeight: 800 });
    return () => vi.unstubAllGlobals();
});

it('lets go of everything in it, and leaves alone what belongs to others', () => {
    const { draw, count, isRemembered } = createDrawing();
    const scene = new THREE.Scene();
    const material = createMaterial(0xffffff);
    const stays = new THREE.Mesh(new THREE.BoxGeometry(), material);
    const goes = new THREE.Group().add(
        new THREE.Mesh(new THREE.BoxGeometry(), material),
        borrowShape(new THREE.Mesh(stays.geometry, material)),
    );
    scene.add(stays, goes);
    draw(scene);
    expect(count()).toEqual({ drawn: 6, shapes: 2 });
    discardObject(goes);
    expect(goes.parent).toBeNull();
    expect(count()).toEqual({ drawn: 2, shapes: 1 });
    expect(isRemembered(stays)).toBe(true);
});

it.each(ACTOR_MODEL_NAMES)('forgets a %s that is gone, also while it was pointed at', (name) => {
    const { draw, count } = createDrawing();
    const scene = new THREE.Scene();
    const outline = createBodyOutline(0xffffff);
    const { body, sway } = createBody(name);
    scene.add(body);
    draw(scene);
    const before = count();
    outline.show(body);
    draw(scene);
    expect(count().drawn).toBeGreaterThan(before.drawn);
    outline.show(undefined);
    expect(count()).toEqual(before);
    outline.show(body);
    sway?.(1, 0.1, 0, undefined);
    draw(scene);
    outline.forget(body);
    discardObject(body);
    expect(count()).toEqual(NOTHING);
});

it('forgets the outlines of all that were pointed at, one after another', () => {
    const { draw, count } = createDrawing();
    const scene = new THREE.Scene();
    const outline = createBodyOutline(0xffffff);
    const bodies = Array.from({ length: 10 }, () => createBody('stray').body);
    scene.add(...bodies);
    draw(scene);
    const before = count();
    for (const body of bodies) {
        outline.show(body);
        draw(scene);
    }
    outline.show(undefined);
    expect(count()).toEqual(before);
});

it.each(['dancer', 'dryad', 'witch'] as const)('forgets what a %s wore before', (name) => {
    const { draw, count } = createDrawing();
    const scene = new THREE.Scene();
    const model = createBody(name);
    scene.add(model.body);
    const looks = [
        ...GARMENT_NAMES.map((garment) => ({ name: garment, slot: 'body' })),
        ...(Object.keys(hatModels) as HatName[]).map((hat) => ({ name: hat, slot: 'head' })),
        ...(Object.keys(weaponModels) as WeaponName[]).flatMap((weapon) => [
            { name: weapon, slot: 'mainHand' },
            { name: weapon, slot: 'offHand' },
        ]),
    ];
    const wearAll = () => {
        for (const look of looks) {
            dressActor(model, [{ ...look, color: 0x808080 }], createMaterial);
            draw(scene);
        }
        dressActor(model, [], createMaterial);
        draw(scene);
        return count();
    };
    // Some parts of the body only show with some clothes, so all have been seen after the first time.
    const before = wearAll();
    expect(wearAll()).toEqual(before);
    discardObject(model.body);
    expect(count()).toEqual(NOTHING);
});

it.each([false, true])('forgets a thing that broke, with its image in the water: %s', (isWet) => {
    const { draw, count } = createDrawing();
    const scene = new THREE.Scene();
    const shape = new THREE.BoxGeometry(1, 2, 1).toNonIndexed();
    const colors = new Float32Array(shape.getAttribute('position').count * 3);
    shape.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const material = createMaterial(0xffffff);
    const mirror = (image: THREE.BufferGeometry) => new THREE.Mesh(image, material);
    const prop = createFragileProp(shape, { x: 0, y: 0 }, material, isWet ? mirror : undefined);
    scene.add(prop.object);
    draw(scene);
    const toppled = {
        prop: 0,
        position: { x: 0, y: 0 },
        heading: 0,
        speed: 3,
        since: 0,
        lands: 0.2,
    };
    const around = { focus: { x: 0, y: 0 }, walkers: [], toWall: () => Infinity };
    for (let frame = 0; frame < 5; frame++) {
        prop.show(toppled, 0.1, around);
        draw(scene);
    }
    // Only its pieces are left.
    expect(count()).toEqual({ drawn: 2, shapes: 1 });
    discardObject(prop.object);
    expect(count()).toEqual(NOTHING);
});

const brick = { file: 'missing', weight: 1 };
const TILESET: TilesetDef = {
    walls: { pieces: [brick], top: { edge: 0x404040, back: 0x101010 }, shade: 0.1 },
    ground: {
        surface: 'stone',
        slabs: { width: 1, depth: 1, colors: [0x505050, 0x606060] },
    },
    water: {
        color: 0x203040,
        scum: { color: 0x405030, share: 0.2 },
        edge: { pieces: [brick] },
        glass: { color: 0x8090a0, bottom: 0, top: 1, behind: 0.1 },
    },
    props: {
        pillars: ['lamp'],
        wayLamp: 'lamp',
        sideLamp: 'lamp',
        growth: 'lamp',
        corners: ['lamp'],
    },
};
const LAMP = { name: 'file', file: 'missing', color: 0xffc080 } as const;

it('forgets a rift, all that stood in it and every entity, once they are gone', () => {
    const { draw, count } = createDrawing();
    const scene = new THREE.Scene();
    const places = createPlaces(
        scene,
        {
            room: { width: 20, height: 20, obstacles: [] },
            props: { lamp: { model: LAMP }, vase: { model: LAMP, solid: 0.3, topples: 5 } },
            tilesets: { cave: TILESET },
        } as unknown as Parameters<typeof createPlaces>[1],
        new Map(),
        { look: new THREE.DataArrayTexture(), lean: new THREE.DataArrayTexture(), plain: [] },
    );
    const camera = new THREE.PerspectiveCamera();
    const show = (rift: View['rift'], entities: EntityView[], toppled: View['toppled'] = []) => {
        const empty = { focus: { x: 1005, y: 1003 }, drops: [], actors: [] };
        // One piece of what there is to build each frame.
        for (let frame = 0; frame < 12; frame++) {
            const view = { rift, isInRift: rift !== null, entities, toppled, ...empty };
            places.show(view, frame, 0.1, camera);
            scene.traverse((child) => (child.visible = true));
            draw(scene);
        }
    };
    show(null, []);
    const before = count();
    const rift = {
        dungeon: {
            origin: { x: 1000, y: 1000 },
            cell: 2,
            rows: ['######', '#...~#', '#...~#', '######'],
            entrance: { x: 1003, y: 1003 },
        },
        props: [
            { kind: 'lamp', position: { x: 1003, y: 1003 } },
            { kind: 'lamp', position: { x: 1007, y: 1003 } },
            { kind: 'vase', position: { x: 1007, y: 1005 } },
        ],
        tileset: 'cave',
    };
    const entities = (['portal', 'tin', 'statue'] as const).map((name, id) => ({
        ...{ id, kind: name, position: { x: 1003, y: 1005 } },
        model: { name, color: 0x80c0ff },
    }));
    const toppled = { prop: 2, position: { x: 1007, y: 1005 }, heading: 0, speed: 3, since: 0 };
    for (let visit = 0; visit < 2; visit++) {
        show(rift, entities);
        expect(count().drawn).toBeGreaterThan(before.drawn);
        show(rift, entities, [{ ...toppled, lands: 0.2 }]);
        show(null, []);
        expect(count()).toEqual(before);
    }
});
