import * as THREE from 'three/webgpu';
import {
    abs,
    attribute,
    cameraPosition,
    float,
    floor,
    fract,
    hash,
    max,
    mix,
    mx_noise_float,
    positionWorld,
    reflect,
    step,
    vec2,
    vec3,
} from 'three/tsl';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Dungeon } from '../../../sim/dungeon.ts';
import { isWall, isWater } from '../dungeonCells.ts';
import type { WaterDef } from '../../../sim/tileset.ts';
import { ramp } from './colorRamp.ts';
import { createGlassMaterial, GLASS_ORDER } from './glass.ts';
import { tint } from './instances.ts';
import type { LightMap } from './lightMap.ts';
import type { PlacedWall } from './wallPieces.ts';

// The still water of a dungeon. What it mirrors is drawn once more, upside down below it, and the water lies over that
// like dark glass. That takes no picture of its own, and only what stands beside water is drawn twice.

/** How high water is, next to the floor. */
export const WATER_LEVEL = -1.1;

/**
 * How much longer things are in the mirror than they are. From this high above, one would otherwise only see what
 * stands right at the edge, and light on water is drawn out anyway.
 */
const STRETCH = 1.5;

/** How many cells away from water things are still mirrored. */
const NEAR = 2;

/** How high the rock is that hides what is mirrored, a little below the floor. */
const ROCK_LEVEL = -0.05;
/** How many cells of rock are around a dungeon. */
const AROUND = 8;

/** How much of the scum one sees where no lamp shines. */
const SCUM_GLOW = 0.1;

/** Before all else that one can see through, as effects are above it. */
const FIRST = -10;

const isWaterAt = ({ rows }: Pick<Dungeon, 'rows'>, column: number, row: number) =>
    isWater(rows[row]?.[column]);

/** Tells which places are close enough to water to be mirrored in it, or undefined if there is none. */
export function findShores(
    dungeon: Pick<Dungeon, 'rows' | 'cell'>,
): ((x: number, z: number) => boolean) | undefined {
    const near = new Set<string>();
    for (const [row, line] of dungeon.rows.entries())
        for (const [column, value] of [...line].entries()) {
            if (!isWater(value)) continue;
            for (let y = row - NEAR; y <= row + NEAR; y++)
                for (let x = column - NEAR; x <= column + NEAR; x++) near.add(`${x},${y}`);
        }
    if (near.size === 0) return undefined;
    const { cell } = dungeon;
    return (x, z) => near.has(`${Math.floor(x / cell)},${Math.floor(z / cell)}`);
}

/** Merged shapes as they are in the mirror. Takes over the shape. */
export function createMirrored(shape: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
    // What reaches below the water would come out of it.
    const position = shape.getAttribute('position');
    for (let i = 0; i < position.count; i++)
        if (position.getY(i) < WATER_LEVEL) position.setY(i, WATER_LEVEL);
    const mesh = new THREE.Mesh(shape, material);
    mesh.scale.y = -STRETCH;
    mesh.position.y = WATER_LEVEL * (1 + STRETCH);
    return mesh;
}

/** All cells of water, in quarters, with `shore` as 1 along their edges and 0 further out. */
function buildSurface(dungeon: Pick<Dungeon, 'rows' | 'cell'>): THREE.BufferGeometry | undefined {
    const { rows, cell } = dungeon;
    const tiles: THREE.BufferGeometry[] = [];
    for (const [row, line] of rows.entries())
        for (const [column, value] of [...line].entries()) {
            if (!isWater(value)) continue;
            const tile = new THREE.PlaneGeometry(cell, cell, 2, 2).rotateX(-Math.PI / 2);
            const position = tile.getAttribute('position');
            const shore = new Float32Array(position.count);
            for (let i = 0; i < position.count; i++) {
                const [x, z] = [Math.sign(position.getX(i)), Math.sign(position.getZ(i))];
                const isOut = [
                    [x, 0],
                    [0, z],
                    [x, z],
                ].every(([dx = 0, dz = 0]) => isWaterAt(dungeon, column + dx, row + dz));
                shore[i] = isOut ? 0 : 1;
            }
            tile.setAttribute('shore', new THREE.BufferAttribute(shore, 1));
            tile.translate((column + 0.5) * cell, WATER_LEVEL, (row + 0.5) * cell);
            tiles.push(tile);
        }
    if (tiles.length === 0) return undefined;
    return mergeGeometries(tiles);
}

/**
 * The rock around all cells, as dark as the nothing behind walls, right below the floor. What is mirrored lies deeper, and
 * would otherwise be seen wherever nothing else is drawn. `AROUND` cells further than the dungeon, as one looks at it from aslant.
 */
function buildRock({ rows, cell }: Pick<Dungeon, 'rows' | 'cell'>): THREE.BufferGeometry {
    const width = Math.max(0, ...rows.map((line) => line.length));
    const strips: THREE.BufferGeometry[] = [];
    for (let row = -AROUND; row < rows.length + AROUND; row++) {
        let start: number | undefined;
        for (let column = -AROUND; column <= width + AROUND; column++) {
            const isRock = column < width + AROUND && isWall(rows[row]?.[column]);
            if (isRock) start ??= column;
            if (isRock || start === undefined) continue;
            strips.push(
                new THREE.PlaneGeometry((column - start) * cell, cell)
                    .rotateX(-Math.PI / 2)
                    .translate(((start + column) / 2) * cell, ROCK_LEVEL, (row + 0.5) * cell),
            );
            start = undefined;
        }
    }
    return mergeGeometries(strips);
}

