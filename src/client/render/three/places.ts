import * as THREE from 'three/webgpu';
import type { RoomDef } from '../../../sim/content.ts';
import type { PlacedObject } from '../../../sim/objects.ts';
import type { ObjectLook, View } from '../renderer.ts';
import { createDungeonBuilder, createTownFloor } from './floors.ts';
import type { PlacedLight } from './light-pool.ts';
import { models } from './props/index.ts';
import type { Part, Prop } from './props/parts.ts';
import { createSceneryMaterial, mergeParts } from './props/parts.ts';

/** How far the trees go on behind the edge of the town. */
const FOREST = 9;

interface Scenery {
  object: THREE.Object3D;
  moving: NonNullable<Prop['moving']>[];
  lights: (PlacedLight & { flickers: boolean })[];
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
  const material = createSceneryMaterial();
  const buildDungeon = createDungeonBuilder();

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
        const { lightHeight: height = 1.5, flickers = false } = prop;
        lights.push({ ...look.light, x, height, z, flickers });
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

  scene.add(createTownFloor());
  const town = build([...(room.objects ?? []), ...forestAround(room, looks)]);

  const ambient = new THREE.AmbientLight(0x90a0ff, 0.5);
  scene.add(ambient);
  const main = new THREE.PointLight(0xffc080, 500, 46);
  main.castShadow = true;
  scene.add(main);

  let shown: View['rift'] = null;
  let rift: Scenery | undefined;
  let dungeon: { plan: object; built: ReturnType<typeof buildDungeon> } | undefined;

  const update = (next: View['rift']) => {
    if (shown === next) return;
    const isSame = shown?.objects === next?.objects;
    shown = next;
    if (!isSame) {
      rift?.dispose();
      rift = next ? build(next.objects) : undefined;
    }
    const plan = next?.dungeon;
    // Compared by content, because every message brings a new object.
    if (dungeon && plan && JSON.stringify(dungeon.plan) === JSON.stringify(plan)) return;
    dungeon?.built.object.removeFromParent();
    dungeon?.built.dispose();
    dungeon = plan && { plan, built: buildDungeon(plan) };
    if (dungeon) scene.add(dungeon.built.object);
  };

  return {
    /** Returns the lights that should shine. */
    show(
      { rift: next, isInRift, focus }: Pick<View, 'rift' | 'isInRift' | 'focus'>,
      clock: number,
    ): PlacedLight[] {
      update(next);
      if (isInRift) {
        // A light above the player, so that walls hide what is behind them.
        main.position.set(focus.x, 8, focus.y + 1);
        main.color.set(0xd2c6ff);
        main.intensity = 480;
        ambient.intensity = 0.4;
      } else {
        main.position.set(1, 9, 1);
        main.color.set(0xffc48c);
        main.intensity = 420;
        ambient.intensity = 0.55;
      }
      const scenery = [town, ...(rift ? [rift] : [])];
      for (const { moving } of scenery) for (const { update: move } of moving) move(clock);
      return scenery
        .flatMap(({ lights }) => lights)
        .map((light) => {
          if (!light.flickers) return light;
          const seed = light.x * 3 + light.z;
          const waver = Math.sin(clock * 9 + seed) + Math.sin(clock * 14.3 + seed * 2);
          return { ...light, intensity: light.intensity * (1 + waver * 0.06) };
        });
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
