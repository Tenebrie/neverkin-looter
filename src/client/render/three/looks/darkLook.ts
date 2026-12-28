import * as THREE from 'three/webgpu';
import { abs, atan, cos, mix, mx_noise_float, sin, uv, vec2, vec3 } from 'three/tsl';
import { createBillboard } from '../billboard.ts';
import { createBlades } from '../blades.ts';
import { ramp } from '../colorRamp.ts';
import { createSweptAir } from '../sweptAir.ts';
import { createSweptFloor } from '../sweptFloor.ts';
import { createLayer, createSheerMaterial, four, rgb } from '../instances.ts';
import { createRibbon } from '../ribbon.ts';
import type { Stage } from '../stage.ts';
import { createTrailRibbons } from '../trailRibbons.ts';
import { between, createStream } from '../stage.ts';
import type { Look } from './elementLook.ts';
import { createLightBody, getLaid, getPointAlong, getPower } from './elementLook.ts';

/**
 * Bleeds, as finely as wine: dark and glossy with a thin bright rim, silk that trails behind, and a few drops. No damage
 * type has it yet. It was made for the physical one, and is kept for one that drains life, with the colours of wounds, see `ailments.ts`.
 */
export function createDarkLook(stage: Stage): Look {
    const threads = stage.layer(createSilkThreads(stage.scene));
    const laySilk = createSilkTrails(stage);
    const cuts = stage.layer(createCrescents(stage.scene));
    const blades = stage.layer(createSatinBlades(stage.scene));

    /** Fine drops, more light than matter, which fall. */
    const drip = (
        theme: Parameters<Look['spark']>[0],
        position: readonly [number, number, number],
        velocity: readonly [number, number, number],
        delay = 0,
    ) =>
        stage.particles.emit('sparks', {
            ...{ position, velocity, delay },
            life: between(0.35, 0.65),
            size: between(0.013, 0.026),
            color: rgb(Math.random() < 0.3 ? theme.hot : theme.main, between(1.4, 2.6)),
            drag: 1.5,
            gravity: 9,
            stretch: 0.045,
        });

    const swept = {
        air: createSweptAir(stage, { fine: 6, torn: 0.1, sways: 0.12, much: 0.65, hot: 0.25 }),
        trace: layDarkTrace(stage),
    };

    return {
        swept,
        ground: 'untouched',
        body: createLightBody(stage, { bright: 1.35, wide: 0.7, sharp: 0.6 }),
        bright: 1.6,
        pull: 5,

        /** A thread of silk, wound around it. */
        coating({ theme, seed, size = 1 }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            return (flying) => {
                const { length, thick, flown, shown } = flying;
                threads.add(
                    [...getPointAlong(flying, length * 0.25), seed],
                    [...getPointAlong(flying, -length * 0.7), 0.026 * size * getPower(flying)],
                    [flown, shown, thick * 0.4 + 0.04 * size, 0],
                    hot,
                    main,
                );
                const tip = getPointAlong(flying, length * 0.35);
                stage.glows.add([...tip, 0.34 * size], rgb(theme.main, 0.55 * shown));
            };
        },

        trail({ theme, share, size = 1, ...way }) {
            const drawSilk = laySilk({ hot: rgb(theme.hot), main: rgb(theme.main), ...way, size });
            const drops = createStream(34 * share * size);
            return (flying, seconds) => {
                const { yaw } = flying;
                drawSilk(getLaid(flying, 0.2));
                for (let i = drops(seconds); i > 0; i--)
                    drip(theme, getPointAlong(flying, -between(0.1, 1.2) * size), [
                        Math.cos(yaw) * 2.2,
                        between(-0.2, 0.6),
                        Math.sin(yaw) * 2.2,
                    ]);
            };
        },

        edge({ theme, seed }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            return ({ x, y, height, facing, radius, arc, turn, weapon, progress }) =>
                blades.add(
                    [x, height, y, facing],
                    [radius, arc * 1.15, 0.5, 1],
                    [progress, seed, 1, turn],
                    [weapon.reach, weapon.height, 0, 0],
                    ...[hot, main],
                );
        },

        /** Only a few, as drops that fall. */
        spark(theme, { position, velocity, delay = 0 }) {
            if (Math.random() < 0.5) return;
            drip(
                theme,
                position,
                [velocity[0] * 0.6, velocity[1] * 0.6 + 0.5, velocity[2] * 0.6],
                delay,
            );
        },

        blast: 'ball',

        /** Dark drops with a glint, which fall. */
        fleck(theme, { position, velocity, life, size, delay = 0 }) {
            const [x, y, z] = velocity;
            stage.particles.emit('beads', {
                ...{ position, delay },
                velocity: [x * 0.6, y * 0.6, z * 0.6],
                life: life * between(0.6, 0.9),
                size: size * between(0.28, 0.5),
                color: rgb(theme.main),
                ...{ drag: 1.2, gravity: 14, stretch: 0.035 },
            });
            drip(theme, position, [x * 0.5, y * 0.6, z * 0.5], delay);
        },

        /** One short cut, and a few drops. */
        hit(effect, { share, seed, isBlow, size: large }) {
            const { theme } = effect;
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            const tilt = -0.65 + Math.sin(seed * 5) * 0.45 + (Math.floor(seed * 7) % 2) * Math.PI;
            const size = (isBlow ? 0.56 : 0.46) * large;
            stage.burst('sparks', Math.ceil(9 * share), effect, {
                speed: [1.5, 4.5],
                up: [1, 3.2],
                color: () => rgb(Math.random() < 0.3 ? theme.hot : theme.main, between(1.4, 2.6)),
                life: [0.35, 0.6],
                size: [0.014, 0.028],
                spread: 1.8,
                height: effect.level,
                drag: 1.5,
                gravity: 12,
                stretch: 0.025,
            });
            return ({ position: { x, y }, level, progress }) =>
                cuts.add(
                    [x, level, y, size],
                    [tilt, progress, 0.6 + 0.4 * share, 0],
                    ...[hot, main],
                );
        },
    };
}

