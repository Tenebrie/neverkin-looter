import * as THREE from 'three/webgpu';
import { abs, mix, mx_fractal_noise_float, mx_noise_float, uv, vec3 } from 'three/tsl';
import { createBlades } from '../blades.ts';
import { ramp } from '../colorRamp.ts';
import { createShafts } from '../flyingSpears.ts';
import { createLayer, createSheerMaterial, four, rgb } from '../instances.ts';
import { createRibbon } from '../ribbon.ts';
import type { Stage } from '../stage.ts';
import { between, CHEST, createStream, easeOut } from '../stage.ts';
import type { Look } from './elementLook.ts';
import { getPointAlong, getPower } from './elementLook.ts';

/** Burns: tongues of flame that lick back from whatever is on fire, a ragged tail, embers and a little smoke. */
export function createFireLook(stage: Stage): Look {
    const flames = stage.layer(createFlameTongues(stage.scene));
    const embers = stage.layer(createEmberBodies(stage.scene));
    const blades = stage.layer(createBurningBlades(stage.scene));

    /** Something that glows and rises, as hot air does. */
    const throwEmber = (
        [x, y, z]: readonly [number, number, number],
        color: ReturnType<typeof rgb>,
        [dx, dz]: readonly [number, number] = [0, 0],
    ) =>
        stage.particles.emit('sparks', {
            position: [x + between(-0.08, 0.08), y + between(-0.08, 0.1), z + between(-0.08, 0.08)],
            velocity: [dx + between(-0.6, 0.6), between(0.4, 1.6), dz + between(-0.6, 0.6)],
            life: between(0.35, 0.8),
            size: between(0.02, 0.042),
            color,
            drag: 2,
            gravity: -2.5,
            swirl: 1.1,
        });
    const puff = (position: readonly [number, number, number], size: number) =>
        stage.particles.emit('smoke', {
            position,
            velocity: [between(-0.3, 0.3), between(0.5, 1.1), between(-0.3, 0.3)],
            life: between(0.45, 0.8),
            size: size * between(0.8, 1.2),
            // Soot, whatever burns.
            color: [0.028, 0.022, 0.02, 0],
            swirl: 0.3,
        });

    return {
        // Charred, and hot at the tip.
        tone: (theme) => ({ hot: rgb(theme.hot), main: rgb(theme.deep), bright: 1.5 }),

        /** A lump of ember. */
        body: ({ theme }) => {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            return (flying) => {
                const { yaw, pitch, thick, length } = flying;
                const at = getPointAlong(flying, length * 0.3);
                const size = thick * 1.45;
                embers.add([...at, size * 3.2], [yaw, pitch, size, 1], hot, main);
            };
        },

        coating({ theme, seed }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            return (flying) => {
                const { length, thick, at } = flying;
                const power = getPower(flying);
                const wide = Math.min(1, thick / 0.09) * (0.115 + 0.045 * power);
                const head = getPointAlong(flying, length * 0.5 + wide * 0.4);
                const tail = getPointAlong(flying, -length * 0.65);
                flames.add(
                    [...head, seed],
                    [...tail, wide],
                    [stage.clock, 0.75 + 0.2 * power, 0.35, 0],
                    hot,
                    main,
                );
                stage.glows.add([...at, 0.5 + 0.12 * power], rgb(theme.main, 0.25 * power));
            };
        },

        trail({ theme, seed, share }) {
            const [hot, main] = [rgb(theme.main), rgb(theme.main, 0.75)];
            const lit = createStream(80 * share);
            const smoke = createStream(16 * share);
            return (flying, seconds) => {
                const { length, thick, flown } = flying;
                const long = Math.min(flown, 1.5 + 0.5 * getPower(flying));
                const start = getPointAlong(flying, length * 0.1);
                const end = getPointAlong(flying, length * 0.1 - long);
                const wide = Math.min(1, thick / 0.09) * 0.125;
                flames.add(
                    [...start, seed + 7],
                    [...end, wide],
                    [stage.clock, 0.8, 1, 0],
                    hot,
                    main,
                );
                for (let i = lit(seconds); i > 0; i--)
                    throwEmber(
                        getPointAlong(flying, -between(0, 0.8)),
                        rgb(Math.random() < 0.4 ? theme.hot : theme.main, between(1.6, 3.6)),
                        [Math.cos(flying.yaw) * 2, Math.sin(flying.yaw) * 2],
                    );
                for (let i = smoke(seconds); i > 0; i--)
                    puff(getPointAlong(flying, -between(0.6, 1.2)), 0.2);
            };
        },

        edge({ theme, seed }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            return ({ x, y, height, facing, radius, arc, turn, progress }) =>
                blades.add(
                    [x, height, y, facing],
                    [radius * 1.04, arc * 1.15, 0.5, 1],
                    [progress, seed, 1.5, turn],
                    ...[hot, main],
                );
        },

        spark(theme, usual) {
            const { position, velocity, life, size, delay = 0 } = usual;
            stage.particles.emit('sparks', {
                ...{ position, size, delay },
                velocity: [velocity[0] * 0.6, velocity[1] * 0.6 + 0.4, velocity[2] * 0.6],
                life: life * 1.7,
                color: rgb(Math.random() < 0.4 ? theme.hot : theme.main, between(1.6, 3.8)),
                drag: 4,
                gravity: -3,
                swirl: 1.4,
            });
        },

        /** A small splash of flame: tongues that leap up and on, and embers. */
        hit({ theme, position, facing }, { share, seed, isBlow }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            const size = (isBlow ? 1 : 0.8) * (0.6 + 0.4 * share);
            const count = Math.max(2, Math.round((isBlow ? 5 : 4) * share));
            const tongues = Array.from({ length: count }, (_, i) => ({
                angle: facing + (i / Math.max(1, count - 1) - 0.5) * 2.6 + between(-0.25, 0.25),
                reach: between(0.6, 0.95) * size,
                up: between(0.45, 1) * size,
            }));
            const from = [position.x, CHEST, position.y] as const;
            for (let i = Math.ceil(12 * share); i > 0; i--)
                throwEmber(
                    from,
                    rgb(Math.random() < 0.4 ? theme.hot : theme.main, between(1.6, 3.6)),
                    [Math.cos(facing) * between(0, 4), Math.sin(facing) * between(0, 4)],
                );
            puff([position.x, CHEST + 0.4, position.y], 0.32);
            return ({ position: { x, y }, progress }) => {
                const out = easeOut(Math.min(1, progress * 1.8));
                const left = 1 - progress ** 2;
                for (const [i, { angle, reach, up }] of tongues.entries()) {
                    const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
                    // The root leaves last, so that they seem to burn away from it.
                    const root = 0.3 + reach * 0.4 * progress;
                    flames.add(
                        [x + dx * root, CHEST + up * 0.4 * progress, y + dz * root, seed + i * 3],
                        [
                            x + dx * (0.3 + reach * out),
                            CHEST + up * out,
                            y + dz * (0.3 + reach * out),
                            0.24 * size * left,
                        ],
                        [stage.clock, 1 * left, 0.6, 0],
                        ...[hot, main],
                    );
                }
                stage.glows.add(
                    [x, CHEST, y, 0.8 * size],
                    rgb(theme.main, 0.8 * share * (1 - progress) ** 2),
                );
            };
        },
    };
}

