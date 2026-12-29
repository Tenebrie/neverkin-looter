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
    min,
    mix,
    mx_noise_float,
    positionWorld,
    reflect,
    step,
    uniform,
    uv,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import type { GroundDef } from '../../../sim/tileset.ts';
import { BARE, WALL } from './carpetCells.ts';
import { ramp } from './colorRamp.ts';
import { tint } from './instances.ts';
import type { LightMap } from './lightMap.ts';
import { weather } from './wornSurface.ts';

type Point = THREE.Node<'vec2'>;
type Value = THREE.Node<'float'>;
type Color = THREE.Node<'vec3'>;

/** How large the cells of dungeons are, which carpet goes by. */
const CELL = 2;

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

/** The planks of each slab, which go along it or across it, in turns. `tone` is from 0 to 1, one for each of them. */
function layPlanks(
    stone: Point,
    inside: Point,
    { width, depth }: GroundDef['slabs'],
    count: number,
): { tone: Value; seam: Value } {
    const isAcross = step(0.5, fract(stone.x.add(stone.y).mul(0.5)));
    const over = mix(inside.y, inside.x, isAcross).mul(count);
    const size = mix(float(depth), float(width), isAcross).div(count);
    const plank = floor(over);
    const toSeam = min(fract(over), fract(over).oneMinus()).mul(size);
    return {
        tone: hash(stone.x.mul(29).add(stone.y.mul(71)).add(plank.mul(7)).add(6000)),
        seam: ramp(0.028, 0.009, toSeam).mul(0.75),
    };
}

/** Tells a tile of the floor what `layCarpet` says about the cells at its sides and at its corners. */
export function markCarpet(tile: THREE.BufferGeometry, around: readonly number[]): void {
    const { count } = tile.getAttribute('position');
    for (const [name, values] of [
        ['besideTile', around.slice(0, 4)],
        ['cornersOfTile', around.slice(4)],
    ] as const) {
        const all = Array.from({ length: count }, () => values).flat();
        tile.setAttribute(name, new THREE.Float32BufferAttribute(all, 4));
    }
}

/** Tells a tile of the floor what `measureDownhill` says about its corners. */
export function markFlood(tile: THREE.BufferGeometry, downhill: readonly number[]): void {
    tile.setAttribute('downhill', new THREE.Float32BufferAttribute(downhill, 1));
}

/**
 * Still water in large flat shards, drawn out along the picture as what they mirror is. `depth` is 0 at its shore and 1 at the
 * wall, and `mirrored` how brightly each shard shows what is above it.
 */
function floodFloor(point: Point, reach: number): { depth: Value; mirrored: Value } {
    const slanted = vec2(point.x.add(point.y.mul(0.5)), point.y.sub(point.x.mul(0.16)));
    const size = vec2(1.6, 0.42);
    const shard = floor(slanted.div(size));
    const roll = hash(shard.x.mul(61).add(shard.y.mul(17)).add(4000));
    // Its shore is round, in long tongues with small bays, as water finds its way over a floor.
    const uneven = mx_noise_float(point.mul(vec2(0.42, 0.6))).add(
        mx_noise_float(point.mul(1.5).add(40)).mul(0.28),
    );
    const toWall = attribute<'float'>('downhill', 'float').mul(CELL);
    return {
        depth: toWall.div(reach).oneMinus().add(uneven.mul(0.55)).clamp(0, 1),
        mirrored: ramp(0.55, 1, roll),
    };
}

