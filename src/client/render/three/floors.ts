import * as THREE from 'three/webgpu';
import { attribute, mix, modelWorldMatrix, normalWorld, vec4 } from 'three/tsl';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Dungeon } from '../../../sim/dungeon.ts';
import type { TilesetDef } from '../../../sim/tileset.ts';
import { layCarpet } from './carpetCells.ts';
import { ramp } from './colorRamp.ts';
import { measureDownhill } from './floodedCells.ts';
import { createGroundMaterial, markCarpet, markFlood } from './groundMaterial.ts';
import { tint } from './instances.ts';
import type { LightMap } from './lightMap.ts';
import type { ModelFiles } from './modelFiles.ts';
import { createPartsMaterial } from './modelParts.ts';
import type { PlacedLight } from './lightPool.ts';
import { createMirrored, createWaterBuilder, findShores } from './stillWater.ts';
import type { PlacedWall } from './wallPieces.ts';
import { chooseWallPieces, isClear, isFloor, POOL_EDGE } from './wallPieces.ts';
import { createWallMerger, groupByArea, WALL } from './wallShapes.ts';

/**
 * The solid ground behind walls: a little lower than they are, and from under their backs on. It
 * also throws their shadows, which takes far less than drawing every piece for that would.
 */
const CORE = { height: WALL.height - 0.06, inset: WALL.depth - 0.1 };

/**
 * How far a point in the world is from the closest wall, up to a cell's length. Negative inside. With `isFloor`, water
 * is as solid as walls are.
 */
export function distanceToWall(
    dungeon: Dungeon,
    isFree: typeof isClear = isClear,
): (x: number, z: number) => number {
    const { origin, cell } = dungeon;
    return (worldX, worldZ) => {
        const x = worldX - origin.x;
        const z = worldZ - origin.y;
        const column = Math.floor(x / cell);
        const row = Math.floor(z / cell);
        const isInside = isFree(dungeon, column, row);
        let closest = cell;
        for (let r = row - 1; r <= row + 1; r++) {
            for (let c = column - 1; c <= column + 1; c++) {
                if (isFree(dungeon, c, r) === isInside) continue;
                const toX = x - Math.min(Math.max(x, c * cell), (c + 1) * cell);
                const toZ = z - Math.min(Math.max(z, r * cell), (r + 1) * cell);
                closest = Math.min(closest, Math.hypot(toX, toZ));
            }
        }
        return isInside ? closest : -closest;
    };
}

const UP = new THREE.Vector3(0, 1, 0);

export interface BuiltDungeon {
    object: THREE.Object3D;
    /** What its walls shine on everything around them. */
    lights: readonly PlacedLight[];
    /** Adds some more of its walls, and says whether any are left to add. */
    buildMore(): boolean;
}

