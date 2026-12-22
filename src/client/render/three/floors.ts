import * as THREE from 'three/webgpu';
import {
    abs,
    float,
    floor,
    fract,
    hash,
    max,
    min,
    mix,
    mx_noise_float,
    normalWorld,
    positionGeometry,
    positionWorld,
    varying,
    vec2,
    vec3,
} from 'three/tsl';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Dungeon } from '../../../sim/dungeon.ts';
import { tint } from './instances.ts';
import type { LightMap } from './lightMap.ts';
import { ramp } from './colorRamp.ts';

const WALL_HEIGHT = 2.3;

type Point = THREE.Node<'vec2'>;
type Value = THREE.Node<'float'>;

/** Stone slabs in rows. `shade` differs from slab to slab, and `seam` is 1 between them. */
function slabs(point: Point, width: number, depth: number): { shade: Value; seam: Value } {
    const row = floor(point.y.div(depth));
    const along = point.x.div(width).add(hash(row.add(500)).mul(0.7));
    const shade = hash(floor(along).add(row.mul(57)).add(9000));
    const toSide = min(fract(along), fract(along).oneMinus()).mul(width);
    const toEnd = min(fract(point.y.div(depth)), fract(point.y.div(depth)).oneMinus()).mul(depth);
    return { shade, seam: ramp(0.06, 0.02, min(toSide, toEnd)) };
}

/** How far a point is from a line between two others. */
function toLine(point: Point, from: readonly [number, number], to: readonly [number, number]) {
    const along = vec2(to[0] - from[0], to[1] - from[1]);
    const offset = point.sub(vec2(from[0], from[1]));
    const part = offset.dot(along).div(along.dot(along)).clamp(0, 1);
    return offset.sub(along.mul(part)).length();
}

const PLAZA = 5.6;
/** From the middle of the town to where people want to go. */
const PATHS = [
    [0, -7],
    [5.5, -7.5],
    [-7.5, -4.8],
    [-6.5, 3.6],
    [10.2, -0.6],
] as const;

/** A rectangle of the world around (x, z). */
export interface Gap {
    x: number;
    z: number;
    width: number;
    depth: number;
}

/**
 * Grass that fades into the dark, with a plaza in the middle and paths leading away from it. `gaps`
 * are where something else, such as the sea, takes the place of the ground. Outside the town, where
 * nobody walks, their edges are ragged, as shores are.
 */
export function createTownFloor(light: LightMap, gaps: readonly Gap[] = []): THREE.Object3D {
    const material = new THREE.MeshStandardNodeMaterial({ roughness: 0.95 });
    const point = positionWorld.xz;
    const rough = mx_noise_float(point.mul(0.8));
    const broad = mx_noise_float(point.mul(0.17).add(40));

    let toPath: Value = point.length().sub(PLAZA - 0.9);
    for (const end of PATHS) toPath = min(toPath, toLine(point, [0, 0], end));
    const paved = ramp(1.15, 0.9, toPath.add(rough.mul(0.35)));

    const grass = mix(tint(0x1f4a3c), tint(0x4a7d48), broad.add(rough.mul(0.5)).mul(0.6).add(0.5));
    const { shade, seam } = slabs(point, 1.5, 1);
    const stone = mix(tint(0x6d6580), tint(0x9a90a8), shade).mul(seam.mul(-0.45).add(1));

    // A heart of rose stone in the middle, for the hug zone. Pale, because red means danger.
    const x = point.x.div(1.75);
    const y = point.y.negate().div(1.75).add(0.12);
    const round = x.mul(x).add(y.mul(y)).sub(1);
    const heart = round.mul(round).mul(round).sub(x.mul(x).mul(y).mul(y).mul(y));
    const inHeart = ramp(0.012, -0.012, heart);
    const ring = ramp(0.12, 0.06, abs(point.length().sub(PLAZA - 0.85)));
    const joints = seam.mul(-0.4).add(1);
    const ringed = mix(stone, tint(0xb9b0c6).mul(joints), ring.mul(0.7));
    const paving = mix(ringed, tint(0xb57a98).mul(joints), inHeart);

    const outside = max(abs(point.x).sub(17), abs(point.y).sub(14));
    const dark = ramp(9, 0, outside);
    let ground = mix(grass, paving, paved).mul(dark);
    // Where something takes the ground's place, it sinks below the sea level in a bank, rather than
    // being cut out: a cut-out would keep the graphics card from skipping hidden ground.
    const shape = new THREE.PlaneGeometry(
        70,
        64,
        gaps.length > 0 ? 140 : 1,
        gaps.length > 0 ? 128 : 1,
    );
    shape.rotateX(-Math.PI / 2);
    if (gaps.length > 0) {
        const toShore = varying(measureShore(positionGeometry.xz, gaps));
        material.positionNode = positionGeometry.add(vec3(0, toShore.min(0).mul(2.5).max(-2), 0));
        // Darker along the shore, where the ground is wet.
        ground = ground.mul(ramp(0, 1.2, toShore).mul(0.5).add(0.5));
    }
    material.colorNode = ground;
    material.emissiveNode = ground.mul(light.at().rgb);

    const mesh = new THREE.Mesh(shape, material);
    mesh.receiveShadow = true;
    return mesh;
}

