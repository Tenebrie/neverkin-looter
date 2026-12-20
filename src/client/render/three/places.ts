import * as THREE from 'three/webgpu';
import type { RoomDef } from '../../../sim/content.ts';
import type { Dungeon } from '../../../sim/dungeon.ts';
import type { PlacedObject } from '../../../sim/objects.ts';
import type { ObjectLook, View } from '../renderer.ts';
import { createDungeonBuilder, createTownFloor, distanceToWall } from './floors.ts';
import type { LitArea } from './lightMap.ts';
import { createLightMap, createLitArea } from './lightMap.ts';
import type { PlacedLight } from './lightPool.ts';
import { models } from './propModels.ts';
import type { Part, Prop } from './propParts.ts';
import { createSceneryMaterial, mergeParts } from './propParts.ts';

/** How far the trees go on behind the edge of the town. */
const FOREST = 9;

/** The smallest dungeon that has a floor and every kind of wall. */
const SAMPLE = { cell: 2, rows: ['###', '#.#', '###'], entrance: { x: 3, y: 3 } };

interface Scenery {
    object: THREE.Object3D;
    moving: NonNullable<Prop['moving']>[];
    lights: PlacedLight[];
    dispose(): void;
}

/** Numbers from 0 to 1 that depend only on the position, so scenery never changes. */
function randomAt(x: number, y: number): () => number {
    let state = Math.round(x * 73 + y * 1931) * 7919;
    return () => {
        state = Math.imul(state ^ (state >>> 15), 0x2c1b3c6d) + 0x6d2b79f5;
        return ((state ^ (state >>> 12)) >>> 0) / 2 ** 32;
    };
}