/** Dark silk, over which light runs where it folds. `across` is from -1 to 1. */
function paintSilk(fold: THREE.Node<'float'>, across: THREE.Node<'float'>) {
    const sheen = ramp(0.55, 1, fold);
    const hem = ramp(0.62, 0.9, across);
    const [hot, main] = [four('hot').xyz, four('main').xyz];
    const color = main
        .mul(sheen.mul(0.75).add(0.22))
        .add(mix(main, hot, 0.6).mul(hem.mul(0.95).add(sheen.mul(0.25))));
    return { color, cut: ramp(1, 0.9, abs(across)) };
}

/** A ribbon that stays where it was drawn, and then sags, curls and thins out. */
const createSilkTrails = (stage: Stage) =>
    createTrailRibbons(stage, {
        ...{ life: 0.85, uneven: 0.4, patches: 0.9, corners: 96, turns: true },
        half: ({ place, age, aged, charged, strength, seed }) =>
            cos(place.mul(3.6).add(seed).add(age.mul(2.6)))
                .abs()
                .mul(0.6)
                .add(0.4)
                .mul(aged.oneMinus().max(0).pow(0.8))
                .mul(strength)
                .mul(charged.mul(0.03).add(0.1)),
        drift({ place, age, seed }) {
            const calm = age.mul(-5).exp().oneMinus();
            const wave = calm.mul(0.15).add(0.02);
            const curl = place.mul(6.3).add(seed.mul(2)).add(age.mul(3));
            const sag = mx_noise_float(vec3(place.mul(0.9), seed, 7))
                .mul(0.8)
                .add(1);
            const aside = sin(place.mul(3.1).add(seed))
                .mul(wave)
                .add(sin(curl).mul(calm).mul(0.05));
            return vec3(
                aside,
                cos(place.mul(2.5).add(seed))
                    .mul(wave)
                    .add(cos(curl).mul(calm).mul(0.05))
                    .sub(age.mul(age).mul(sag).mul(0.8)),
                aside,
            );
        },
        paint({ place, age, aged, seed, side }) {
            const fold = sin(place.mul(3.6).add(seed).add(age.mul(2.6)).add(side.mul(0.9)));
            const { color, cut } = paintSilk(fold, side);
            const left = cut.mul(aged.oneMinus().max(0).pow(0.6));
            return { color: color.mul(left), opacity: left.mul(0.85) };
        },
    });

/**
 * Threads of silk that wind around the straight line between two points. `from` is where one begins and a seed. `to` is
 * where it ends and half its width. `state` is how far it has flown, its brightness, and how far out it winds.
 */
function createSilkThreads(scene: THREE.Scene) {
    const [from, to, state] = [four('from'), four('to'), four('state')];
    const material = createSheerMaterial();
    const span = to.xyz.sub(from.xyz);
    const sideways = vec3(span.z.negate(), 0, span.x).div(span.xz.length().max(0.001));
    // It turns as it flies.
    const windingAt = (part: THREE.Node<'float'>) => part.mul(9).add(from.w).sub(state.x.mul(2));
    material.vertexNode = createRibbon(
        (part) =>
            from.xyz
                .add(span.mul(part))
                .add(sideways.mul(cos(windingAt(part)).mul(state.z)))
                .add(vec3(0, sin(windingAt(part)).mul(state.z), 0)),
        (part) => to.w.mul(ramp(0, 0.08, part)).mul(part.oneMinus().max(0).pow(0.8)),
    );
    const across = uv().y.mul(2).sub(1);
    const { color, cut } = paintSilk(sin(windingAt(uv().x).add(across.mul(0.9))), across);
    const shown = cut
        .mul(state.y.clamp(0, 1))
        .mul(ramp(0, 0.45, uv().x))
        .mul(ramp(1, 0.55, uv().x));
    material.colorNode = color.mul(shown);
    material.opacityNode = shown.mul(0.85);
    const strip = new THREE.PlaneGeometry(1, 1, 20, 1);
    const names = ['from', 'to', 'state', 'hot', 'main'];
    const layer = createLayer(scene, strip, material, names, 256);
    layer.mesh.renderOrder = 4;
    return layer;
}

