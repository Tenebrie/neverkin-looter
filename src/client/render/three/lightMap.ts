import * as THREE from 'three/webgpu';
import {
    float,
    luminance,
    normalWorld,
    positionWorld,
    texture,
    uniform,
    vec3,
    vec4,
} from 'three/tsl';
import { tunable } from '../../tuning.ts';
import type { PlacedLight } from './lightPool.ts';
import { discardTexture } from './discardObject.ts';

/** Texels per unit. Filtering smooths what is in between. */
const DETAIL = 2;
/** Distances to walls matter only up to this. */
const FAR = 4;
/** Directions are those at the height of most actors' middle. */
const CHEST = 0.8;

const lamps = tunable('light.lamps', 1, {
    least: 0,
    most: 10,
    help: 'Everything that stands still and shines, such as torches',
});

/** A rectangle of the world, in units. */
export interface Area {
    x: number;
    z: number;
    width: number;
    depth: number;
    /** How far a point is from the closest wall. Negative inside walls. */
    toWall?: (x: number, z: number) => number;
    /** The same for where the floor ends, also at water. Without it, there is floor everywhere. */
    toFloorEdge?: (x: number, z: number) => number;
}

type Light = Omit<PlacedLight, 'intensity'> & { intensity: number };

/** The light in one area from everything that stands still, worked out once instead of per frame. */
export interface LitArea {
    texture: THREE.DataTexture;
    /** Where most of the light comes from, shorter if it comes from several sides, and in a how far the floor's edge is. */
    directions: THREE.DataTexture;
    bounds: THREE.Vector4;
    discard(): void;
    /** Lights outside the area are ignored. New ones are cheap, while removed ones start it over. */
    light(lights: readonly Light[]): void;
}

const keyOf = ({ x, z, color, intensity }: Light) => `${x} ${z} ${color} ${intensity}`;

export function createLitArea(area: Area): LitArea {
    const { x: left, z: top, toWall, toFloorEdge } = area;
    const columns = Math.ceil(area.width * DETAIL);
    const rows = Math.ceil(area.depth * DETAIL);
    const total = new Float32Array(columns * rows * 3);
    /** The sum of all directions, each as long as its light is bright, and of those lengths. */
    const from = new Float32Array(columns * rows * 4);
    const walls = new Uint8Array(columns * rows);
    const data = new Uint16Array(columns * rows * 4);
    const directionData = new Uint16Array(columns * rows * 4);
    const half = (value: number) => THREE.DataUtils.toHalfFloat(value);
    for (let i = 0; i < walls.length; i++) {
        const x = left + ((i % columns) + 0.5) / DETAIL;
        const z = top + (Math.floor(i / columns) + 0.5) / DETAIL;
        const distance = toWall?.(x, z) ?? FAR;
        walls[i] = distance < 0 ? 1 : 0;
        const limit = (value: number) => half(Math.max(-FAR, Math.min(FAR, value)));
        data[i * 4 + 3] = limit(distance);
        directionData[i * 4 + 3] = limit(toFloorEdge?.(x, z) ?? FAR);
    }
    const createMap = (values: Uint16Array<ArrayBuffer>) => {
        const { RGBAFormat, HalfFloatType } = THREE;
        const map = new THREE.DataTexture(values, columns, rows, RGBAFormat, HalfFloatType);
        map.magFilter = THREE.LinearFilter;
        map.minFilter = THREE.LinearFilter;
        map.needsUpdate = true;
        return map;
    };
    const map = createMap(data);
    const directions = createMap(directionData);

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
                const brightness = amount * (color.r + color.g + color.b);
                const toLight = [
                    (x - column - 0.5) / DETAIL / distance,
                    (height - CHEST) / distance,
                    (z - row - 0.5) / DETAIL / distance,
                    1,
                ];
                for (const [i, part] of toLight.entries()) {
                    from[index * 4 + i] = (from[index * 4 + i] ?? 0) + part * brightness;
                }
                total[index * 3] = (total[index * 3] ?? 0) + color.r * amount;
                total[index * 3 + 1] = (total[index * 3 + 1] ?? 0) + color.g * amount;
                total[index * 3 + 2] = (total[index * 3 + 2] ?? 0) + color.b * amount;
            }
        }
    };

    let done = new Set<string>();
    return {
        texture: map,
        directions,
        bounds: new THREE.Vector4(left, top, DETAIL / columns, DETAIL / rows),
        light(lights) {
            const inside = lights.filter(
                ({ x, z }) =>
                    x >= left && z >= top && x < left + area.width && z < top + area.depth,
            );
            const keys = new Set(inside.map(keyOf));
            if (keys.size === done.size && [...keys].every((key) => done.has(key))) return;
            if ([...done].some((key) => !keys.has(key))) {
                total.fill(0);
                from.fill(0);
                done = new Set();
            }
            for (const light of inside) if (!done.has(keyOf(light))) shine(light);
            done = keys;
            for (let i = 0; i < walls.length; i++) {
                const brightness = Math.max(from[i * 4 + 3] ?? 0, 1e-6);
                for (let c = 0; c < 3; c++) {
                    data[i * 4 + c] = half(total[i * 3 + c] ?? 0);
                    directionData[i * 4 + c] = half((from[i * 4 + c] ?? 0) / brightness);
                }
            }
            map.needsUpdate = true;
            directions.needsUpdate = true;
        },
        discard() {
            discardTexture(map);
            discardTexture(directions);
        },
    };
}