/** Whether carpet is on a tile, and how far a point is from its edges, up to a cell's length. Its corners are square. */
function readCarpet(): { isCovered: Value; toWall: Value; toBare: Value } {
    const sides = attribute<'vec4'>('besideTile', 'vec4');
    const corners = attribute<'vec4'>('cornersOfTile', 'vec4');
    // Along a tile from left to right, and from the back to the front.
    const [right, front] = [uv().x.mul(CELL), uv().y.oneMinus().mul(CELL)];
    const [left, back] = [right.negate().add(CELL), front.negate().add(CELL)];
    const toSides = vec4(right, left, front, back);
    const toCorners = max(vec4(right, left, right, left), vec4(front, front, back, back));
    /** How far those are that are on something. */
    const measure = (what: number) => {
        const isThere = (found: THREE.Node<'vec4'>) => found.mul(what).max(0);
        const found = min(
            mix(vec4(CELL), toSides, isThere(sides)),
            mix(vec4(CELL), toCorners, isThere(corners)),
        );
        return min(min(found.x, found.y), min(found.z, found.w));
    };
    const highest = max(sides, corners);
    return {
        isCovered: max(max(highest.x, highest.y), max(highest.z, highest.w)).max(0),
        toWall: measure(WALL),
        toBare: measure(BARE),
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
    const { slabs, planks, carpet, flood, cobbles, cuts, shards, border } = ground;
    const { tracks, line, growth, wet = 0 } = ground;
    const entrance = uniform(new THREE.Vector2());
    const material = new THREE.MeshStandardNodeMaterial();
    const here = light.at();
    const point = positionWorld.xz;
    const grain = mx_noise_float(point.mul(5));
    /** Large, soft patches, for whatever is here and there. */
    const patches = mx_noise_float(point.mul(0.32));

    const { color: plain, stone, seam: joint, inside } = pave(point, slabs, 0.05);
    let slab = plain;
    let gap = joint;
    if (planks) {
        const { tone, seam } = layPlanks(stone, inside, slabs, planks.count);
        slab = slab.mul(tone.sub(0.5).mul(planks.contrast).add(1));
        gap = max(gap, seam);
    }
    /** From 0 to 1, the same all over a shard. */
    let shard: Value = float(0.5);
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
        shard = hash(one.mul(13).add(other.mul(101)).add(third.mul(211)).add(7000));
        slab = slab.mul(shard.sub(0.5).mul(contrast).add(1));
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
    let cloth: Value = float(0);
    if (carpet) {
        const { strip, stripes } = carpet;
        const { isCovered, toWall, toBare } = readCarpet();
        cloth = isCovered;
        let woven: Color = tint(carpet.color);
        if (stripes)
            for (const at of stripes.at) {
                const away = min(abs(toWall.sub(at)), abs(toBare.sub(at + strip.width)));
                const isStripe = ramp(0.012, -0.012, away.sub(stripes.width / 2));
                woven = mix(woven, tint(stripes.color), isStripe);
            }
        woven = mix(woven, tint(strip.color), ramp(0.012, -0.012, toBare.sub(strip.width)));
        // Its shards are the floor's, so that the light seems to fall across both.
        woven = woven
            .mul(
                shard
                    .sub(0.5)
                    .mul(shards?.contrast ?? 0)
                    .add(1),
            )
            .mul(grain.mul(0.1).add(1));
        color = mix(color, woven, cloth);
    }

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
    const puddle = ramp(0.05, 0.4, patches.add(grain.mul(0.06)).add(wet - 0.5))
        .mul(steel.oneMinus())
        .mul(cloth.mul(-0.8).add(1));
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

    if (flood) {
        const { depth, mirrored } = floodFloor(point, flood.reach);
        const isUnder = ramp(0, 0.03, depth);
        /** A thin line of light where the water ends. */
        const shore = isUnder.mul(ramp(0.09, 0.035, depth));
        // The floor shows through, less of it the deeper it lies.
        const seen = mix(color.mul(0.55), tint(flood.color).mul(0.3), depth.mul(0.55).add(0.25));
        color = mix(color, seen, isUnder);
        const mirror = tint(flood.color)
            .mul(mirrored.mul(0.15).add(0.012))
            .add(here.rgb.min(0.5).mul(mirrored.mul(0.1)))
            .add(tint(flood.color).mul(here.rgb.min(1).mul(0.6).add(0.1)).mul(shore))
            .mul(isUnder);
        glow = glow.mul(isUnder.oneMinus()).add(mirror);
    }

    // Wet ground mirrors the lamps, softly everywhere and more sharply in puddles.
    const toEye = cameraPosition.sub(positionWorld).normalize();
    const facing = max(reflect(toEye.negate(), vec3(0, 1, 0)).dot(light.toLight()), 0);
    const sheen = facing
        .max(0)
        .pow(12)
        .mul(0.05)
        .add(facing.max(0).pow(24).mul(0.2).mul(puddle.add(steel)))
        .mul(wet * 2)
        .mul(cloth.mul(-0.8).add(1));
    material.colorNode = color;
    material.roughnessNode = mix(0.9, 0.62, puddle.mul(wet > 0 ? 1 : 0));
    material.emissiveNode = color.mul(here.rgb).add(here.rgb.mul(sheen)).add(glow);
    return { material, entrance };
}
