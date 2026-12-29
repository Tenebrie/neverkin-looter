import * as THREE from 'three/webgpu';
import {
    abs,
    cameraPosition,
    float,
    floor,
    fract,
    hash,
    max,
    min,
    mix,
    mx_noise_float,
    positionWorld,
    reflect,
    step,
    uniform,
    vec2,
    vec3,
} from 'three/tsl';
import type { GroundDef } from '../../../sim/tileset.ts';
import { ramp } from './colorRamp.ts';
import { tint } from './instances.ts';
import type { LightMap } from './lightMap.ts';
import { weather } from './wornSurface.ts';

type Point = THREE.Node<'vec2'>;
type Value = THREE.Node<'float'>;
type Color = THREE.Node<'vec3'>;

/** How far from the entrance growth is at its thickest, in world units. */
const DEEP = 220;

/** Rails could lie in the middle of strips this wide, and go on for this long. */
const TRACK = { apart: 14, length: 26 };

/** Stones in rows. `stone` tells them apart, and `seam` is 1 between them. */
function pave(
    point: Point,
    { width, depth, colors, stagger = 0.7 }: GroundDef['slabs'],
    gap: number,
): { color: Color; stone: Point; seam: Value; inside: Point } {
    const row = floor(point.y.div(depth));
    const along = point.x.div(width).add(hash(row.add(500)).mul(stagger));
    const shade = hash(floor(along).add(row.mul(57)).add(9000));
    const toSide = min(fract(along), fract(along).oneMinus()).mul(width);
    const toEnd = min(fract(point.y.div(depth)), fract(point.y.div(depth)).oneMinus()).mul(depth);
    return {
        color: mix(tint(colors[0]), tint(colors[1]), shade),
        stone: vec2(floor(along), row),
        seam: ramp(gap, gap / 3, min(toSide, toEnd)),
        inside: vec2(fract(along), fract(point.y.div(depth))),
    };
}

/** What noise is above in about this share of all places. */
const toThreshold = (share: number) => (0.5 - share) * 0.9;

/** Two rails along x, where there are any: 1 on their steel, and 1 in the grooves next to them. */
function layTracks(
    point: Point,
    { gauge, share }: NonNullable<GroundDef['tracks']>,
    seed: number,
): { steel: Value; groove: Value } {
    const strip = floor(point.y.div(TRACK.apart));
    const part = floor(point.x.div(TRACK.length).add(hash(strip.add(seed))));
    const isHere = step(
        hash(
            strip
                .mul(31)
                .add(part)
                .add(seed + 2000),
        ),
        share,
    );
    const fromMiddle = abs(fract(point.y.div(TRACK.apart)).sub(0.5).mul(TRACK.apart));
    const fromRail = abs(fromMiddle.sub(gauge / 2));
    return {
        steel: ramp(0.05, 0.03, fromRail).mul(isHere),
        groove: ramp(0.12, 0.08, fromRail).mul(isHere),
    };
}

/**
 * The ground of a dungeon, drawn by the shader alone. It stays calm and mid-valued, so that monsters
 * and effects stand out from it.
 */
