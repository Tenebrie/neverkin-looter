import { float, mix, mx_noise_float, vec3 } from 'three/tsl';
import { createBlades } from '../blades.ts';
import { ramp } from '../colorRamp.ts';
import { createSweptAir } from '../sweptAir.ts';
import { createSweptFloor } from '../sweptFloor.ts';
import type { LayMark } from '../floorMarks.ts';
import type { Four } from '../instances.ts';
import { four, rgb } from '../instances.ts';
import type { Stage } from '../stage.ts';
import { createTrailRibbons } from '../trailRibbons.ts';
import { between, CHEST, createStream } from '../stage.ts';
import { breakUnderSlams } from './dents.ts';
import type { Look } from './elementLook.ts';
import { createLightBody, getLaid, getPointAlong } from './elementLook.ts';

/** Light in the colours of a theme, for what has no look of its own. */
export function createPlainLook(stage: Stage, layDent: LayMark): Look {
    const blades = stage.layer(createBlades(stage.scene));
    const layLight = createLightTrails(stage);
    /** A soft light, which fades as it goes. */
    const throwFleck: Look['fleck'] = (theme, { position, velocity, life, size, delay = 0 }) => {
        const [x, y, z] = velocity;
        stage.particles.emit('sparks', {
            ...{ position, delay },
            velocity: [x, y * 0.6, z],
            life: life * between(0.5, 0.9),
            size: size * between(0.6, 1),
            color: rgb(Math.random() < 0.3 ? theme.hot : theme.main, between(0.9, 2)),
            ...{ drag: 2.8, gravity: 2, swirl: 0.7 },
        });
    };

    const swept = {
        air: createSweptAir(stage, { fine: 9, torn: 0.3, sways: 0.05, much: 0.75, hot: 0.7 }),
        trace: layPlainTrace(stage),
    };

    return {
        swept,
        body: createLightBody(stage, {}),
        bright: 1,
        ground: breakUnderSlams(layDent),
        pull: 0,

        // In its own colour, as that says what it deals.
        coating:
            ({ theme }) =>
            (flying) => {
                const { flare, shown } = flying;
                const [size, bright] =
                    flare === undefined ? [0.45, 0.9] : [0.6 + 0.6 * flare, 1.5 + flare];
                stage.glows.add(
                    [...getPointAlong(flying, flying.length * 0.2), size],
                    rgb(theme.main, bright * shown),
                );
            },

        /** Light that fades, and a few sparks. */
        trail({ theme, share, ...way }) {
            const main = rgb(theme.main);
            const drawLight = layLight({ hot: rgb(theme.hot), main, ...way });
            const sparks = createStream(45 * share);
            return (flying, seconds) => {
                drawLight(getLaid(flying, 0));
                for (let i = sparks(seconds); i > 0; i--)
                    stage.particles.emit('sparks', {
                        position: flying.at,
                        velocity: [between(-0.8, 0.8), between(-0.3, 0.9), between(-0.8, 0.8)],
                        life: between(0.25, 0.5),
                        size: between(0.016, 0.032),
                        color: rgb(theme.main, between(1.5, 3)),
                        drag: 2,
                        gravity: 2,
                    });
            };
        },

        edge({ theme, seed }) {
            const [hot, main] = [rgb(theme.hot, 1.5), rgb(theme.main, 1.3)];
            return ({ x, y, height, facing, radius, arc, turn, weapon, isOnGround, progress }) => {
                const state = (brightness: number): Four => [progress, seed, brightness, turn];
                const shape = [radius, arc * 1.15, 0.5, 1] as const;
                const from: Four = [weapon.reach, weapon.height, 0, 0];
                blades.add([x, height, y, facing], shape, state(2.8), from, hot, main);
                if (isOnGround) return;
                const inner = [radius * 0.82, arc, -0.4, 1] as const;
                blades.add([x, height, y, facing], inner, state(0.8), from, main, main);
            };
        },

        spark: (_, usual) => stage.particles.emit('sparks', usual),

        blast: 'ball',

        fleck: throwFleck,

        /** Sparks that fly on, and larger ones with a blow. */
        hit(effect, { share, seed, isBlow }) {
            const { theme, position, facing } = effect;
            stage.burst('sparks', Math.ceil(13 * share), effect, {
                speed: [4, 14],
                up: [1, 6],
                color: () => rgb(Math.random() < 0.5 ? theme.hot : theme.main, between(1.8, 4.5)),
                life: [0.15, 0.45],
                size: [0.03, 0.065],
                spread: 1.5,
                height: CHEST,
                drag: 3.5,
                gravity: 14,
                stretch: 0.04,
            });
            if (isBlow)
                stage.burst((one) => throwFleck(theme, one), Math.ceil(5 * share), effect, {
                    speed: [3, 8],
                    up: [1, 5],
                    color: () => rgb(theme.main, between(0.6, 1.2)),
                    life: [0.25, 0.5],
                    size: [0.05, 0.11],
                    spread: 2,
                    height: CHEST,
                    drag: 3,
                    gravity: 12,
                });
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            // On the side that the blow came from, so that the body doesn't hide it.
            const at = {
                x: position.x - Math.cos(facing) * 0.35,
                y: position.y - Math.sin(facing) * 0.35,
            };
            return ({ position: now, progress }) => {
                const glow = rgb(theme.main, share * (1 - progress) ** 2, 1.5);
                stage.glows.add([now.x, CHEST, now.y, 0.9 + progress], glow);
                if (!isBlow) return;
                const left = Math.max(0, 1 - progress * 1.6) ** 2;
                stage.glows.add(
                    [at.x, CHEST + 0.2, at.y, 0.7 + progress * 0.8],
                    rgb(theme.hot, 1.5 * left * share),
                );
                stage.rings.add([at.x, at.y, 1, 0], [progress, seed, 1.2 * share, 0], hot, main);
            };
        },
    };
}

/** Light that lingers, and breaks up as it fades. */
const createLightTrails = (stage: Stage) =>
    createTrailRibbons(stage, {
        ...{ life: 0.4, uneven: 0.5, patches: 2.4, corners: 48, turns: false },
        half: () => float(0.13),
        drift: ({ place, age, seed }) =>
            vec3(
                0,
                mx_noise_float(vec3(place.mul(1.8), seed, age.mul(2)))
                    .mul(age)
                    .mul(0.4),
                0,
            ),
        paint({ aged, charged, side }) {
            const left = aged.oneMinus().max(0);
            const thin = left.mul(0.45).add(0.12).add(charged.mul(0.2));
            const away = side.div(thin);
            const glow = away
                .mul(away)
                .mul(-3)
                .exp()
                .mul(left.max(0).pow(1.6))
                .mul(ramp(1, 0.7, side.abs()));
            const core = away.mul(away).mul(-14).exp().mul(left.max(0).pow(4));
            const color = mix(four('main').xyz, four('hot').xyz, core.mul(0.6)).mul(glow);
            return { color, opacity: glow.mul(0.1) };
        },
    });

/** Light that lies in the grooves of the floor for a moment. */
const layPlainTrace = (stage: Stage) =>
    createSweptFloor(stage, {
        ...{ lasts: 0.55, strays: 0.1 },
        paint({ swept, aged, main }) {
            const lines = ramp(0.08, 0.4, swept.y.add(swept.w.mul(0.5)));
            const light = lines.mul(aged.oneMinus().max(0).pow(2));
            return { light: main.mul(light.mul(0.3)), floor: light.mul(0.15).add(1) };
        },
    });
