import * as THREE from 'three/webgpu';
import type { Content, RoomDef } from '../../../sim/content.ts';
import type { Dungeon } from '../../../sim/dungeon.ts';
import type { Prop } from '../../../sim/entities.ts';
import type { Vec2 } from '../../../sim/world.ts';
import type { EntityView, StillModel, View } from '../renderer.ts';
import { createDungeonBuilder, createTownFloor, distanceToWall } from './floors.ts';
import type { Gap } from './floors.ts';
import type { LitArea } from './lightMap.ts';
import { createLightMap, createLitArea } from './lightMap.ts';
import type { PlacedLight } from './lightPool.ts';
import type { BuiltModel, Part, PartsLook } from './modelParts.ts';
import { createPartsMaterial, mergeParts } from './modelParts.ts';
import type { ModelFiles } from './modelFiles.ts';
import { buildStillModel } from './stillModels.ts';
import { tunable, tunableColor } from '../../tuning.ts';
import { createWind } from './wind.ts';

const bright = { least: 0, most: 3000 };
const townMain = tunable('light.town.main', 420, {
    ...bright,
    help: 'The lamp above the middle of the town',
});
const townColor = tunableColor(
    'light.town.color',
    0xffc48c,
    'The colour of the main lamp in the town',
);
const townAmbient = tunable('light.town.ambient', 0.55, {
    least: 0,
    most: 10,
    help: 'Light from everywhere in the town',
});
const riftMain = tunable('light.rift.main', 170, {
    ...bright,
    help: 'The lamp above our character in rifts',
});
const riftColor = tunableColor(
    'light.rift.color',
    0xb8b0ff,
    'The colour of the main lamp in rifts',
);
const riftAmbient = tunable('light.rift.ambient', 0.4, {
    least: 0,
    most: 10,
    help: 'Light from everywhere in rifts',
});
const ambientColor = tunableColor(
    'light.ambientColor',
    0x90a0ff,
    'The colour of light from everywhere',
);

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
    /** Where the ground isn't drawn, because a model takes its place. */
    gaps: Gap[];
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
    files: ModelFiles,
    look: PartsLook = {},
) {
    const edge = FOREST + 2;
    const townLight = createLitArea({
        x: -room.width / 2 - edge,
        z: -room.height / 2 - edge,
        width: room.width + edge * 2,
        depth: room.height + edge * 2,
    });
    const light = createLightMap(townLight);
    const { material, setTime } = createPartsMaterial(light, look);
    const wind = createWind(scene);
    const buildDungeon = createDungeonBuilder(light);

    const build = (placed: readonly PlacedModel[]): Group => {
        const group = new THREE.Group();
        const parts: { part: Part; place: THREE.Matrix4 }[] = [];
        const moving: Group['moving'] = [];
        const lights: Group['lights'] = [];
        const gaps: Group['gaps'] = [];
        for (const { model, position } of placed) {
            const { x, y: z } = position;
            const built = buildStillModel(model, randomAt(x, z), { files, light, at: { x, z } });
            const turn = model.turn ?? 0;
            const place = new THREE.Matrix4()
                .makeRotationY(turn)
                .premultiply(new THREE.Matrix4().makeTranslation(x, 0, z));
            for (const part of built.parts ?? []) parts.push({ part, place });
            if (built.replacesFloor) gaps.push({ x, z, ...built.replacesFloor });
            if (built.moving) {
                const holder = new THREE.Group();
                holder.position.set(x, 0, z);
                holder.rotation.y = turn;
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
            gaps,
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

    const town = buildProps(room.props ?? []);
    scene.add(createTownFloor(light, town.gaps));
    const forest = buildProps(forestAround(room, props, town.gaps));

    const ambient = new THREE.AmbientLight(ambientColor.value, 0.5);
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
        [town, forest, ...(riftProps ? [riftProps] : []), ...entities.values()].flatMap(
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
                main.color.set(riftColor.value);
                main.intensity = riftMain.value;
                ambient.intensity = riftAmbient.value;
            } else {
                main.position.set(1, 9, 1);
                main.color.set(townColor.value);
                main.intensity = townMain.value;
                ambient.intensity = townAmbient.value;
            }
            ambient.color.set(ambientColor.value);
            const groups = [town, forest, ...(riftProps ? [riftProps] : []), ...entities.values()];
            for (const { moving } of groups) for (const { update: move } of moving) move(clock);
            setTime(clock);
            wind.show(focus, clock, !isInRift);
        },
    };
}

/** More trees behind the edge, which nobody can reach, except where the ground isn't drawn. */
function forestAround(
    { width, height }: RoomDef,
    props: NonNullable<Content['props']>,
    gaps: readonly Gap[],
): Prop[] {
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
            const isInGap = gaps.some(
                (gap) =>
                    Math.abs(position.x - gap.x) < gap.width / 2 + 2 &&
                    Math.abs(position.y - gap.z) < gap.depth / 2 + 2,
            );
            if (isOutside && !isInGap) trees.push({ kind, position });
        }
    }
    return trees;
}