/**
 * How far a point is from the closest gap, less inside one. Outside the town, where nobody walks,
 * shores are ragged. Inside it, decks stand along the gaps' straight edges, so these stay straight.
 */
function measureShore(point: Point, gaps: readonly Gap[]): Value {
    let toGap: Value = float(1000);
    for (const { x: middleX, z: middleZ, width, depth } of gaps) {
        const away = max(
            abs(point.x.sub(middleX)).sub(width / 2),
            abs(point.y.sub(middleZ)).sub(depth / 2),
        );
        toGap = min(toGap, away);
    }
    const outside = max(abs(point.x).sub(17), abs(point.y).sub(14));
    const bite = max(
        mx_noise_float(point.mul(0.3).add(70))
            .mul(2.2)
            .add(mx_noise_float(point.mul(1.1).add(90)).mul(0.6))
            .add(0.7),
        0,
    ).mul(ramp(-0.5, 1.5, outside));
    return toGap.sub(bite);
}

/** A strip of stone along the foot of every wall. */
const SKIRTING = { height: 0.3, depth: 0.16 };

const isFloor = ({ rows }: Dungeon, column: number, row: number) => {
    const value = rows[row]?.[column];
    return value === '.' || value === 'o';
};

/** How far a point in the world is from the closest wall, up to a cell's length. Negative inside. */
export function distanceToWall(dungeon: Dungeon): (x: number, z: number) => number {
    const { origin, cell } = dungeon;
    return (worldX, worldZ) => {
        const x = worldX - origin.x;
        const z = worldZ - origin.y;
        const column = Math.floor(x / cell);
        const row = Math.floor(z / cell);
        const isInside = isFloor(dungeon, column, row);
        let closest = cell;
        for (let r = row - 1; r <= row + 1; r++) {
            for (let c = column - 1; c <= column + 1; c++) {
                if (isFloor(dungeon, c, r) === isInside) continue;
                const toX = x - Math.min(Math.max(x, c * cell), (c + 1) * cell);
                const toZ = z - Math.min(Math.max(z, r * cell), (r + 1) * cell);
                closest = Math.min(closest, Math.hypot(toX, toZ));
            }
        }
        return isInside ? closest : -closest;
    };
}

