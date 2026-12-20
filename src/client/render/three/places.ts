import * as THREE from 'three/webgpu';
import type { Content, RoomDef } from '../../../sim/content.ts';
import type { Dungeon } from '../../../sim/dungeon.ts';
import type { Prop } from '../../../sim/entities.ts';
import type { Vec2 } from '../../../sim/world.ts';
import type { EntityView, StillModel, View } from '../renderer.ts';
import { createDungeonBuilder, createTownFloor, distanceToWall } from './floors.ts';
import type { LitArea } from './lightMap.ts';
import { createLightMap, createLitArea } from './lightMap.ts';
import type { PlacedLight } from './lightPool.ts';
import type { BuiltModel, Part } from './modelParts.ts';
import { createPartsMaterial, mergeParts } from './modelParts.ts';
import { stillModels } from './stillModels.ts';

/** How far the trees go on behind the edge of the town. */
const FOREST = 9;

/** The smallest dungeon that has a floor and every kind of wall. */
const SAMPLE = { cell: 2, rows: ['###', '#.#', '###'], entrance: { x: 3, y: 3 } };

interface PlacedModel {
    model: StillModel;
    position: Readonly<Vec2>;
}

/** Models that were built together, and are drawn all at once. */
interface Group {
    object: THREE.Object3D;
    moving: NonNullable<BuiltModel['moving']>[];
    lights: PlacedLight[];
    dispose(): void;
}

/** Numbers from 0 to 1 that depend only on the position, so nothing ever changes its shape. */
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
    { room, props = {}, entities: entityDefs = {} }: Content,
) {
    const edge = FOREST + 2;
    const townLight = createLitArea({
        x: -room.width / 2 - edge,
        z: -room.height / 2 - edge,
        width: room.width + edge * 2,
        depth: room.height + edge * 2,
    });
    const light = createLightMap(townLight);
    const material = createPartsMaterial(light);
    const buildDungeon = createDungeonBuilder(light);

    const build = (placed: readonly PlacedModel[]): Group => {
        const group = new THREE.Group();
        const parts: { part: Part; place: THREE.Matrix4 }[] = [];
        const moving: Group['moving'] = [];
        const lights: Group['lights'] = [];
        for (const { model, position } of placed) {
            const { x, y: z } = position;
            const built = stillModels[model.name](model, randomAt(x, z));
            const place = new THREE.Matrix4().makeTranslation(x, 0, z);
            for (const part of built.parts ?? []) parts.push({ part, place });
            if (built.moving) {
                const holder = new THREE.Group();
                holder.position.set(x, 0, z);
                holder.add(built.moving.object);
                group.add(holder);
                moving.push(built.moving);
            }
            if (model.light) {
                lights.push({ ...model.light, x, height: built.lightHeight ?? 1.5, z });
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

    const buildProps = (placed: readonly Prop[]) =>
        build(
            placed.flatMap(({ kind, position }) => {
                const model = props[kind]?.model;
                return model ? [{ model, position }] : [];
            }),
        );

    scene.add(createTownFloor(light));
    const town = buildProps([...(room.props ?? []), ...forestAround(room, props)]);

    const ambient = new THREE.AmbientLight(0x90a0ff, 0.5);
    scene.add(ambient);
    const main = new THREE.PointLight(0xffc080, 500, 46);
    main.castShadow = true;
    scene.add(main);

    let shown: View['rift'] = null;
    let riftProps: Group | undefined;
    let dungeon:
        { plan: Dungeon; built: ReturnType<typeof buildDungeon>; lit: LitArea } | undefined;
    const entities = new Map<number, Group & PlacedModel>();

    /** Work for the next frames, one piece each. All at once, it would be a noticeable pause. */
    let pending: (() => void)[] = [];

    const getLights = () =>
        [town, ...(riftProps ? [riftProps] : []), ...entities.values()].flatMap(
            ({ lights }) => lights,
        );
    /** Whatever stands still lights up the whole place, which is worked out once. */
    const relight = [() => townLight.light(getLights()), () => dungeon?.lit.light(getLights())];

    const showDungeon = (plan: Dungeon | undefined) => {
        // Compared by content, because a new connection brings a new object.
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

    /** Returns whether anything that shines came or went. */
    const updateEntities = (next: readonly EntityView[]): boolean => {
        let changed = false;
        const unused = new Set(entities.keys());
        const remove = (id: number) => {
            const old = entities.get(id);
            changed ||= Boolean(old && old.lights.length > 0);
            old?.dispose();
            entities.delete(id);
        };
        for (const { id, model, position } of next) {
            unused.delete(id);
            const old = entities.get(id);
            const { x, y } = position;
            if (old?.model === model && old.position.x === x && old.position.y === y) continue;
            remove(id);
            const group = { ...build([{ model, position }]), model, position };
            entities.set(id, group);
            changed ||= group.lights.length > 0;
        }
        for (const id of unused) remove(id);
        return changed;
    };

    const update = (next: View['rift'], nextEntities: readonly EntityView[]) => {
        const isRelit = updateEntities(nextEntities);
        const isOther = shown?.dungeon !== next?.dungeon;
        shown = next;
        if (isOther) {
            pending = [
                () => {
                    riftProps?.dispose();
                    riftProps = next ? buildProps(next.props) : undefined;
                },
                () => showDungeon(next?.dungeon),
            ];
        }
        if (isOther || isRelit)
            pending = [...pending.filter((piece) => !relight.includes(piece)), ...relight];
    };

    // Preparing a shader takes long enough to notice, so draw one of everything while loading. The
    // samples stay around, or the shaders would be thrown away again.
    const samples = new THREE.Group();
    const everything = build(
        [...Object.values(props), ...Object.values(entityDefs)].flatMap(({ model }) =>
            model ? [{ model, position: { x: 0, y: 0 } }] : [],
        ),
    );
    samples.add(everything.object, buildDungeon({ ...SAMPLE, origin: { x: 0, y: 0 } }).object);
    samples.position.y = -50;
    samples.traverse((child) => (child.frustumCulled = false));
    scene.add(samples);
    let isFirstFrame = true;

    return {
        light,
        show(
            {
                rift: next,
                isInRift,
                entities: nextEntities,
                focus,
            }: Pick<View, 'rift' | 'isInRift' | 'entities' | 'focus'>,
            clock: number,
        ): void {
            samples.visible = isFirstFrame;
            isFirstFrame = false;
            update(next, nextEntities);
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
            const groups = [town, ...(riftProps ? [riftProps] : []), ...entities.values()];
            for (const { moving } of groups) for (const { update: move } of moving) move(clock);
        },
    };
}

/** More trees behind the edge, which nobody can reach. */
function forestAround({ width, height }: RoomDef, props: NonNullable<Content['props']>): Prop[] {
    const kind = Object.keys(props).find((name) => props[name]?.model?.name === 'tree');
    if (kind === undefined) return [];
    const trees: Prop[] = [];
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