/**
 * Short cuts in the shape of a new moon, which face the camera. `place` is the middle and size. `state` is which
 * way it is turned, its progress and how strong it is.
 */
function createCrescents(scene: THREE.Scene) {
    const [place, state] = [four('place'), four('state')];
    const material = createSheerMaterial();
    material.vertexNode = createBillboard(place, state.x);
    const point = uv().mul(2).sub(1);
    const outer = point.length();
    const inner = point.add(vec2(state.y.mul(0.12).add(0.2), 0)).length();
    const progress = state.y;
    // Drawn from one end to the other, and then it closes from where it began.
    const along = atan(point.y, point.x).div(1.9).mul(0.5).add(0.5);
    const drawn = ramp(0, 0.12, progress.mul(4.2).sub(along)).mul(
        ramp(-0.05, 0.25, along.sub(progress.mul(1.7).sub(0.7))),
    );
    // A line of light, and behind it silk that is torn into threads and gone before it has an edge.
    const moon = ramp(0.96, 0.93, outer).mul(ramp(0.1, 0.8, point.x));
    // Thin at both ends, like a cut.
    const rim = ramp(0.9, 0.935, outer)
        .mul(moon)
        .mul(ramp(0.2, 0.95, point.x));
    const depth = ramp(0.86, 1.05, inner);
    const threads = mx_noise_float(vec3(along.mul(3), outer.mul(16), state.x))
        .mul(0.8)
        .add(0.55)
        .clamp(0, 1);
    const cloth = moon.mul(depth).mul(threads);
    const [hot, main] = [four('hot').xyz, four('main').xyz];
    const shown = drawn.mul(state.z);
    material.colorNode = main
        .mul(cloth.mul(0.9))
        .add(mix(main, hot, 0.8).mul(rim.mul(1.7)))
        .mul(shown);
    material.opacityNode = cloth.mul(0.75).add(rim.mul(0.5)).clamp(0, 1).mul(shown);
    const layer = createLayer(
        scene,
        new THREE.PlaneGeometry(1, 1),
        material,
        ['place', 'state', 'hot', 'main'],
        128,
    );
    layer.mesh.renderOrder = 7;
    return layer;
}

/** Dark satin with a thin bright edge, which thins out behind the blade. */
const createSatinBlades = (scene: THREE.Scene) =>
    createBlades(scene, {
        width: 0.34,
        material: createSheerMaterial(),
        paint({ along, v, behind, progress, seed }) {
            // Long, slow folds that run along with the swing.
            const folds = mx_noise_float(
                vec3(along.mul(0.34).sub(progress), v.mul(5).add(along.mul(0.46)), seed),
            );
            const sheen = ramp(0.1, 0.55, folds);
            const depth = v.oneMinus();
            // As deep as there is time since the blade passed, down to a thread.
            const left = ramp(1, 0.1, behind.mul(0.7).add(progress.mul(0.75)));
            // Torn into threads towards the inside, rather than cut.
            const cloth = ramp(0, 0.5, left.sub(depth).add(folds.mul(0.35)));
            const rim = ramp(0.9, 0.955, v).mul(ramp(1, 0.985, v));
            const [hot, main] = [four('hot').xyz, four('main').xyz];
            const color = main
                .mul(sheen.mul(0.7).add(0.16))
                .add(mix(main, hot, 0.65).mul(rim.mul(1.1)));
            return {
                color,
                opacity: cloth
                    .mul(ramp(1, 0.985, v))
                    .mul(ramp(0, 0.02, behind))
                    .mul(ramp(1, 0.7, progress))
                    .mul(0.92),
            };
        },
    });

/** A stain that drinks the light of the floor, with a thin gleam where it draws back. */
const layDarkTrace = (stage: Stage) =>
    createSweptFloor(stage, {
        ...{ lasts: 1.2, strays: 0.3 },
        paint({ noise, swept, part, aged, hot, main }) {
            // Like ink in water: it thins out in threads, along the way of the blade.
            const deep = swept.x
                .mul(0.9)
                .add(noise.y.mul(0.35))
                .add(swept.w.mul(0.3))
                .add(part.mul(0.35))
                .add(0.12);
            const stain = ramp(-0.15, 0.45, deep.sub(aged.mul(0.7)));
            const threads = ramp(0.1, 0.45, swept.y.add(swept.z.mul(0.5)))
                .mul(stain)
                .mul(aged.oneMinus());
            return {
                light: mix(main, hot, 0.15).mul(threads.mul(0.16)),
                floor: stain.mul(-0.75).add(1),
            };
        },
    });