/** Draws dungeons in the look of one tileset. Their ground is there at once, and walls follow. */
export function createDungeonBuilder(
    light: LightMap,
    { walls, ground, water }: Pick<TilesetDef, 'walls' | 'ground' | 'water'>,
    files: ModelFiles,
) {
    const { material: floorMaterial, entrance } = createGroundMaterial(light, ground);

    // The tops have a lighter rim, and fade into the dark. Without any shine, which would show there.
    const coreMaterial = new THREE.MeshLambertNodeMaterial();
    const toEdge = light.at().a;
    const rim = ramp(-0.9, -0.3, toEdge);
    coreMaterial.colorNode = mix(tint(walls.top.back), tint(walls.top.edge), rim)
        .mul(ramp(-1.9, -0.4, toEdge))
        .mul(ramp(0.4, 0.6, normalWorld.y));

    const before = attribute<'vec2'>('before', 'vec2');
    const { material: wallMaterial, setTime } = createPartsMaterial(light, {
        wall: {
            before: modelWorldMatrix.mul(vec4(before.x, 0, before.y, 1)).xz,
            shade: walls.shade,
        },
    });
    const mergers = new Map<number, ReturnType<typeof createWallMerger>>();
    const buildWater = water && createWaterBuilder(light, water);
    /** Where each of these shines from, which its file marks. */
    const listLights = (placed: readonly PlacedWall[], { origin }: Dungeon): PlacedLight[] =>
        placed.flatMap(({ piece, x, z, quarters }) => {
            if (!piece.light) return [];
            const mark =
                files.get(piece.file)?.marks.get('light') ?? new THREE.Vector3(0, 1.5, 0.5);
            const at = mark.clone().applyAxisAngle(UP, (quarters * Math.PI) / 2);
            return [
                {
                    ...piece.light,
                    ...{ x: origin.x + x + at.x, height: at.y, z: origin.y + z + at.z },
                    turn: (quarters * Math.PI) / 2,
                },
            ];
        });

    const build = (dungeon: Dungeon): BuiltDungeon => {
        const { origin, cell, rows } = dungeon;
        entrance.value.set(dungeon.entrance.x, dungeon.entrance.y);
        const mergeWalls = mergers.get(cell) ?? createWallMerger(files, cell);
        mergers.set(cell, mergeWalls);

        const tiles: THREE.BufferGeometry[] = [];
        const cores: THREE.BufferGeometry[] = [];
        const { height, inset } = CORE;
        const addTop = (left: number, back: number, right: number, front: number) =>
            cores.push(
                new THREE.PlaneGeometry(right - left, front - back)
                    .rotateX(-Math.PI / 2)
                    .translate((left + right) / 2, height, (back + front) / 2),
            );
        /** Upright, from one corner to the next, facing to the right of that way. */
        const addSide = (fromX: number, fromZ: number, toX: number, toZ: number) =>
            cores.push(
                new THREE.PlaneGeometry(Math.hypot(toX - fromX, toZ - fromZ), height)
                    .rotateY(Math.atan2(fromZ - toZ, toX - fromX))
                    .translate((fromX + toX) / 2, height / 2, (fromZ + toZ) / 2),
            );
        const tile = new THREE.PlaneGeometry(cell, cell).rotateX(-Math.PI / 2);
        for (let row = -1; row <= rows.length; row++) {
            for (let column = -1; column <= (rows[0]?.length ?? 0); column++) {
                if (isFloor(dungeon, column, row)) {
                    const next = tile.clone();
                    if (ground.carpet) markCarpet(next, layCarpet(dungeon, column, row));
                    if (ground.flood) markFlood(next, measureDownhill(dungeon, column, row));
                    tiles.push(next.translate((column + 0.5) * cell, 0, (row + 0.5) * cell));
                    continue;
                }
                if (isClear(dungeon, column, row)) continue;
                // Two cells wide, or one could look under the edge from the side.
                const isSeen = [-2, -1, 0, 1, 2].some((dy) =>
                    [-2, -1, 0, 1, 2].some((dx) => isClear(dungeon, column + dx, row + dy)),
                );
                if (!isSeen) continue;
                const open = (x: number, z: number) => isClear(dungeon, column + x, row + z);
                const left = column * cell + (open(-1, 0) ? inset : 0);
                const right = (column + 1) * cell - (open(1, 0) ? inset : 0);
                const back = row * cell + (open(0, -1) ? inset : 0);
                const front = (row + 1) * cell - (open(0, 1) ? inset : 0);
                addTop(left, back, right, front);
                if (open(0, 1)) addSide(left, front, right, front);
                if (open(1, 0)) addSide(right, front, right, back);
                if (open(0, -1)) addSide(right, back, left, back);
                if (open(-1, 0)) addSide(left, back, left, front);
            }
        }

        const object = new THREE.Group();
        object.position.set(origin.x, 0, origin.y);
        for (const [shapes, material] of [
            [tiles, floorMaterial],
            [cores, coreMaterial],
        ] as const) {
            const mesh = new THREE.Mesh(mergeGeometries(shapes), material);
            mesh.castShadow = material === coreMaterial;
            mesh.receiveShadow = true;
            object.add(mesh);
        }

        const edges = water ? chooseWallPieces(dungeon, water.edge, POOL_EDGE) : [];
        for (const mesh of buildWater?.(dungeon, edges) ?? []) object.add(mesh);
        const placed = [...chooseWallPieces(dungeon, walls), ...edges];
        const isAtShore = findShores(dungeon);
        const areas = groupByArea(placed);
        return {
            object,
            lights: listLights(placed, dungeon),
            buildMore() {
                const next = areas.pop();
                if (next) {
                    const mesh = new THREE.Mesh(mergeWalls(next), wallMaterial);
                    mesh.receiveShadow = true;
                    object.add(mesh);
                    const mirrored = isAtShore ? next.filter(({ x, z }) => isAtShore(x, z)) : [];
                    if (mirrored.length > 0)
                        object.add(createMirrored(mergeWalls(mirrored), wallMaterial));
                }
                return areas.length > 0;
            },
        };
    };
    return { build, setTime };
}