/** One pane of glass on every edge that these pieces run along. */
function buildPanes(
    edges: readonly PlacedWall[],
    cell: number,
    { color, bottom, top, behind }: WaterDef['glass'],
): THREE.BufferGeometry | undefined {
    if (edges.length === 0) return undefined;
    const panes = edges.map(({ piece: { cells = 1 }, x, z, quarters }) =>
        new THREE.PlaneGeometry(cells * cell, top - bottom)
            .translate(0, (top + bottom) / 2, -behind)
            .rotateY((quarters * Math.PI) / 2)
            .translate(x, 0, z),
    );
    const merged = mergeGeometries(panes);
    const { r, g, b } = new THREE.Color(color);
    const colors = Array.from({ length: merged.getAttribute('position').count }, () => [r, g, b]);
    merged.setAttribute('color', new THREE.Float32BufferAttribute(colors.flat(), 3));
    return merged;
}

/** Small flakes that lie on the water: 1 where there is one. `share` is how much of it they cover. */
function scatterFlakes(
    point: THREE.Node<'vec2'>,
    share: THREE.Node<'float'>,
    size: number,
    seed: number,
): THREE.Node<'float'> {
    const scaled = point.div(size);
    const at = floor(scaled);
    const key = at.x.mul(157).add(at.y.mul(311)).add(seed);
    const middle = vec2(hash(key), hash(key.add(71)))
        .mul(0.5)
        .add(0.25);
    const away = fract(scaled).sub(middle);
    // Each is a slab with four corners, squeezed another way.
    const lean = hash(key.add(23)).sub(0.5);
    const reach = abs(away.x.add(away.y.mul(lean))).add(abs(away.y.sub(away.x.mul(lean))).mul(1.5));
    const isHere = step(hash(key.add(997)), share);
    return ramp(0.27, 0.22, reach.sub(hash(key.add(5)).mul(0.16))).mul(isHere);
}

function createWaterMaterial(light: LightMap, { color, scum }: WaterDef) {
    const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    const point = positionWorld.xz;
    const here = light.at();
    const shore = attribute<'float'>('shore', 'float');

    // Still water isn't flat: large facets lie a little differently, and break up what is mirrored.
    const slanted = vec2(point.x.add(point.y.mul(0.45)), point.y.sub(point.x.mul(0.3)));
    const facet = floor(slanted.div(vec2(1.7, 0.62)));
    const shard = hash(facet.x.mul(61).add(facet.y.mul(17)).add(4000));

    // The lamps around lie on it in long streaks that come towards the eye.
    const toEye = cameraPosition.sub(positionWorld).normalize();
    const facing = max(reflect(toEye.negate(), vec3(0, 1, 0)).dot(light.toLight()), 0);
    const streak = mx_noise_float(vec2(point.x.mul(2.6), point.y.mul(0.22)))
        .mul(0.5)
        .add(0.5);
    const sheen = facing
        .max(0)
        .pow(7)
        .mul(ramp(0.3, 0.75, streak))
        .mul(shard.mul(0.5).add(0.25))
        .add(0.02);

    const patches = mx_noise_float(point.mul(0.42));
    const thick = ramp(0.15, 0.75, shore.add(patches.mul(0.55)));
    const covered = thick.mul(scum.share * 2).add(ramp(0.25, 0.6, patches).mul(scum.share * 0.35));
    const flakes = max(
        scatterFlakes(point, covered, 0.52, 100),
        scatterFlakes(point.add(vec2(0.17, 0.11)), covered, 0.27, 800),
    );
    const leaf = tint(scum.color)
        .mul(
            hash(floor(point.x.mul(5)).add(floor(point.y.mul(5)).mul(13)))
                .mul(0.5)
                .add(0.6),
        )
        .mul(here.rgb.mul(0.8).add(SCUM_GLOW));

    material.colorNode = mix(tint(color).add(here.rgb.mul(sheen)), leaf, flakes);
    material.opacityNode = mix(shard.mul(0.16).add(0.4), float(1), flakes);
    return material;
}

/** Draws the water of dungeons in the look of one tileset. */
export function createWaterBuilder(light: LightMap, water: WaterDef) {
    const surfaceMaterial = createWaterMaterial(light, water);
    const glassMaterial = createGlassMaterial(light);
    const rockMaterial = new THREE.MeshBasicNodeMaterial({ color: 0x000000 });
    /** Everything of it but what is mirrored. Nothing where there is no water. */
    return (
        dungeon: Pick<Dungeon, 'rows' | 'cell'>,
        edges: readonly PlacedWall[],
    ): THREE.Mesh[] => {
        const surface = buildSurface(dungeon);
        const panes = buildPanes(edges, dungeon.cell, water.glass);
        const meshes = [];
        if (surface) {
            const mesh = new THREE.Mesh(surface, surfaceMaterial);
            mesh.renderOrder = FIRST;
            meshes.push(mesh, new THREE.Mesh(buildRock(dungeon), rockMaterial));
        }
        if (panes) {
            const mesh = new THREE.Mesh(panes, glassMaterial);
            mesh.renderOrder = GLASS_ORDER;
            meshes.push(mesh);
        }
        return meshes;
    };
}
