import * as THREE from 'three/webgpu';
import { diffuseColor, materialEmissive } from 'three/tsl';
import type { Content } from '../../../sim/content.ts';
import type { Dungeon } from '../../../sim/dungeon.ts';
import type { Prop } from '../../../sim/entities.ts';
import type { Vec2 } from '../../../sim/world.ts';
import type { EntityView, StillModel, View } from '../renderer.ts';
import { allowCoats, coatLight, coverSurface } from './bodyCoats.ts';
import type { BuiltDungeon } from './floors.ts';
import { createDungeonBuilder, distanceToWall } from './floors.ts';
import { createMirrored, findShores } from './stillWater.ts';
import { isFloor } from './wallPieces.ts';
import { createGlassMaterial, GLASS_ORDER } from './glass.ts';
import { discardObject, setAside } from './discardObject.ts';
import type { LitArea } from './lightMap.ts';
import { createLightMap, createLitArea } from './lightMap.ts';
import type { ToWall } from './fallingApart.ts';
import type { PlacedLight } from './lightPool.ts';
import type { BuiltModel, Part, PartsLook } from './modelParts.ts';
import { createPartsMaterial, createPlace, mergeParts } from './modelParts.ts';
import type { ModelFiles } from './modelFiles.ts';
import type { Paving } from './pavingJoints.ts';
import { createMist } from './mist.ts';
import { createSea } from './sea.ts';
import { createSight } from './sight.ts';
import type { SurfacePictures } from './surfacePictures.ts';
import type { FragileProp } from './fragileProps.ts';
import { createFragileProp } from './fragileProps.ts';
import { buildStillModel } from './stillModels.ts';
import { tunable, tunableColor } from '../../tuning.ts';
import { findOutline, moveClear } from './wallClearance.ts';
import { getWornKey } from './wornModels.ts';
import { createWind } from './wind.ts';
import { createWindowLights } from './windowLights.ts';

const bright = { least: 0, most: 3000 };
const townMain = tunable('light.town.main', 5200, {
    ...bright,
    most: 9000,
    help: 'The moon above the town',
});
const townColor = tunableColor(
    'light.town.color',
    0xdfe2f2,
    'The colour of the moon above the town',
);
const townAmbient = tunable('light.town.ambient', 0.8, {
    least: 0,
    most: 10,
    help: 'Light from everywhere in the town',
});
type Place = readonly [x: number, y: number, z: number];

/**
 * High and to the south-east, so that it reaches every deck about equally, lights the fronts of
 * buildings, and throws their shadows behind them. The angle takes in the whole town.
 */
const MOON = {
    from: [11, 30, 18],
    to: [4, 0, 9],
    angle: 57,
} satisfies { from: Place; to: Place; angle: number };
/** How far to each side the lamp above our character shines, which is past the edges of the screen. */
const RIFT_ANGLE = 75;
const riftMain = tunable('light.rift.main', 215, {
    ...bright,
    help: 'The lamp above our character in rifts',
});
const riftColor = tunableColor(
    'light.rift.color',
    0xc4d2e4,
    'The colour of the main lamp in rifts',
);
const riftAmbient = tunable('light.rift.ambient', 1, {
    least: 0,
    most: 10,
    help: 'Light from everywhere in rifts',
});
const ambientColor = tunableColor(
    'light.ambientColor',
    0x90a0ff,
    'The colour of light from everywhere',
);

/** How far around the town its lamps light up the sea. */
const LIT_SEA = 8;

/** How quickly the light of a rift goes and comes back. */
const DIMMING = 1.6;

/** What stands within squares of this size is drawn at once, or not at all when it is out of view. */
const CHUNK = 16;

/** The smallest dungeon that has a floor, every kind of wall, and water where there is any. */
const SAMPLE = { cell: 2, rows: ['###', '#.#', '###'], entrance: { x: 3, y: 3 } };
const WET_SAMPLE = { ...SAMPLE, rows: ['####', '#.~#', '####'] };