/**
 * Tongues of flame between two points. `from` is where they burn hottest and a seed. `to` is where they end and
 * half their width. `state` is the time in seconds, the brightness, and how ragged they are, from 0 to 1.
 */
function createFlameTongues(scene: THREE.Scene) {
    const [from, to, state] = [four('from'), four('to'), four('state')];
    const material = createSheerMaterial();
    const span = to.xyz.sub(from.xyz);
    const time = state.x;
    material.vertexNode = createRibbon(
        (part) => {
            // Short ones stay closer to their way, or they would fold over themselves.
            const loose = part.mul(part).mul(span.length().mul(0.22).min(0.32));
            const stray = (offset: number) =>
                mx_noise_float(vec3(part.mul(2.4).sub(time.mul(5)), from.w, offset)).mul(loose);
            return from.xyz
                .add(span.mul(part))
                .add(vec3(stray(0), stray(5).add(loose.mul(0.55)), stray(9)));
        },
        // Room for flames that lick out to the sides.
        () => to.w.mul(1.5),
    );
    const u = uv().x;
    const v = uv().y.mul(2).sub(1).mul(1.5);
    // A drop: round where it is hot, drawn out to nothing.
    const outline = ramp(-0.02, 0.16, u).mul(u.oneMinus().max(0).pow(0.65)).add(0.03);
    const licks = mx_fractal_noise_float(
        vec3(u.mul(5.5).sub(time.mul(7)), v.mul(2.2), from.w.add(time.mul(1.5))),
        2,
    );
    const heat = outline
        .sub(abs(v).mul(0.8))
        .add(licks.mul(u.mul(0.75).add(0.22)).mul(state.z.mul(0.6).add(0.7)))
        .sub(u.mul(state.z).mul(0.12))
        // Nothing may reach the ends of the strip, or one would see them.
        .sub(ramp(0.95, 1.5, abs(v)))
        .sub(ramp(0.85, 1, u).mul(0.6))
        .sub(ramp(0.05, 0, u).mul(0.6));
    // With an edge, as flames have, rather than a glow.
    const flame = ramp(0.02, 0.14, heat);
    const [hot, main] = [four('hot').xyz, four('main').xyz];
    const cool = main.mul(vec3(0.5, 0.14, 0.05));
    const color = mix(mix(cool, main, ramp(0.08, 0.42, heat)), hot, ramp(0.5, 0.95, heat));
    material.colorNode = color.mul(flame).mul(state.y);
    material.opacityNode = flame.mul(state.y.clamp(0, 1)).mul(0.55);
    const strip = new THREE.PlaneGeometry(1, 1, 14, 1);
    const names = ['from', 'to', 'state', 'hot', 'main'];
    const layer = createLayer(scene, strip, material, names, 384);
    layer.mesh.renderOrder = 5;
    return layer;
}

