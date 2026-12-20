import * as THREE from 'three/webgpu';
import { positionWorld, texture, uniform, vec4 } from 'three/tsl';
import type { PlacedLight } from './light-pool.ts';

/** Texels per unit. Filtering smooths what is in between. */
const DETAIL = 2;
/** Distances to walls matter only up to this. */
const FAR = 4;

/** A rectangle of the world, in units. */
export interface Area {
  x: number;
  z: number;
  width: number;
  depth: number;
  /** How far a point is from the closest wall. Negative inside walls. */
  toWall?: (x: number, z: number) => number;
}

type Light = Omit<PlacedLight, 'intensity'> & { intensity: number };

/** The light in one area from everything that stands still, worked out once instead of per frame. */
export interface LitArea {
  texture: THREE.DataTexture;
  bounds: THREE.Vector4;
  /** Lights outside the area are ignored. New ones are cheap, while removed ones start it over. */
  light(lights: readonly Light[]): void;
}

const keyOf = ({ x, z, color, intensity }: Light) => `${x} ${z} ${color} ${intensity}`;

export function createLitArea(area: Area): LitArea {
  const { x: left, z: top, toWall } = area;
  const columns = Math.ceil(area.width * DETAIL);
  const rows = Math.ceil(area.depth * DETAIL);
  const total = new Float32Array(columns * rows * 3);
  const walls = new Uint8Array(columns * rows);
  const data = new Uint16Array(columns * rows * 4);
  const half = (value: number) => THREE.DataUtils.toHalfFloat(value);
  for (let i = 0; i < walls.length; i++) {
    const x = left + ((i % columns) + 0.5) / DETAIL;
    const z = top + (Math.floor(i / columns) + 0.5) / DETAIL;
    const distance = toWall?.(x, z) ?? FAR;
    walls[i] = distance < 0 ? 1 : 0;
    data[i * 4 + 3] = half(Math.max(-FAR, Math.min(FAR, distance)));
  }
  const map = new THREE.DataTexture(data, columns, rows, THREE.RGBAFormat, THREE.HalfFloatType);
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;

  const isBlocked = (fromX: number, fromZ: number, toX: number, toZ: number) => {
    const steps = Math.ceil(Math.max(Math.abs(toX - fromX), Math.abs(toZ - fromZ)));
    for (let i = 1; i < steps; i++) {
      const x = Math.floor(fromX + ((toX - fromX) * i) / steps);
      const z = Math.floor(fromZ + ((toZ - fromZ) * i) / steps);
      if (walls[z * columns + x] === 1) return true;
    }
    return false;
  };

  const color = new THREE.Color();
  const shine = (light: Light) => {
    const { range, height, intensity } = light;
    color.set(light.color);
    // In texels from here on.
    const x = (light.x - left) * DETAIL;
    const z = (light.z - top) * DETAIL;
    const reach = range * DETAIL;
    for (let row = Math.max(0, Math.floor(z - reach)); row < Math.min(rows, z + reach); row++) {
      for (
        let column = Math.max(0, Math.floor(x - reach));
        column < Math.min(columns, x + reach);
        column++
      ) {
        const index = row * columns + column;
        if (walls[index] === 1) continue;
        const away = Math.hypot(column + 0.5 - x, row + 0.5 - z) / DETAIL;
        if (away >= range || isBlocked(x, z, column + 0.5, row + 0.5)) continue;
        const distance = Math.hypot(away, height);
        const fade = (1 - (away / range) ** 2) ** 2;
        // Partly independent of direction, because walls and actors read it as well.
        const slant = 0.35 + (0.65 * height) / distance;
        const amount = (intensity * fade * slant) / (Math.PI * (distance ** 2 + 2));
        total[index * 3] = (total[index * 3] ?? 0) + color.r * amount;
        total[index * 3 + 1] = (total[index * 3 + 1] ?? 0) + color.g * amount;
        total[index * 3 + 2] = (total[index * 3 + 2] ?? 0) + color.b * amount;
      }
    }
  };

  let done = new Set<string>();
  return {
    texture: map,
    bounds: new THREE.Vector4(left, top, DETAIL / columns, DETAIL / rows),
    light(lights) {
      const inside = lights.filter(
        ({ x, z }) => x >= left && z >= top && x < left + area.width && z < top + area.depth,
      );
      const keys = new Set(inside.map(keyOf));
      if (keys.size === done.size && [...keys].every((key) => done.has(key))) return;
      if ([...done].some((key) => !keys.has(key))) {
        total.fill(0);
        done = new Set();
      }
      for (const light of inside) if (!done.has(keyOf(light))) shine(light);
      done = keys;
      for (let i = 0; i < walls.length; i++) {
        for (let c = 0; c < 3; c++) data[i * 4 + c] = half(total[i * 3 + c] ?? 0);
      }
      map.needsUpdate = true;
    },
  };
}

/** Lets materials read the light of the area that is being shown. */
export function createLightMap(first: LitArea) {
  const map = texture(first.texture);
  const bounds = uniform(first.bounds.clone());
  const waver = uniform(1);
  return {
    /** Light in rgb, and the distance to the closest wall in a. */
    at(point: THREE.Node<'vec2'> = positionWorld.xz): THREE.Node<'vec4'> {
      const found = map.sample(point.sub(bounds.xy).mul(bounds.zw));
      return vec4(found.rgb.mul(waver), found.a);
    },
    show(area: LitArea, clock: number): void {
      map.value = area.texture;
      bounds.value.copy(area.bounds);
      // Like fire, but gentle, because everything wavers together.
      waver.value = 1 + (Math.sin(clock * 9) + Math.sin(clock * 14.3 + 2)) * 0.025;
    },
  };
}

export type LightMap = ReturnType<typeof createLightMap>;