export function createGroundMaterial(light: LightMap, ground: GroundDef) {
    const { slabs, cobbles, cuts, shards, border, tracks, line, growth, wet = 0 } = ground;
    const entrance = uniform(new THREE.Vector2());
    const material = new THREE.MeshStandardNodeMaterial();
    const here = light.at();
    const point = positionWorld.xz;
    const grain = mx_noise_float(point.mul(5));
    /** Large, soft patches, for whatever is here and there. */
    const patches = mx_noise_float(point.mul(0.32));

    const { color: plain, stone, seam: gap, inside } = pave(point, slabs, 0.05);
    let slab = plain;
    if (cuts) {
        // From one corner to the other, either way.
        const roll = hash(stone.x.mul(41).add(stone.y.mul(97)).add(3000));
        const across = mix(inside.x, inside.x.oneMinus(), step(0.5, fract(roll.mul(7))));
        const isCut = step(roll, cuts.share);
        const half = ramp(-0.02, 0.02, across.sub(inside.y)).sub(0.5);
        slab = slab.mul(half.mul(isCut).mul(cuts.contrast).add(1));
    }
    if (shards) {
        // Two sets of slanted lines, whose crossings leave pieces of every shape.
        const { width, contrast } = shards;
        const one = floor(point.x.mul(0.82).add(point.y.mul(0.57)).div(width));
        const other = floor(
            point.x
                .mul(-0.39)
                .add(point.y.mul(0.92))
                .div(width * 0.62),
        );
        const third = floor(
            point.x
                .mul(0.97)
                .sub(point.y.mul(0.24))
                .div(width * 1.7),
        );
        const roll = hash(one.mul(13).add(other.mul(101)).add(third.mul(211)).add(7000));
        slab = slab.mul(roll.sub(0.5).mul(contrast).add(1));
    }
    if (border) {
        // Whole slabs, as walls stand along them.
        const isAlong = step(here.a, border.width);
        slab = mix(
            slab,
            tint(border.color).mul(
                hash(stone.x.add(stone.y.mul(23)))
                    .mul(0.2)
                    .add(0.9),
            ),
            isAlong,
        );
    }
    let color = slab;
    let seam: Value = gap;
    if (cobbles) {
        // Whole slabs give way to them, so they end where slabs do.
        const isCobbled = step(
            toThreshold(cobbles.share),
            mx_noise_float(stone.mul(0.23).add(vec2(11.3, 4.7))),
        );
        const small = pave(point, cobbles, 0.045);
        color = mix(slab, small.color, isCobbled);
        seam = max(gap.mul(isCobbled.oneMinus()), small.seam.mul(isCobbled).mul(0.7));
    }
    color = color.mul(grain.mul(0.07).add(1)).mul(seam.mul(-0.36).add(1));

    let steel: Value = float(0);
    if (tracks) {
        const along = layTracks(point, tracks, 100);
        const across = layTracks(point.yx, tracks, 700);
        steel = max(along.steel, across.steel);
        color = color.mul(max(along.groove, across.groove).mul(-0.4).add(1));
        color = mix(color, tint(tracks.color), steel.mul(0.8));
    }
    if (line) {
        const worn = ramp(-0.4, 0.3, grain.mul(0.5).add(patches));
        const isHere = ramp(0, 0.12, mx_noise_float(point.mul(0.09)).sub(toThreshold(line.share)));
        const paint = ramp(0.085, 0.06, abs(here.a.sub(line.fromWall)));
        color = mix(color, tint(line.color), paint.mul(isHere).mul(worn).mul(0.45));
    }

    // Puddles darken what is under them.
    const puddle = ramp(0.05, 0.4, patches.add(grain.mul(0.06)).add(wet - 0.5)).mul(
        steel.oneMinus(),
    );
    color = color.mul(puddle.mul(-0.22).add(1));

    let glow: Color = vec3(0, 0, 0);
    if (growth) {
        const deep = point.sub(entrance).length().div(DEEP).clamp(0, 1);
        const reach = deep.mul(0.4).add(0.1).add(patches).add(grain.mul(0.2));
        const grown = ramp(0, 0.6, reach.sub(here.a)).mul(deep.mul(0.3).add(0.45));
        color = mix(color, tint(growth.color).mul(grain.mul(0.3).add(1)), grown);
        glow = tint(growth.color).mul(grown.mul(growth.glow));
    }

    const { color: weathered } = weather(color);
    color = weathered;

    // Darker next to walls, where less light gets. It also makes walls look planted.
    color = color.mul(ramp(-0.1, 1.1, here.a).mul(0.6).add(0.4));

    // Wet ground mirrors the lamps, softly everywhere and more sharply in puddles.
    const toEye = cameraPosition.sub(positionWorld).normalize();
    const facing = max(reflect(toEye.negate(), vec3(0, 1, 0)).dot(light.toLight()), 0);
    const sheen = facing
        .max(0)
        .pow(12)
        .mul(0.05)
        .add(facing.max(0).pow(24).mul(0.2).mul(puddle.add(steel)))
        .mul(wet * 2);
    material.colorNode = color;
    material.roughnessNode = mix(0.9, 0.62, puddle.mul(wet > 0 ? 1 : 0));
    material.emissiveNode = color.mul(here.rgb).add(here.rgb.mul(sheen)).add(glow);
    return { material, entrance };
}
