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
  positionWorld,
  vec2,
} from 'three/tsl';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Dungeon } from '../../../sim/dungeon.ts';
import { tint } from './instances.ts';
import { ramp } from './ramp.ts';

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

/** Grass that fades into the dark, with a plaza in the middle and paths leading away from it. */
export function createTownFloor(): THREE.Object3D {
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
  material.colorNode = mix(grass, paving, paved).mul(dark);

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(70, 64), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  return mesh;
}

export function createDungeonBuilder() {
  const floorMaterial = new THREE.MeshStandardNodeMaterial({ roughness: 0.9 });
  const point = positionWorld.xz;
  const stains = mx_noise_float(point.mul(0.35));
  const { shade, seam } = slabs(point, 2.4, 1.6);
  floorMaterial.colorNode = mix(
    tint(0x55506a),
    tint(0x857d98),
    shade.mul(0.7).add(stains.mul(0.5)),
  ).mul(seam.mul(-0.5).add(1));

  const wallMaterial = new THREE.MeshStandardNodeMaterial({ roughness: 0.95 });
  const isTop = ramp(0.4, 0.6, normalWorld.y);
  const course = floor(positionWorld.y.div(0.58));
  const along = positionWorld.x
    .add(positionWorld.z)
    .div(1.3)
    .add(hash(course.add(70)));
  const brick = hash(floor(along).add(course.mul(31)).add(4000));
  const toEdge = min(fract(along), fract(positionWorld.y.div(0.58)));
  const bricks = mix(tint(0x5a5270), tint(0x8d8299), brick).mul(
    ramp(0, 0.09, toEdge).mul(0.5).add(0.5),
  );
  wallMaterial.colorNode = mix(bricks, tint(0x211c2c), isTop);
  // Walls stay readable where no light reaches.
  wallMaterial.emissiveNode = tint(0x2a1f48).mul(float(1).sub(isTop)).mul(0.25);

  return (dungeon: Dungeon): { object: THREE.Object3D; dispose: () => void } => {
    const { origin, cell, rows } = dungeon;
    const isFloor = (column: number, row: number) => {
      const value = rows[row]?.[column];
      return value === '.' || value === 'o';
    };
    const tiles: THREE.BufferGeometry[] = [];
    const blocks: THREE.BufferGeometry[] = [];
    const tile = new THREE.PlaneGeometry(cell, cell).rotateX(-Math.PI / 2);
    const block = new THREE.BoxGeometry(cell, WALL_HEIGHT, cell);
    for (const [row, line] of rows.entries()) {
      for (let column = 0; column < line.length; column++) {
        const x = (column + 0.5) * cell;
        const z = (row + 0.5) * cell;
        if (isFloor(column, row)) {
          tiles.push(tile.clone().translate(x, 0, z));
          continue;
        }
        const isSeen = [-1, 0, 1].some((dy) =>
          [-1, 0, 1].some((dx) => isFloor(column + dx, row + dy)),
        );
        if (isSeen) blocks.push(block.clone().translate(x, WALL_HEIGHT / 2, z));
      }
    }
    const object = new THREE.Group();
    object.position.set(origin.x, 0, origin.y);
    for (const [shapes, material] of [
      [tiles, floorMaterial],
      [blocks, wallMaterial],
    ] as const) {
      const mesh = new THREE.Mesh(mergeGeometries(shapes), material);
      mesh.castShadow = material === wallMaterial;
      mesh.receiveShadow = true;
      // Drawn even while out of sight, so shaders are ready before anyone arrives.
      mesh.frustumCulled = false;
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
