import * as THREE from 'three/webgpu';
import {
    abs,
    atan,
    cos,
    float,
    max,
    min,
    mix,
    mx_fractal_noise_float,
    mx_noise_float,
    positionGeometry,
    sin,
    uv,
    vec2,
    vec3,
} from 'three/tsl';
import type { Theme } from '../../renderer.ts';
import { ramp } from '../colorRamp.ts';
import { createSweptAir } from '../sweptAir.ts';
import { createSweptFloor } from '../sweptFloor.ts';
import type { Four } from '../instances.ts';
import { createFour, createLayer, createSheerMaterial, four, rgb, setFour } from '../instances.ts';
import { createFloorMarks } from '../floorMarks.ts';
import { createRibbon } from '../ribbon.ts';
import type { Stage } from '../stage.ts';
import { createTrailRibbons } from '../trailRibbons.ts';
import { getPassed, rolledOut, secondsUntil } from '../sweeps.ts';
import { between, createStream, easeOut, TAU } from '../stage.ts';
import type { LaySwept } from '../sweptAreas.ts';
import { measureArea, pickSpotIn } from '../sweptAreas.ts';
import type { Look, LookPath, Swing } from './elementLook.ts';
import { createLightBody, getLaid, getPointAlong, getPower } from './elementLook.ts';

/**
 * What burns along the path of something else catches fire this many seconds after that struck, and burns for so many times as long and
 * as high as by itself.
 */
const CATCHES = { late: 0.012, longer: 1.4, higher: 1.1 };
/** How many seconds flames take to grow out of the path that they follow. */
const GROWS = 0.13;
/** How many flames stand on each square metre that caught fire, and the most of them. */
const STANDING = { perMetre: 1.1, most: 16 };

/**
 * Burns: tongues of flame that lick back from whatever is on fire, a ragged tail, embers and a little smoke. With a path, its flames
 * break out along that and burn on.
 */