/** Draws the town and the rift: their floors, everything that stands around, and the main light. */
export function createPlaces(
    scene: THREE.Scene,
    room: RoomDef,
    looks: Readonly<Record<string, ObjectLook>>,
) {
    const edge = FOREST + 2;
    const townLight = createLitArea({
        x: -room.width / 2 - edge,
        z: -room.height / 2 - edge,
        width: room.width + edge * 2,
        depth: room.height + edge * 2,
    });
    const light = createLightMap(townLight);
    const material = createSceneryMaterial(light);
    const buildDungeon = createDungeonBuilder(light);

    const build = (objects: readonly PlacedObject[]): Scenery => {
        const group = new THREE.Group();
        const parts: { part: Part; place: THREE.Matrix4 }[] = [];
        const moving: Scenery['moving'] = [];
        const lights: Scenery['lights'] = [];
        for (const { kind, position } of objects) {
            const look = looks[kind];
            if (!look) throw new Error(`No look for object kind: ${kind}`);
            const { x, y: z } = position;
            const prop = models[look.model](look, randomAt(x, z));
            const place = new THREE.Matrix4().makeTranslation(x, 0, z);
            for (const part of prop.parts ?? []) parts.push({ part, place });
            if (prop.moving) {
                const holder = new THREE.Group();
                holder.position.set(x, 0, z);
                holder.add(prop.moving.object);
                group.add(holder);
                moving.push(prop.moving);
            }
            if (look.light) {
                lights.push({ ...look.light, x, height: prop.lightHeight ?? 1.5, z });
            }
        }
        if (parts.length > 0) {
            const mesh = new THREE.Mesh(mergeParts(parts), material);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            group.add(mesh);
            for (const { part } of parts) part.shape.dispose();
        }
        scene.add(group);
        return {
            object: group,
            moving,
            lights,
            dispose() {
                group.removeFromParent();
                group.traverse((child) => {
                    if (child instanceof THREE.Mesh) (child as THREE.Mesh).geometry.dispose();
                });
            },
        };
    };

    scene.add(createTownFloor(light));
    const town = build([...(room.objects ?? []), ...forestAround(room, looks)]);

    const ambient = new THREE.AmbientLight(0x90a0ff, 0.5);
    scene.add(ambient);
    const main = new THREE.PointLight(0xffc080, 500, 46);
    main.castShadow = true;
    scene.add(main);

    let shown: View['rift'] = null;
    let rift: Scenery | undefined;
    let dungeon:
        { plan: Dungeon; built: ReturnType<typeof buildDungeon>; lit: LitArea } | undefined;

    /** Work for the next frames, one piece each. All at once, it would be a noticeable pause. */
    let pending: (() => void)[] = [];

    const showDungeon = (plan: Dungeon | undefined) => {
        // Compared by content, because every message brings a new object.
        if (dungeon && plan && JSON.stringify(dungeon.plan) === JSON.stringify(plan)) return;
        dungeon?.built.object.removeFromParent();
        dungeon?.built.dispose();
        dungeon?.lit.dispose();
        dungeon = undefined;
        if (!plan) return;
        const { origin, cell, rows } = plan;
        const built = buildDungeon(plan);
        scene.add(built.object);
        const lit = createLitArea({
            x: origin.x,
            z: origin.y,
            width: (rows[0]?.length ?? 0) * cell,
            depth: rows.length * cell,
            toWall: distanceToWall(plan),
        });
        dungeon = { plan, built, lit };
    };

    const update = (next: View['rift']) => {
        if (shown === next) return;
        shown = next;
        const lights = () => [...town.lights, ...(rift?.lights ?? [])];
        pending = [
            () => {
                rift?.dispose();
                rift = next ? build(next.objects) : undefined;
            },
            () => townLight.light(lights()),
            () => showDungeon(next?.dungeon),
            () => dungeon?.lit.light(lights()),
        ];
    };
    townLight.light(town.lights);

    // Preparing a shader takes long enough to notice, so draw one of everything while loading. The
    // samples stay around, or the shaders would be thrown away again.
    const samples = new THREE.Group();
    const everything = build(
        Object.keys(looks).map((kind) => ({ kind, position: { x: 0, y: 0 } })),
    );
    samples.add(everything.object, buildDungeon({ ...SAMPLE, origin: { x: 0, y: 0 } }).object);
    samples.position.y = -50;
    samples.traverse((child) => (child.frustumCulled = false));
    scene.add(samples);
    let isFirstFrame = true;

    return {
        light,
        show(
            { rift: next, isInRift, focus }: Pick<View, 'rift' | 'isInRift' | 'focus'>,
            clock: number,
        ): void {
            samples.visible = isFirstFrame;
            isFirstFrame = false;
            update(next);
            // Whoever is already inside, such as after a refresh, needs the floor right away.
            do pending.shift()?.();
            while (isInRift && !dungeon && pending.length > 0);
            light.show(isInRift && dungeon ? dungeon.lit : townLight, clock);
            if (isInRift) {
                // A faint light above the player, so that walls hide what is behind them.
                main.position.set(focus.x, 8, focus.y + 1);
                main.color.set(0xb8b0ff);
                main.intensity = 170;
                ambient.intensity = 0.4;
            } else {
                main.position.set(1, 9, 1);
                main.color.set(0xffc48c);
                main.intensity = 420;
                ambient.intensity = 0.55;
            }
            const scenery = [town, ...(rift ? [rift] : [])];
            for (const { moving } of scenery) for (const { update: move } of moving) move(clock);
        },
    };
}

/** More trees behind the edge, which nobody can reach. */
function forestAround(
    { width, height }: RoomDef,
    looks: Readonly<Record<string, ObjectLook>>,
): PlacedObject[] {
    const kind = Object.keys(looks).find((name) => looks[name]?.model === 'tree');
    if (kind === undefined) return [];
    const trees: PlacedObject[] = [];
    const step = 2.7;
    for (let y = -height / 2 - FOREST; y <= height / 2 + FOREST; y += step) {
        for (let x = -width / 2 - FOREST; x <= width / 2 + FOREST; x += step) {
            const random = randomAt(x, y);
            const position = { x: x + random() * 1.6 - 0.8, y: y + random() * 1.6 - 0.8 };
            const isOutside =
                Math.abs(position.x) > width / 2 + 0.9 || Math.abs(position.y) > height / 2 + 0.9;
            if (isOutside) trees.push({ kind, position });
        }
    }
    return trees;
}