const getLuminance = ({ r, g, b }: THREE.Color) => r * 0.2126 + g * 0.7152 + b * 0.0722;

/** Lets materials read the light of the area that is being shown. */
export function createLightMap(first: LitArea) {
    const map = texture(first.texture);
    const directions = texture(first.directions);
    const bounds = uniform(first.bounds.clone());
    const waver = uniform(1);
    const main = { at: uniform(new THREE.Vector3()), candela: uniform(0) };
    const ambient = uniform(0);
    const place = (point: THREE.Node<'vec2'>) => point.sub(bounds.xy).mul(bounds.zw);
    return {
        /** How bright everything that stands still is now, where 1 is as usual. */
        strength: waver,
        /** The light on a surface, depending on which way it faces. Read where it is, unless told. */
        onSurface(point: THREE.Node<'vec2'> = positionWorld.xz): THREE.Node<'vec3'> {
            const at = place(point);
            const facing = normalWorld.dot(directions.sample(at).xyz).mul(0.5).add(0.5).clamp(0, 1);
            // Never quite dark, because walls and floors reflect some light.
            return map.sample(at).rgb.mul(waver).mul(facing.max(0).pow(2.5).mul(0.95).add(0.05));
        },
        /**
         * Towards where most of the light on the floor here comes from. Directions are kept for
         * chests, so the floor's are steeper.
         */
        toLight(point: THREE.Node<'vec2'> = positionWorld.xz): THREE.Node<'vec3'> {
            const found = directions.sample(place(point)).xyz;
            return vec3(found.x, found.y.mul(1.5).add(0.05), found.z).normalize();
        },
        /**
         * How many times as bright the floor would be here if it leaned that way, by all the light of the place. `lean` is
         * the flat part of its normal. Made for corners rather than pixels, as light changes little from one to the next.
         */
        facing(lean: THREE.Node<'vec2'>, point: THREE.Node<'vec2'>): THREE.Node<'float'> {
            const up = lean.dot(lean).oneMinus().max(0).sqrt();
            const normal = vec3(lean.x, up, lean.y);
            const at = place(point);
            const toMain = main.at.sub(vec3(point.x, 0, point.y));
            const fromMain = main.candela.div(toMain.dot(toMain).max(1));
            const mainWay = toMain.normalize();
            const found = directions.sample(at).level(float(0)).xyz;
            const lampWay = vec3(found.x, found.y.mul(1.5).add(0.05), found.z).normalize();
            // The map has what falls on level floor, and those far to the side would blind whatever faces them.
            const lamps = luminance(map.sample(at).level(float(0)).rgb)
                .mul(waver)
                .mul(Math.PI)
                .div(lampWay.y.max(0.35));
            const getLight = (up: THREE.Node<'vec3'>) =>
                fromMain
                    .mul(up.dot(mainWay).max(0))
                    .add(lamps.mul(up.dot(lampWay).max(0)))
                    .add(ambient);
            const [leaning, level] = [getLight(normal), getLight(vec3(0, 1, 0))];
            return leaning.div(level.max(0.0001)).min(2.4);
        },
        /** Light in rgb, and the distance to the closest wall in a. */
        at(point: THREE.Node<'vec2'> = positionWorld.xz): THREE.Node<'vec4'> {
            const found = map.sample(place(point));
            return vec4(found.rgb.mul(waver), found.a);
        },
        /** How far a point is from where the floor ends, at walls and at water. Negative beyond that. */
        toFloorEdge(point: THREE.Node<'vec2'> = positionWorld.xz): THREE.Node<'float'> {
            return directions.sample(place(point)).a;
        },
        /** What shines on everything besides the lamps, for `facing`. */
        follow({ position, color, intensity }: THREE.SpotLight, all: THREE.AmbientLight): void {
            main.at.value.copy(position);
            main.candela.value = intensity * getLuminance(color);
            ambient.value = all.intensity * getLuminance(all.color);
        },
        /** `left` is the share of all light that is left, from 0 to 1. */
        show(area: LitArea, clock: number, left: number): void {
            map.value = area.texture;
            directions.value = area.directions;
            bounds.value.copy(area.bounds);
            // Like fire, but gentle, because everything wavers together.
            const flicker = 1 + (Math.sin(clock * 9) + Math.sin(clock * 14.3 + 2)) * 0.025;
            waver.value = flicker * lamps.value * left;
        },
    };
}

export type LightMap = ReturnType<typeof createLightMap>;
