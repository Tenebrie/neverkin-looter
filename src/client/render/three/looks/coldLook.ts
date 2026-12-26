import * as THREE from 'three/webgpu';
import { abs, dot, floor, fract, mix, normalFlat, sin, uv, vec3 } from 'three/tsl';
import { createBlades } from '../blades.ts';
import { ramp } from '../colorRamp.ts';
import { createShafts } from '../flyingSpears.ts';
import { createLayer, createSheerMaterial, four, rgb } from '../instances.ts';
import { createRibbon } from '../ribbon.ts';
import type { Stage } from '../stage.ts';
import { between, CHEST, easeOut } from '../stage.ts';
import type { Look } from './elementLook.ts';
import { getPointAlong, getPower } from './elementLook.ts';

/** Splinters: clean, sharp ice with hardly any glow, and a straight line of frost behind it. */
export function createColdLook(stage: Stage): Look {
    const shards = stage.layer(createShards(stage.scene));
    const lines = stage.layer(createFrostLines(stage.scene));
    const blades = stage.layer(createIcyBlades(stage.scene));

    const puff = (at: readonly [number, number, number], size: number, share: number) =>
        stage.particles.emit('smoke', {
            position: at,
            velocity: [between(-0.5, 0.5), between(-0.1, 0.4), between(-0.5, 0.5)],
            life: between(0.35, 0.6),
            size,
            color: [0.34 * share, 0.46 * share, 0.55 * share, 0],
            drag: 2,
        });

    return {
        tone: (theme) => ({ hot: rgb(theme.hot), main: rgb(theme.main, 0.55), bright: 0.9 }),

        /** One long crystal. */
        body({ theme }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            return ({ at, yaw, pitch, length, thick }) =>
                shards.add([...at, length * 1.05], [yaw, pitch, thick * 1.25, 1], hot, main);
        },

        /** Small crystals that have grown on it, and point back. */
        coating({ theme, seed }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            return (flying) => {
                const { yaw, pitch, length, thick } = flying;
                const size = Math.min(1, thick / 0.09) * (0.8 + 0.2 * getPower(flying));
                for (let i = 0; i < 4; i++) {
                    const side = i % 2 === 0 ? 1 : -1;
                    const [x, y, z] = getPointAlong(flying, length * (0.12 - i * 0.14));
                    const lean = 0.32 + 0.18 * Math.sin(seed + i * 2.3);
                    const out = thick * 0.45;
                    shards.add(
                        [
                            x - Math.sin(yaw) * out * side,
                            y + out * Math.sin(seed * 3 + i * 1.9),
                            z + Math.cos(yaw) * out * side,
                            0.3 * size,
                        ],
                        // Turned around, as they point back and away from it.
                        [
                            yaw + Math.PI - lean * side,
                            -pitch + 0.3 * Math.sin(seed + i),
                            0.036 * size,
                            1,
                        ],
                        ...[hot, main],
                    );
                }
            };
        },

        trail({ theme }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            return (flying) => {
                const { length, flown, thick } = flying;
                const long = Math.min(flown, 2.6 + 0.7 * getPower(flying));
                const start = getPointAlong(flying, -length * 0.35);
                const end = getPointAlong(flying, -length * 0.35 - long);
                lines.add(
                    [...start, flown],
                    [...end, 0.1 * Math.min(1, thick / 0.09)],
                    [long, 0.75, 0, 0],
                    ...[hot, main],
                );
            };
        },

        edge({ theme, seed }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            return ({ x, y, height, facing, radius, arc, turn, progress }) =>
                blades.add(
                    [x, height, y, facing],
                    [radius * 1.02, arc * 1.15, 0.5, 1],
                    [progress, seed, 0.95, turn],
                    ...[hot, main],
                );
        },

        /** Chips of ice instead, fewer and larger. */
        spark(theme, { position, velocity, delay = 0 }) {
            if (Math.random() < 0.55) return;
            stage.particles.emit('shards', {
                ...{ position, velocity, delay },
                life: between(0.3, 0.6),
                size: between(0.025, 0.055),
                color: rgb(Math.random() < 0.5 ? theme.hot : theme.main, between(0.5, 0.9)),
                drag: 3,
                gravity: 12,
            });
        },

        /** Ice that shoots out of whoever is hit and breaks, and a puff of frost. */
        hit(effect, { share, isBlow }) {
            const { theme, position, facing } = effect;
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            const count = Math.max(3, Math.round((isBlow ? 7 : 5) * share));
            const size = isBlow ? 1 : 0.8;
            const spikes = Array.from({ length: count }, (_, i) => ({
                yaw: facing + (i / (count - 1) - 0.5) * 3.4 + between(-0.15, 0.15),
                pitch: between(-0.25, 0.75),
                long: between(0.5, 0.85) * size,
            }));
            stage.burst('shards', Math.ceil(8 * share), effect, {
                speed: [3, 8],
                up: [1, 4.5],
                color: () => rgb(Math.random() < 0.5 ? theme.hot : theme.main, between(0.5, 0.9)),
                life: [0.3, 0.6],
                size: [0.03, 0.075],
                spread: 2.4,
                height: CHEST,
                drag: 2.5,
                gravity: 14,
            });
            for (let i = 0; i < 2; i++)
                puff(
                    [position.x, CHEST + between(-0.2, 0.3), position.y],
                    0.5 * size,
                    0.6 + 0.4 * share,
                );
            return ({ position: { x, y }, progress }) => {
                const out = easeOut(Math.min(1, progress * 3));
                // They stand for a moment, and are gone at once.
                const thin = Math.min(1, (1 - progress) * 3);
                for (const { yaw, pitch, long } of spikes) {
                    const middle = 0.4 + long * (out * 0.6 + progress * 0.25);
                    const flat = Math.cos(pitch) * middle;
                    shards.add(
                        [
                            x + Math.cos(yaw) * flat,
                            CHEST + Math.sin(pitch) * middle,
                            y + Math.sin(yaw) * flat,
                            long * out,
                        ],
                        [yaw, pitch, 0.075 * size * thin, 1],
                        ...[hot, main],
                    );
                }
            };
        },
    };
}