interface PlacedModel {
    model: StillModel;
    position: Readonly<Vec2>;
    /** See `Prop.turn`. */
    turn?: number | undefined;
    /** See `Prop.scale`. */
    scale?: number | undefined;
}

/** How long people look at something that was dropped. */
const GLANCE_SECONDS = 3.6;

/** Something that is drawn, or not at all while neither it nor its shadow is in view. */
interface Piece {
    object: THREE.Object3D;
    /** Around it in the world, where it stays. */
    extent: THREE.Box3;
    /** Only called while it is drawn. */
    move?: NonNullable<BuiltModel['moving']>['update'];
}

/** Models that were built together. */
interface Group {
    object: THREE.Object3D;
    pieces: Piece[];
    moving: NonNullable<BuiltModel['moving']>[];
    lights: PlacedLight[];
}

/** Numbers from 0 to 1 that depend only on the position, so nothing ever changes its shape. */
function randomAt(x: number, y: number): () => number {
    let state = Math.round(x * 73 + y * 1931) * 7919;
    return () => {
        state = Math.imul(state ^ (state >>> 15), 0x2c1b3c6d) + 0x6d2b79f5;
        return ((state ^ (state >>> 12)) >>> 0) / 2 ** 32;
    };
}

/** Draws the town in its sea, the rift, everything that stands around, and the main light. */
export function createPlaces(
    scene: THREE.Scene,
    { room, props = {}, entities: entityDefs = {}, tilesets = {} }: Content,
    files: ModelFiles,
    surfaces: SurfacePictures,
    look: PartsLook = {},
    /** Told about what was built for an entity before that changes or is thrown away. */
    onChange: (object: THREE.Object3D) => void = () => {},
) {
    const townLight = createLitArea({
        x: -room.width / 2 - LIT_SEA,
        z: -room.height / 2 - LIT_SEA,
        width: room.width + LIT_SEA * 2,
        depth: room.height + LIT_SEA * 2,
    });
    const light = createLightMap(townLight);
    const { material: plainMaterial, setTime } = createPartsMaterial(light, look);
    const { material: coveredMaterial, setTime: setCoveredTime } = createPartsMaterial(light, {
        ...look,
        surfaces,
    });
    const glassMaterial = createGlassMaterial(light);
    const wind = createWind(scene);
    const windows = createWindowLights(scene, light);
    /** The share of the light that is left, which changes slowly, see `View.dimmed`. */
    let lightLeft = 1;
    // Shared by all actors. With one each, three.js would prepare the shader anew for every monster.
    // The diffuse colour is the material's, times the shape's own colours where it has them.
    // Where a status has left something on a body, that is lit instead.
    const glow = coverSurface(diffuseColor.rgb)
        .mul(light.onSurface())
        .add(materialEmissive)
        .add(coatLight);
    /** For whoever is lit by the lamps around, wherever they go. */
    const createMaterial = (color: number) => {
        const lit = new THREE.MeshStandardNodeMaterial({ color, roughness: 0.6 });
        lit.emissiveNode = glow;
        allowCoats(lit);
        return lit;
    };
    const builders = new Map(
        Object.entries(tilesets).map(
            ([name, tileset]) => [name, createDungeonBuilder(light, tileset, files)] as const,
        ),
    );

    /** What stands at a place where `isAtShore` says so is also mirrored in the water there. */
    const build = (
        placed: readonly PlacedModel[],
        isAtShore: (position: Readonly<Vec2>) => boolean = () => false,
    ): Group => {
        const group = new THREE.Group();
        const chunks = new Map<
            string,
            { part: Part; place: THREE.Matrix4; isMirrored: boolean }[]
        >();
        const covered: typeof chunks = new Map();
        const panes = new Map<string, { part: Part; place: THREE.Matrix4 }[]>();
        const pieces: Piece[] = [];
        const moving: Group['moving'] = [];
        const lights: Group['lights'] = [];
        for (const { model, position, turn = 0, scale: ownScale = 1 } of placed) {
            const built = buildStillModel(model, randomAt(position.x, position.y), {
                files,
                createMaterial,
            });
            const scale = (model.scale ?? 1) * ownScale;
            const place = createPlace(position, (model.turn ?? 0) + turn, scale);
            const key = `${Math.floor(position.x / CHUNK)},${Math.floor(position.y / CHUNK)}`;
            const chunk = chunks.get(key) ?? [];
            chunks.set(key, chunk);
            const isMirrored = isAtShore(position);
            for (const part of built.parts ?? []) chunk.push({ part, place, isMirrored });
            for (const part of built.covered ?? [])
                covered.set(key, [...(covered.get(key) ?? []), { part, place, isMirrored }]);
            for (const part of built.glass ?? [])
                panes.set(key, [...(panes.get(key) ?? []), { part, place }]);
            if (built.moving) {
                const holder = new THREE.Group();
                holder.applyMatrix4(place);
                holder.add(built.moving.object);
                group.add(holder);
                moving.push(built.moving);
                pieces.push({
                    object: holder,
                    extent: new THREE.Box3().setFromObject(holder),
                    move: built.moving.update,
                });
            }
            if (model.light) {
                const at = built.lightAt ?? new THREE.Vector3(0, built.lightHeight ?? 1.5, 0);
                const { x, y: height, z } = at.clone().applyMatrix4(place);
                const { intensity, range } = model.light;
                // As bright on what is around it as it was before all of it grew.
                const grown = { intensity: intensity * scale ** 2, range: range * scale };
                const facing = (model.turn ?? 0) + turn;
                lights.push({ ...model.light, ...grown, x, height, z, turn: facing });
            }
        }
        for (const [parts, material] of [
            ...[...chunks.values()].map((parts) => [parts, plainMaterial] as const),
            ...[...covered.values()].map((parts) => [parts, coveredMaterial] as const),
        ]) {
            if (parts.length === 0) continue;
            const mesh = new THREE.Mesh(mergeParts(parts), material);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            group.add(mesh);
            pieces.push({ object: mesh, extent: new THREE.Box3().setFromObject(mesh) });
            const mirrored = parts.filter(({ isMirrored }) => isMirrored);
            if (mirrored.length > 0) {
                const image = createMirrored(mergeParts(mirrored), material);
                group.add(image);
                pieces.push({ object: image, extent: new THREE.Box3().setFromObject(image) });
            }
        }
        for (const parts of panes.values()) {
            const mesh = new THREE.Mesh(mergeParts(parts), glassMaterial);
            mesh.renderOrder = GLASS_ORDER;
            group.add(mesh);
            pieces.push({ object: mesh, extent: new THREE.Box3().setFromObject(mesh) });
        }
        scene.add(group);
        return {
            object: group,
            pieces,
            moving,
            lights,
        };
    };

    /** By model file. */
    const outlines = new Map<string, Vec2[]>();
    const getOutline = (name: string): Vec2[] => {
        const known = outlines.get(name);
        if (known) return known;
        const file = files.get(name);
        const outline = file
            ? findOutline(file.shape, ...(file.covered ? [file.covered] : []))
            : [];
        outlines.set(name, outline);
        return outline;
    };
    const buildProps = (placed: readonly Prop[], dungeon?: Dungeon) => {
        const toWall = dungeon && distanceToWall(dungeon, isFloor);
        const isAtShore = dungeon && findShores(dungeon);
        return build(
            placed.flatMap(({ kind, position, turn = 0, scale }) => {
                const { model, avoidsWalls = false } = props[kind] ?? {};
                if (!model) return [];
                const isMoved = avoidsWalls && toWall && model.name === 'file';
                const whole = (model.turn ?? 0) + turn;
                const spot = isMoved
                    ? moveClear(position, getOutline(model.file), whole, toWall)
                    : position;
                return [{ model, position: spot, turn, scale }];
            }),
            isAtShore && (({ x, y }) => isAtShore(x - dungeon.origin.x, y - dungeon.origin.y)),
        );
    };

    const town = buildProps(room.props ?? []);
    const sea = createSea(light, room);
    scene.add(sea.object);
    const mist = createMist(light);
    scene.add(mist.object);

    const ambient = new THREE.AmbientLight(ambientColor.value, 0.5);
    scene.add(ambient);
    // Everything is below it. Shining to all sides, it would draw its shadows six times as often.
    const main = new THREE.SpotLight(0xffc080, 500, 0);
    main.castShadow = true;
    main.shadow.mapSize.set(2048, 2048);
    main.shadow.camera.near = 1;
    // Shadows are looked up a little above each surface, as thin things such as cloth, whose two sides
    // are in the same place, would otherwise lie half in their own shadow, in stripes.
    main.shadow.normalBias = 0.06;
    scene.add(main, main.target);
    /** Shines from one place towards another, `angle` to each side. */
    const aim = ([x, y, z]: Place, [atX, atY, atZ]: Place, angle: number) => {
        main.position.set(x, y, z);
        main.target.position.set(atX, atY, atZ);
        main.angle = THREE.MathUtils.degToRad(angle);
    };

    let shown: View['rift'] = null;
    let riftProps: Group | undefined;
    /** What can be knocked over in the rift, by its place among the props. */
    let fragile = new Map<number, FragileProp>();
    let toWall: ToWall = () => Infinity;
    let dungeon: { look: string; built: BuiltDungeon; lit: LitArea } | undefined;
    const entities = new Map<number, Group & PlacedModel & { wearing: string }>();

    /** Work for the next frames, one piece each. All at once, it would be a noticeable pause. */
    let pending: (() => void)[] = [];

    const getLights = () =>
        [town, ...(riftProps ? [riftProps] : []), ...entities.values()].flatMap(
            ({ lights }) => lights,
        );
    /** Whatever stands still lights up the whole place, which is worked out once. */
    const relight = [
        () => townLight.light(getLights()),
        () => {
            const lights = [...getLights(), ...(dungeon?.built.lights ?? [])];
            dungeon?.lit.light(lights);
            windows.show(lights);
        },
    ];

    const showDungeon = (rift: View['rift']) => {
        // Compared by content, because a new connection brings a new object.
        const look = JSON.stringify([rift?.dungeon, rift?.tileset]);
        if (dungeon && rift && dungeon.look === look) return;
        if (dungeon) discardObject(dungeon.built.object);
        dungeon?.lit.discard();
        dungeon = undefined;
        const [first] = builders.values();
        const builder = builders.get(rift?.tileset ?? '') ?? first;
        if (!rift || !builder) return;
        const plan: Dungeon = rift.dungeon;
        const { origin, cell, rows } = plan;
        const built = builder.build(plan);
        scene.add(built.object);
        const lit = createLitArea({
            x: origin.x,
            z: origin.y,
            width: (rows[0]?.length ?? 0) * cell,
            depth: rows.length * cell,
            toWall: distanceToWall(plan),
            toFloorEdge: distanceToWall(plan, isFloor),
        });
        dungeon = { look, built, lit };
    };
    /** The walls go up area by area. */
    const showWalls = () => {
        if (dungeon?.built.buildMore()) pending.unshift(showWalls);
    };

    /** Puts something up that stands until it is knocked over. */
    const setUp = (
        index: number,
        { kind, position, turn = 0, scale: ownScale = 1 }: Prop,
        { origin }: Dungeon,
        isAtShore: ReturnType<typeof findShores>,
    ) => {
        const { model } = props[kind] ?? {};
        if (!model) return;
        const { parts = [] } = buildStillModel(model, randomAt(position.x, position.y), {
            files,
            createMaterial,
        });
        const place = createPlace(
            position,
            (model.turn ?? 0) + turn,
            (model.scale ?? 1) * ownScale,
        );
        const shape = mergeParts(parts.map((part) => ({ part, place })));
        const isMirrored = isAtShore?.(position.x - origin.x, position.y - origin.y);
        const one = createFragileProp(
            shape,
            position,
            plainMaterial,
            isMirrored ? (image) => createMirrored(image, plainMaterial) : undefined,
        );
        fragile.set(index, one);
        scene.add(one.object);
    };

    /** Where everyone was in the last frame, to tell how fast they are. */
    let lastSeen = new Map<number, Vec2>();
    const showFragile = (
        toppled: View['toppled'] = [],
        actors: View['actors'],
        focus: Vec2,
        seconds: number,
    ) => {
        const walkers = actors.map(({ id, position, radius = 0 }) => {
            const { x, y } = lastSeen.get(id) ?? position;
            const pace = seconds > 0 ? 1 / seconds : 0;
            const velocity = { x: (position.x - x) * pace, y: (position.y - y) * pace };
            return { position, velocity, radius };
        });
        lastSeen = new Map(actors.map(({ id, position }) => [id, { ...position }]));
        const byProp = new Map(toppled.map((one) => [one.prop, one]));
        for (const [index, one] of fragile)
            one.show(byProp.get(index), seconds, { focus, walkers, toWall });
    };

    /** Around where each entity was built, which is where it stays. */
    const extents = new WeakMap<Group, THREE.Box3>();

    /** Returns whether anything that shines came or went. */
    const updateEntities = (next: readonly EntityView[]): boolean => {
        let changed = false;
        const unused = new Set(entities.keys());
        const remove = (id: number) => {
            const old = entities.get(id);
            changed ||= Boolean(old && old.lights.length > 0);
            if (old) {
                onChange(old.object);
                discardObject(old.object);
            }
            entities.delete(id);
        };
        for (const { id, model, position, turn, worn = [] } of next) {
            unused.delete(id);
            const old = entities.get(id);
            const { x, y } = position;
            const wearing = getWornKey(worn);
            const isSame = old?.model === model && old.turn === turn;
            if (isSame && old.position.x === x && old.position.y === y) {
                if (old.wearing === wearing) continue;
                old.wearing = wearing;
                onChange(old.object);
                for (const { dress } of old.moving) dress?.(worn);
                extents.delete(old);
                continue;
            }
            remove(id);
            const built = build([{ model, position, turn }]);
            const group = { ...built, model, position, turn, wearing };
            if (worn.length > 0) for (const { dress } of group.moving) dress?.(worn);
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
                    if (riftProps) discardObject(riftProps.object);
                    riftProps = undefined;
                    for (const { object } of fragile.values()) discardObject(object);
                    fragile = new Map();
                    if (!next) return;
                    const isFragile = ({ kind }: Prop) => props[kind]?.topples !== undefined;
                    riftProps = buildProps(
                        next.props.filter((prop) => !isFragile(prop)),
                        next.dungeon,
                    );
                    toWall = distanceToWall(next.dungeon, isFloor);
                    const isAtShore = findShores(next.dungeon);
                    for (const [index, prop] of next.props.entries())
                        if (isFragile(prop)) setUp(index, prop, next.dungeon, isAtShore);
                },
                () => showDungeon(next),
                showWalls,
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
    samples.add(everything.object);
    for (const [name, { build: buildSample }] of builders) {
        const shape = tilesets[name]?.water ? WET_SAMPLE : SAMPLE;
        const sample = buildSample({ ...shape, origin: { x: 0, y: 0 } });
        while (sample.buildMore());
        samples.add(sample.object);
    }
    samples.add(windows.sample);
    samples.position.y = -50;
    samples.traverse((child) => (child.frustumCulled = false));
    scene.add(samples);
    let isFirstFrame = true;
    const sight = createSight();
    let paving: Paving | undefined;

    return {
        light,
        glow,
        createMaterial,
        /** What the floor is laid with where everyone is. Undefined on the decks of the town. */
        getPaving: (): Paving | undefined => paving,
        /** One of everything, which stays around. */
        samples,
        /** What was built for an entity, and the box around it in the world. */
        find(id: number): { object: THREE.Object3D; extent: THREE.Box3 } | undefined {
            const group = entities.get(id);
            if (!group) return undefined;
            const extent = extents.get(group) ?? new THREE.Box3().setFromObject(group.object);
            extents.set(group, extent);
            return { object: group.object, extent };
        },
        show(
            {
                rift: next,
                isInRift,
                entities: nextEntities,
                focus,
                drops,
                toppled,
                actors,
                dimmed = 1,
            }: Pick<
                View,
                | 'rift'
                | 'isInRift'
                | 'entities'
                | 'focus'
                | 'drops'
                | 'toppled'
                | 'actors'
                | 'dimmed'
            >,
            clock: number,
            seconds: number,
            camera: THREE.Camera,
        ): void {
            // In the scene, their matrices would be worked out every frame, though nobody sees them.
            if (!isFirstFrame) setAside(samples);
            lightLeft += (dimmed - lightLeft) * (1 - Math.exp(-seconds * DIMMING));
            if (isInRift) {
                // A faint light above the player, so that walls hide what is behind them.
                aim([focus.x, 8, focus.y + 1], [focus.x, 0, focus.y + 1], RIFT_ANGLE);
                const tileset = tilesets[next?.tileset ?? ''];
                const { air, ground } = tileset ?? {};
                paving = ground?.slabs;
                main.color.set(air?.lamp.color ?? riftColor.value);
                main.intensity = riftMain.value * (air?.lamp.strength ?? 1) * lightLeft;
                ambient.intensity = riftAmbient.value * (air?.ambient.strength ?? 1) * lightLeft;
                ambient.color.set(air?.ambient.color ?? ambientColor.value);
            } else {
                paving = undefined;
                aim(MOON.from, MOON.to, MOON.angle);
                main.color.set(townColor.value);
                main.intensity = townMain.value;
                ambient.intensity = townAmbient.value;
                ambient.color.set(ambientColor.value);
            }
            const getGroups = () => [town, ...(riftProps ? [riftProps] : []), ...entities.values()];
            // Before anything new is built, which is then drawn once wherever it is, to prepare for it.
            sight.look(camera, main.position);
            if (!isFirstFrame)
                for (const { pieces } of getGroups())
                    for (const { object, extent } of pieces) object.visible = sight.canSee(extent);
            for (const { object, extent } of fragile.values())
                object.visible = sight.canSee(extent);
            isFirstFrame = false;
            update(next, nextEntities);
            // Whoever is already inside, such as after a refresh, needs floor and walls right away.
            do pending.shift()?.();
            while (isInRift && (!dungeon || pending[0] === showWalls) && pending.length > 0);
            light.follow(main, ambient);
            light.show(isInRift && dungeon ? dungeon.lit : townLight, clock, lightLeft);
            if (isInRift) showFragile(toppled, actors, focus, seconds);
            const dropped = drops.flatMap(({ age, position }) =>
                age < GLANCE_SECONDS ? [position] : [],
            );
            const stares = new Map<Group | undefined, Vec2>(
                nextEntities.flatMap(({ id, looksAt }) =>
                    looksAt ? [[entities.get(id), looksAt] as const] : [],
                ),
            );
            for (const group of getGroups()) {
                const stare = stares.get(group);
                for (const { object, move } of group.pieces)
                    if (object.visible) move?.(clock, stare ?? focus, stare ? [] : dropped);
            }
            setTime(clock);
            setCoveredTime(clock);
            for (const builder of builders.values()) builder.setTime(clock);
            sea.setTime(clock);
            windows.setTime(clock);
            wind.show(focus, clock, !isInRift);
            const isMisty = !isInRift || tilesets[next?.tileset ?? '']?.isMisty === true;
            mist.show(focus, clock, isMisty, isInRift);
        },
    };
}