/** Lumps with a dark crust that glows through its cracks. See `createShafts`. */
const createEmberBodies = (scene: THREE.Scene) =>
    createShafts(
        scene,
        [
            [0, -0.5],
            [0.5, -0.25],
            [0.95, 0.05],
            [0.85, 0.3],
            [0.4, 0.46],
            [0, 0.5],
        ],
        {
            sides: 8,
            capacity: 128,
            paint({ along, normal }) {
                const crust = mx_noise_float(normal.mul(2.6).add(vec3(along.mul(3))));
                const cracks = ramp(0.22, 0.02, abs(crust));
                const [hot, main] = [four('hot').xyz, four('main').xyz];
                return main.mul(0.12).add(mix(main, hot, cracks).mul(cracks).mul(2.6));
            },
        },
    );

/** Flames that lick in from the edge, and are torn off as it passes. */
const createBurningBlades = (scene: THREE.Scene) =>
    createBlades(scene, {
        width: 0.5,
        material: createSheerMaterial(),
        paint({ u, v, behind, swept, progress, seed }) {
            const licks = mx_fractal_noise_float(
                vec3(u.mul(9).add(v.mul(2)), v.mul(3).add(progress.mul(6)), seed),
                2,
            );
            // Highest right behind the blade.
            const heat = v

                .sub(0.3)
                .add(licks.mul(0.75))
                .sub(behind.max(0).mul(0.75))
                .sub(progress.mul(0.45));
            const flame = ramp(0, 0.1, heat)
                .mul(ramp(1, 0.95, v))
                .mul(ramp(0, 0.03, behind));
            const [hot, main] = [four('hot').xyz, four('main').xyz];
            const cool = main.mul(vec3(0.55, 0.22, 0.12));
            const color = mix(mix(cool, main, ramp(0.03, 0.22, heat)), hot, ramp(0.3, 0.62, heat));
            return { color, opacity: flame.mul(swept.max(0).pow(0.3)).mul(0.9) };
        },
    });