export function createFireLook(stage: Stage, path?: LookPath): Look {
    const flames = stage.layer(createFlameTongues(stage.scene));
    const layFlames = createFlameTrails(stage, path);
    const swingFlames = createSwungFlames(stage, path);
    const layScorch = createScorches(stage);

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

    /** Flames that stand on the ground where that catches fire, one after another. */
    const standOn =
        (lay: LaySwept): LaySwept =>
        (area) => {
            lay(area);
            const wanted = measureArea(area) * STANDING.perMetre * area.strength;
            for (let i = Math.ceil(Math.min(STANDING.most, wanted)); i > 0; i--) {
                const { x, y } = pickSpotIn(area);
                stage.particles.emit('flames', {
                    position: [x, 0.12, y],
                    velocity: [between(-0.3, 0.3), between(0.5, 1.5), between(-0.3, 0.3)],
                    life: between(0.35, 0.7),
                    size: between(0.16, 0.34),
                    color: rgb(
                        Math.random() < 0.3 ? area.theme.hot : area.theme.main,
                        between(0.9, 1.4),
                    ),
                    ...{ drag: 1.5, gravity: -2.5, stretch: 0.05, swirl: 0.4 },
                    delay: between(CATCHES.late, 0.28),
                });
            }
        };

    const swept = {
        air: createSweptAir(stage, { fine: 5, torn: 0.7, sways: 0.3, much: 0.55, hot: 0.5 }),
        trace: path ? standOn(layFireTrace(stage, path)) : layFireTrace(stage),
    };

    return {
        swept,
        // Almost lost in the flames.
        body: createLightBody(stage, { bright: 0.9 }),
        bright: 0.8,
        ground: { bright: 1, flicker: 0.16, leave: layScorch },
        pull: -6,

        coating({ theme, seed, size = 1 }) {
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
                    [stage.clock, (0.75 + 0.2 * power) * flying.shown, 0.35, 0],
                    hot,
                    main,
                );
                stage.glows.add(
                    [...at, (0.5 + 0.12 * power) * size],
                    rgb(theme.main, 0.25 * power * flying.shown),
                );
            };
        },

        trail({ theme, share, size = 1, ...way }) {
            const [hot, main] = [rgb(theme.hot, 0.85), rgb(theme.main, 0.85)];
            const drawFlames = layFlames({ hot, main, ...way, size });
            const lit = createStream(80 * share * size);
            const smoke = createStream(16 * share * size);
            return (flying, seconds) => {
                drawFlames(getLaid(flying, 0.05));
                for (let i = lit(seconds); i > 0; i--)
                    throwEmber(
                        getPointAlong(flying, -between(0, 0.8) * size),
                        rgb(Math.random() < 0.4 ? theme.hot : theme.main, between(1.6, 3.6)),
                        [Math.cos(flying.yaw) * 2, Math.sin(flying.yaw) * 2],
                    );
                for (let i = smoke(seconds); i > 0; i--)
                    puff(getPointAlong(flying, -between(0.6, 1.2) * size), 0.2 * size);
            };
        },

        edge({ theme, seed, share }) {
            const swing = swingFlames(theme, seed);
            const embers = createStream(150 * share);
            const scraps = createStream(70 * share);
            const smoke = createStream(26 * share);
            return (now) => {
                const seconds = swing(now);
                const { x, y, height, facing, radius, arc, turn } = now;
                /** Where flames still are: a spot that the blade has passed, and which way it went there. */
                const pickSpot = (deep: number) => {
                    const passed = Math.min(1, getPassed(swing.getAge()));
                    const angle = facing + (between(passed * 0.35, passed) - 0.5) * arc * turn;
                    const out = radius * between(1 - deep, 1);
                    const at = [
                        x + Math.cos(angle) * out,
                        height + between(0, 0.25),
                        y + Math.sin(angle) * out,
                    ] as const;
                    const way = [-Math.sin(angle) * turn, Math.cos(angle) * turn] as const;
                    return { at, way };
                };
                for (let i = embers(seconds); i > 0; i--) {
                    const { at, way } = pickSpot(0.16);
                    throwEmber(
                        at,
                        rgb(Math.random() < 0.4 ? theme.hot : theme.main, between(1.6, 3.8)),
                        [way[0] * between(0.5, 3), way[1] * between(0.5, 3)],
                    );
                }
                for (let i = scraps(seconds); i > 0; i--) {
                    const { at, way } = pickSpot(0.2);
                    stage.particles.emit('flames', {
                        position: at,
                        velocity: [
                            way[0] * between(0.6, 2.4),
                            between(0.5, 1.6),
                            way[1] * between(0.6, 2.4),
                        ],
                        life: between(0.22, 0.45),
                        size: between(0.1, 0.24),
                        color: rgb(Math.random() < 0.3 ? theme.hot : theme.main, between(0.9, 1.4)),
                        ...{ drag: 2.6, gravity: -3, stretch: 0.04, swirl: 0.5 },
                    });
                }
                if (swing.getAge() > 0.14)
                    for (let i = smoke(seconds); i > 0; i--) puff(pickSpot(0.18).at, 0.26);
            };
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

        blast: 'ball',

        /** Scraps of flame that are torn off, rise and burn out, and embers. */
        fleck(theme, { position, velocity, life, size, delay = 0 }) {
            const [x, y, z] = velocity;
            stage.particles.emit('flames', {
                ...{ position, delay },
                velocity: [x * 0.7, y * 0.45, z * 0.7],
                life: life * between(0.4, 0.75),
                size: size * between(1.8, 3),
                color: rgb(Math.random() < 0.3 ? theme.hot : theme.main, between(1.1, 1.7)),
                ...{ drag: 2.6, gravity: -3, stretch: 0.03, swirl: 0.5 },
            });
            throwEmber(
                position,
                rgb(Math.random() < 0.4 ? theme.hot : theme.main, between(1.6, 3.6)),
                [x * 0.6, z * 0.6],
            );
        },

        /** A small splash of flame: tongues that leap up and on, and embers. */
        hit({ theme, position, level, facing }, { share, seed, isBlow, size: large }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            const size = (isBlow ? 1 : 0.8) * (0.6 + 0.4 * share) * large;
            const count = Math.max(2, Math.round((isBlow ? 5 : 4) * share));
            const tongues = Array.from({ length: count }, (_, i) => ({
                angle: facing + (i / Math.max(1, count - 1) - 0.5) * 2.6 + between(-0.25, 0.25),
                reach: between(0.6, 0.95) * size,
                up: between(0.45, 1) * size,
            }));
            const from = [position.x, level, position.y] as const;
            for (let i = Math.ceil(12 * share); i > 0; i--)
                throwEmber(
                    from,
                    rgb(Math.random() < 0.4 ? theme.hot : theme.main, between(1.6, 3.6)),
                    [Math.cos(facing) * between(0, 4), Math.sin(facing) * between(0, 4)],
                );
            puff([position.x, level + 0.2, position.y], 0.32);
            return ({ position: { x, y }, level, progress }) => {
                const out = easeOut(Math.min(1, progress * 1.8));
                const left = 1 - progress ** 2;
                for (const [i, { angle, reach, up }] of tongues.entries()) {
                    const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
                    // The root leaves last, so that they seem to burn away from it.
                    const root = 0.05 + reach * 0.4 * progress;
                    flames.add(
                        [x + dx * root, level + up * 0.4 * progress, y + dz * root, seed + i * 3],
                        [
                            x + dx * (0.05 + reach * out),
                            level + up * out,
                            y + dz * (0.05 + reach * out),
                            0.24 * size * left,
                        ],
                        [stage.clock, 1 * left, 0.6, 0],
                        ...[hot, main],
                    );
                }
                stage.glows.add(
                    [x, level, y, 0.8 * size],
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
export function createFlameTongues(scene: THREE.Scene) {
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

/** Flames left in the air, which rise, tear and burn out where they are. */
const createFlameTrails = (stage: Stage, path?: LookPath) =>
    createTrailRibbons(stage, {
        ...{ uneven: 0.6, patches: 2.1, corners: 40, turns: false },
        life: path ? 0.5 * CATCHES.longer : 0.5,
        ...(path && { late: CATCHES.late }),
        // No wider than flames get by then, as large see-through shapes on top of each other are slow.
        half: ({ age }) => (path ? age.mul(0.75).add(0.42).min(0.8) : float(0.34)),
        drift({ place, age, seed }) {
            const lift = mx_noise_float(vec3(place.mul(1.7), seed, 5))
                .mul(1.1)
                .add(1);
            const stray = (offset: number) =>
                mx_noise_float(vec3(place.mul(2.2), seed.add(offset), age.mul(3))).mul(age);
            return vec3(stray(0).mul(0.5), age.mul(lift).mul(0.75), stray(9).mul(0.5));
        },
        paint({ place, age, aged, charged, seed, side, across }) {
            // Higher than wide, as they rise.
            const licks = mx_fractal_noise_float(
                vec3(place.mul(3.4), across.mul(9).sub(age.mul(7)), seed.add(age.mul(3))),
                2,
            );
            const narrow = age.mul(0.16).add(0.1).add(charged.mul(0.04));
            const struck = path?.trail({ place, seed });
            const wide = path
                ? narrow.mul(CATCHES.higher).mul(ramp(0, GROWS, age).mul(0.75).add(0.25))
                : narrow;
            // They let go of the path as they rise.
            const aside = struck ? across.sub(struck.aside.mul(ramp(1, 0.3, aged))) : across;
            // White-hot where it has just been, then dark red.
            const heat = (struck ? struck.breaks.mul(0.3).add(0.5) : float(0.62))
                .add(age.mul(-13).exp().mul(0.35))
                .sub(abs(aside).div(wide).mul(0.5))
                .add(licks.mul(aged.mul(0.75).add(0.5)))
                .sub(aged.mul(0.95))
                // Nothing may reach the sides of the strip, or one would see them.
                .sub(ramp(0.7, 1, abs(side)));
            // Nor where it begins, as that shows from the start there.
            const flame = ramp(0.02, 0.24, path ? heat.sub(ramp(1.3, 0.5, place)) : heat);
            const [hot, main] = [four('hot').xyz, four('main').xyz];
            const cool = main.mul(vec3(0.5, 0.14, 0.05));
            const color = mix(
                mix(cool, main, ramp(0.08, 0.5, heat)),
                hot,
                ramp(0.6, 1.2, heat).mul(0.75),
            );
            return { color: color.mul(flame).mul(0.9), opacity: flame.mul(0.5) };
        },
    });

/** How long its flames burn where it ends, which is longer than where it began. */
const BURN_SECONDS = 0.62;
/** How far in from the edge flames reach at most, in metres. */
const FLAME_DEPTH = 2;

/**
 * What a burning blade leaves along its way: white-hot where it passes, then flames that tear, rise and burn out where
 * they are, the oldest first. They burn on once the swing itself is over.
 */
function createSwungFlames(stage: Stage, path?: LookPath) {
    const burnSeconds = BURN_SECONDS * (path ? CATCHES.longer : 1);
    const late = path ? CATCHES.late : 0;
    const [place, shape, state] = [four('place'), four('shape'), four('state')];
    const [radius, arc, turn] = [shape.x, shape.y, shape.z];
    const [clock, seed] = [state.x, state.y];
    const material = createSheerMaterial();
    const [reach, height] = [shape.w, state.z];
    const ageAt = (along: THREE.Node<'float'>) =>
        (path ? clock.sub(late) : clock).sub(secondsUntil(along));

    const along = positionGeometry.x.add(0.5);
    const inwards = positionGeometry.y.add(0.5).oneMinus();
    const angle = place.w.add(along.sub(0.5).mul(arc).mul(turn));
    const age = ageAt(along).max(0);
    // Thin at both ends, as a crescent is. The flames get longer as they are left behind.
    const taper = sin(along.mul(Math.PI)).max(0).pow(0.5);
    const deep = taper
        .mul(ramp(0, 0.16, age).mul(0.55).add(0.45))
        .mul(FLAME_DEPTH)
        .add(0.02);
    const sway = mx_noise_float(vec3(along.mul(6), inwards.mul(1.5), seed.add(age.mul(3))));
    const loose = age.mul(inwards.mul(0.6).add(0.4));
    // It comes off the blade and rolls out from there.
    const even = mix(reach, radius, rolledOut(age));
    const edge = path ? even.add(path.edge(along.mul(arc).mul(radius), seed)) : even;
    const out = max(edge.sub(inwards.mul(deep)), min(edge, 0.3)).add(sway.mul(loose).mul(0.55));
    const outer = out.sub(reach).div(radius.sub(reach).max(0.1)).clamp(0, 1);
    const onwards = angle.add(loose.mul(turn).mul(0.12));
    material.positionNode = vec3(
        place.x.add(cos(onwards).mul(out)),
        mix(height, place.y, outer)
            .add(along.sub(0.5).mul(0.3))
            .add(inwards.mul(0.25))
            .add(loose.mul(sway.add(1.1)).mul(0.9))
            .max(0.08),
        place.z.add(sin(onwards).mul(out)),
    );

    const u = uv().x;
    const v = uv().y;
    const behind = v.oneMinus();
    const here = ageAt(u);
    const metres = u.mul(arc).mul(radius);
    const depth = behind.mul(FLAME_DEPTH);
    // They lean back from where the blade went, as it drags them along.
    const licks = mx_fractal_noise_float(
        vec3(
            metres.mul(1.5).add(depth.mul(1.9)),
            depth.mul(2.1).add(here.mul(4.5)),
            seed.add(here.mul(2.2)),
        ),
        2,
    );
    const burns = mix(0.36 * (burnSeconds / BURN_SECONDS), burnSeconds, u).mul(
        mx_noise_float(vec3(metres.mul(1.3), seed, 3))
            .mul(0.35)
            .add(0.9),
    );
    const aged = here.div(burns).clamp(0, 1);
    const fresh = here.max(0).mul(-15).exp();
    const heat = float(0.78)
        .add(fresh.mul(0.5))
        .sub(behind.mul(mix(1.15, 0.8, aged)))
        .add(licks.mul(aged.mul(0.75).add(0.6)))
        .sub(aged.mul(aged).mul(1.25))
        // Sharp where it cuts, and torn like the rest soon after.
        .sub(
            ramp(0.8, 1, v)
                .mul(ramp(0.05, 0.3, aged))
                .mul(0.7),
        )
        // Nothing may reach the ends of the strip, or one would see them.
        .sub(ramp(0.7, 1, behind).mul(0.8))
        .sub(ramp(0.1, 0, u).mul(0.7))
        .sub(ramp(0.94, 1, u).mul(0.7));
    const flame = ramp(0, 0.32, heat)
        .mul(ramp(1, 0.975, v))
        .mul(ramp(0, 0.012, here))
        .mul(ramp(1, 0.8, aged));
    const core = ramp(0.35, 1, v)
        .mul(fresh)
        .mul(ramp(0.4, 1, heat));
    const [hot, main] = [four('hot').xyz, four('main').xyz];
    const ash = main.mul(vec3(0.42, 0.1, 0.04));
    const burning = mix(
        mix(ash, main, ramp(0.05, 0.5, heat)),
        hot,
        ramp(0.55, 1.25, heat).mul(0.85),
    );
    material.colorNode = burning.add(hot.mul(core).mul(1.3)).mul(flame);
    material.opacityNode = flame.mul(mix(0.6, 0.4, aged));

    const strip = new THREE.PlaneGeometry(1, 1, 56, 10);
    const names = ['place', 'shape', 'state', 'hot', 'main'];
    const layer = createLayer(stage.scene, strip, material, names, 64);
    layer.mesh.renderOrder = 5;

    interface Swung {
        born: number;
        seed: number;
        hot: Four;
        main: Four;
        now?: Swing;
    }
    let swings: Swung[] = [];
    const written = [createFour(), createFour(), createFour()] as const;
    stage.layer({
        flush() {
            const { clock } = stage;
            const isOver = ({ born }: Swung) => clock - born > burnSeconds * 1.4 + late;
            if (swings.some(isOver)) swings = swings.filter((one) => !isOver(one));
            for (const { born, seed, hot, main, now } of swings) {
                if (!now) continue;
                const { x, y, height, facing, radius, arc, turn, weapon } = now;
                layer.add(
                    setFour(written[0], x, height, y, facing),
                    setFour(written[1], radius * 1.03, arc * 1.12, turn, weapon.reach),
                    setFour(written[2], clock - born, seed, weapon.height, 0),
                    hot,
                    main,
                );
            }
            layer.flush();
        },
    });

    /** Begins one. Call what it returns every frame, which tells how many seconds have passed since the last one. */
    return (theme: Theme, seed: number) => {
        const one: Swung = { born: stage.clock, seed, hot: rgb(theme.hot), main: rgb(theme.main) };
        swings.push(one);
        let last = stage.clock;
        const follow = (now: Swing): number => {
            one.now = now;
            const seconds = stage.clock - last;
            last = stage.clock;
            return seconds;
        };
        return Object.assign(follow, { getAge: () => stage.clock - one.born });
    };
}

/** Soot that thins out in rays, ash in the middle of it, and embers between that go dark one after another. */
const createScorches = (stage: Stage) =>
    createFloorMarks(stage, {
        ...{ lasts: { least: 2, perWeight: 6 }, fades: 2.8, cools: 1.1 },
        paint({ point, noise, seed, age, weight, heat }) {
            const away = point.length();
            const [coarse, veined, fine, crumbs] = [noise.x, noise.y, noise.z, noise.w];
            const turned = atan(point.y, point.x).div(TAU);
            const rays = stage.floorNoise.around(vec2(turned, seed.mul(0.37))).y;
            const uneven = away
                .add(coarse.mul(0.45))
                .add(veined.mul(0.22))
                .add(fine.mul(0.12))
                .sub(rays.mul(0.24).mul(ramp(0.2, 0.7, away)));
            // Nothing may reach the edges, or one would see them.
            const inside = ramp(1, 0.82, away);
            const soot = ramp(0.86, 0.22, uneven).mul(inside);
            const ash = ramp(0.1, 0.5, fine).mul(ramp(0.5, 0.15, uneven));
            const dark = soot.mul(fine.mul(0.14).add(0.84)).mul(ramp(-0.25, 0.8, weight));
            // They are left where the soot is thickest, in crumbs along cracks that close as it cools.
            const veins = abs(veined)
                .add(fine.mul(0.22))
                .add(crumbs.mul(0.24))
                .add(coarse.mul(0.3))
                .add(ramp(0.2, 0.75, uneven).mul(0.3));
            const open = heat.mul(0.26).add(0.01);
            const ember = ramp(open, open.mul(0.3).sub(0.06), veins)
                .add(ramp(open.add(0.22), 0, veins).max(0).pow(2).mul(0.22))
                .mul(ramp(0.015, 0.25, heat))
                // Clusters of them, rather than all of the cracks.
                .mul(ramp(-0.22, 0.12, fine.add(coarse.mul(0.7))))
                .mul(soot);
            const [hot, main] = [four('hot').xyz, four('main').xyz];
            const glow = mix(
                main.mul(vec3(0.55, 0.2, 0.12)),
                mix(main, hot, ramp(0.6, 1, heat).mul(0.5)),
                ramp(0.1, 0.55, heat),
            );
            const lit = ember
                .mul(max(crumbs, 0).mul(1.6).add(0.55))
                .mul(
                    sin(age.mul(5).add(coarse.mul(30)))
                        .mul(0.18)
                        .add(0.9),
                )
                .mul(ramp(0.1, 0.95, weight));
            return {
                light: glow.mul(lit).mul(1.25),
                floor: dark.mul(ash.mul(-0.1).add(0.88)).oneMinus(),
            };
        },
    });

/** Soot in the way of the flames, and embers in it that go dark one after another. */
const layFireTrace = (stage: Stage, path?: LookPath) =>
    createSweptFloor(stage, {
        ...{ lasts: 1.5, strays: 0.3 },
        paint({ swept, noise, part, since, aged, hot, main }) {
            const uneven = swept.x.mul(0.9).add(noise.y.mul(0.6)).add(noise.z.mul(0.35));
            // Most of it further out, where the flames are.
            const much = ramp(0.05, 0.75, part);
            const soot = ramp(-0.4, 0.35, uneven.add(much.mul(0.3)).sub(0.15)).mul(
                ramp(1, 0.3, aged),
            );
            const heat = since.max(0).mul(-3.6).exp();
            // Embers in clusters, along cracks that close as they cool.
            const open = heat.mul(0.13).add(0.012);
            const veins = ramp(
                open,
                0,
                path
                    ? path.trace(noise)
                    : abs(noise.y.mul(0.8).add(noise.z.mul(0.5)).add(swept.y.mul(0.3))).add(
                          noise.w.mul(0.12),
                      ),
            );
            const lit = veins
                .mul(path ? 1.4 : ramp(0.05, 0.45, uneven.add(heat.mul(0.15))))
                .mul(ramp(0.02, 0.4, heat));
            const glow = mix(main.mul(vec3(0.75, 0.3, 0.15)), hot, ramp(0.7, 1, heat).mul(0.4));
            const lies = ramp(-0.2, 0.45, uneven).mul(heat.mul(heat));
            return {
                light: glow
                    .mul(lit)
                    .add(
                        main
                            .mul(vec3(1, 0.5, 0.3))
                            .mul(lies)
                            .mul(0.26),
                    )
                    .mul(much.mul(0.65).add(0.35)),
                floor: soot.mul(much.mul(0.5).add(0.5)).mul(-0.6).add(1),
            };
        },
    });