/** Crystals with a few large facets, each lit as a whole. See `createShafts`. */
const createShards = (scene: THREE.Scene) =>
    createShafts(
        scene,
        [
            [0, -0.5],
            [0.75, -0.22],
            [1, 0.1],
            [0, 0.5],
        ],
        {
            sides: 5,
            capacity: 768,
            paint({ along }) {
                const light = dot(normalFlat, vec3(-0.35, 0.8, 0.48).normalize())
                    .mul(0.5)
                    .add(0.5);
                const [hot, main] = [four('hot').xyz, four('main').xyz];
                const ice = mix(
                    main.mul(vec3(0.1, 0.22, 0.4)),
                    main.mul(0.85),
                    ramp(0.15, 0.75, light),
                );
                // Clearer towards its point.
                return mix(ice, hot, ramp(0.78, 0.95, light).mul(0.85)).add(
                    hot.mul(ramp(0.2, 0.5, along)).mul(0.12),
                );
            },
        },
    );

/**
 * Straight lines of frost, with barbs like those on a window. `from` is where it begins and how far that has come,
 * so that the barbs stay where they grew. `to` is where it ends and half its width. `state` is its length and brightness.
 */
function createFrostLines(scene: THREE.Scene) {
    const [from, to, state] = [four('from'), four('to'), four('state')];
    const material = createSheerMaterial();
    material.vertexNode = createRibbon(
        (part) => mix(from.xyz, to.xyz, part),
        () => to.w,
    );
    const u = uv().x;
    const v = abs(uv().y.mul(2).sub(1));
    const line = ramp(0.2, 0.12, v);
    const place = from.w.sub(u.mul(state.x)).mul(5.5);
    // Each leans back from the line, and is as long as it happens to be.
    const long = fract(sin(floor(place.add(v.mul(0.6))).mul(91.7)).mul(437.5))
        .mul(0.65)
        .add(0.3);
    const barb = ramp(0.13, 0.07, abs(fract(place.add(v.mul(0.6))).sub(0.5))).mul(
        ramp(0, 0.05, long.sub(v)),
    );
    const left = u.oneMinus().max(0).pow(0.8);
    const shown = line.add(barb.mul(0.7)).clamp(0, 1).mul(left).mul(state.y);
    material.colorNode = mix(four('main').xyz, four('hot').xyz, line).mul(shown);
    material.opacityNode = shown.mul(0.8);
    const layer = createLayer(
        scene,
        new THREE.PlaneGeometry(1, 1, 2, 1),
        material,
        ['from', 'to', 'state', 'hot', 'main'],
        192,
    );
    layer.mesh.renderOrder = 4;
    return layer;
}

/** A hard, clean edge with icicles behind it, which break off one by one. */
const createIcyBlades = (scene: THREE.Scene) =>
    createBlades(scene, {
        width: 0.36,
        material: createSheerMaterial(),
        paint({ u, v, behind, progress, seed }) {
            const pick = (at: THREE.Node<'float'>, offset: number) =>
                fract(
                    sin(
                        at
                            .add(floor(seed.mul(7)))
                            .add(offset)
                            .mul(91.7),
                    ).mul(437.5),
                );
            const place = u.mul(30).add(v.mul(1.5));
            const [icicle, across] = [floor(place), fract(place)];
            const long = pick(icicle, 0).mul(0.75).add(0.2);
            const inside = long.mul(abs(across.mul(2).sub(1)).oneMinus()).sub(v.oneMinus());
            const isStanding = ramp(0, 0.04, pick(icicle, 50).mul(0.75).add(0.25).sub(progress));
            const ice = ramp(0, 0.03, inside).mul(isStanding);
            // One side of each is in the light.
            const facet = ramp(0.48, 0.52, across).mul(0.6).add(0.3);
            const rim = ramp(0.9, 0.94, v)
                .mul(ramp(1, 0.985, v))
                .mul(ramp(1, 0.6, progress));
            const [hot, main] = [four('hot').xyz, four('main').xyz];
            const shown = ramp(0, 0.015, behind).mul(
                ramp(0.95, 0.7, behind.add(progress.mul(0.3))),
            );
            return {
                color: mix(main.mul(facet), hot, rim),
                opacity: ice.mul(0.75).add(rim).clamp(0, 1).mul(shown),
            };
        },
    });