export function createDungeonBuilder(light: LightMap) {
    const here = light.at();
    const floorMaterial = new THREE.MeshStandardNodeMaterial({ roughness: 0.9 });
    const point = positionWorld.xz;
    const { shade, seam } = slabs(point, 2.4, 1.6);
    const grain = mx_noise_float(point.mul(5)).mul(0.12);
    // Darker next to walls, where less light gets. It also makes walls look planted.
    const corner = ramp(-0.1, 1.1, here.a).mul(0.65).add(0.35);
    const slab = mix(tint(0x645e78), tint(0x7c7590), shade.add(grain))
        .mul(seam.mul(-0.5).add(1))
        .mul(corner);
    floorMaterial.colorNode = slab;
    floorMaterial.emissiveNode = slab.mul(here.rgb);

    const wallMaterial = new THREE.MeshStandardNodeMaterial({ roughness: 0.95 });
    const isTop = ramp(0.4, 0.6, normalWorld.y).mul(ramp(1, 1.2, positionWorld.y));
    const course = floor(positionWorld.y.div(0.58));
    const along = positionWorld.x
        .add(positionWorld.z)
        .div(1.3)
        .add(hash(course.add(70)));
    const brick = hash(floor(along).add(course.mul(31)).add(4000));
    const toEdge = min(fract(along), fract(positionWorld.y.div(0.58)));
    const isSkirting = ramp(SKIRTING.height + 0.02, SKIRTING.height, positionWorld.y);
    const bricks = mix(tint(0x5a5270), tint(0x8d8299), brick)
        .mul(ramp(0, 0.09, toEdge).mul(0.5).add(0.5))
        .mul(ramp(0.2, 1.1, positionWorld.y).mul(0.55).add(0.45));
    const side = mix(bricks, tint(0x6f6788), isSkirting);
    // Tops have a lighter rim, and fade into the dark.
    const rim = ramp(-0.45, -0.05, here.a);
    const top = mix(tint(0x1c1728), tint(0x4a4262), rim).mul(ramp(-1.9, -0.3, here.a));
    const wall = mix(side, top, isTop);
    wallMaterial.colorNode = wall;
    // Walls show the light in front of them, and stay readable where there is none.
    const before = light.at(point.add(normalWorld.xz.mul(0.7))).rgb;
    wallMaterial.emissiveNode = wall.mul(before.add(tint(0x2a1f48)).mul(float(1).sub(isTop)));

    return (dungeon: Dungeon): { object: THREE.Object3D; dispose: () => void } => {
        const { origin, cell, rows } = dungeon;
        const tiles: THREE.BufferGeometry[] = [];
        const walls: THREE.BufferGeometry[] = [];
        const tile = new THREE.PlaneGeometry(cell, cell).rotateX(-Math.PI / 2);
        const { height, depth } = SKIRTING;
        // Only what faces the floor. Hidden faces would cast stray shadows.
        const sides = [
            [0, 1, 0],
            [1, 0, Math.PI / 2],
            [0, -1, Math.PI],
            [-1, 0, -Math.PI / 2],
        ] as const;
        const faces = sides.map(([x, z, turn]) => ({
            x,
            z,
            shapes: [
                new THREE.PlaneGeometry(cell, WALL_HEIGHT).translate(0, WALL_HEIGHT / 2, cell / 2),
                new THREE.BoxGeometry(cell + depth * 2, height, depth).translate(
                    0,
                    height / 2,
                    (cell + depth) / 2,
                ),
            ].map((shape) => shape.rotateY(turn)),
        }));
        for (const [row, line] of rows.entries()) {
            for (let column = 0; column < line.length; column++) {
                const x = (column + 0.5) * cell;
                const z = (row + 0.5) * cell;
                if (isFloor(dungeon, column, row)) {
                    tiles.push(tile.clone().translate(x, 0, z));
                    continue;
                }
                // Two cells wide, or one could look under the edge from the side.
                const isSeen = [-2, -1, 0, 1, 2].some((dy) =>
                    [-2, -1, 0, 1, 2].some((dx) => isFloor(dungeon, column + dx, row + dy)),
                );
                if (!isSeen) continue;
                walls.push(tile.clone().translate(x, WALL_HEIGHT, z));
                for (const face of faces) {
                    if (!isFloor(dungeon, column + face.x, row + face.z)) continue;
                    for (const shape of face.shapes) walls.push(shape.clone().translate(x, 0, z));
                }
            }
        }
        const object = new THREE.Group();
        object.position.set(origin.x, 0, origin.y);
        for (const [shapes, material] of [
            [tiles, floorMaterial],
            [walls, wallMaterial],
        ] as const) {
            const mesh = new THREE.Mesh(mergeGeometries(shapes), material);
            mesh.castShadow = material === wallMaterial;
            mesh.receiveShadow = true;
            object.add(mesh);
            for (const shape of shapes) shape.dispose();
        }
        return {
            object,
            dispose() {
                for (const child of object.children) (child as THREE.Mesh).geometry.dispose();
            },
        };
    };
}
