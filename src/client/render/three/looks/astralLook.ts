import * as THREE from 'three/webgpu';
import {
    abs,
    cos,
    float,
    floor,
    fract,
    max,
    mix,
    mx_fractal_noise_float,
    mx_noise_float,
    sin,
    uniform,
    uv,
    vec2,
    vec3,
} from 'three/tsl';
import { tunable } from '../../../tuning.ts';
import { createBillboard } from '../billboard.ts';
import { createBlades } from '../blades.ts';
import { ramp } from '../colorRamp.ts';
import type { Four } from '../instances.ts';
import { createFour, createLayer, createSheerMaterial, four, rgb, setFour } from '../instances.ts';
import type { Stage } from '../stage.ts';
import { between, createStream, TAU } from '../stage.ts';
import { createSweptAir, EDGE_HEIGHT } from '../sweptAir.ts';
import { createSweptFloor } from '../sweptFloor.ts';
import { getSecondsUntil, getThrustAt } from '../sweeps.ts';
import { pick } from '../tendrils.ts';
import { createTrailRibbons } from '../trailRibbons.ts';
import type { StarSpot } from './constellations.ts';
import { createConstellations, createStarSprites } from './constellations.ts';
import type { Lash, Look } from './elementLook.ts';
import { getLaid, getPointAlong, getPower } from './elementLook.ts';

type Value = THREE.Node<'float'>;
type Point = readonly [number, number, number];
type Theme = Parameters<Look['spark']>[0];

/** The night that moonlight and stars are seen against, whatever colours they have. It is what makes them clear on a bright floor. */
const NIGHT = vec3(0.012, 0.018, 0.085);

/** The most seconds that anything of it can be made to stay. */
const LONGEST = 1.4;
const stays = {
    light: tunable('astral.stays', 0.3, {
        ...{ least: 0.1, most: LONGEST },
        help: 'Seconds after a swing until its stars and the night on the ground have melted away',
    }),
    heavy: tunable('astral.staysHeavy', 0.42, {
        ...{ least: 0.1, most: LONGEST },
        help: 'The same for the stars of a heavy attack',
    }),
};
const starry = tunable('astral.stars', 1, {
    ...{ least: 0, most: 3 },
    help: 'How many stars attacks leave, where 0 is none and 2 twice as many',
});
const dark = tunable('astral.night', 0.45, {
    ...{ least: 0, most: 1 },
    help: 'How dark the night is that a swing leaves on the ground, from 0 to 1',
});

/** Seconds that a swing takes until its blade has passed everyone. */
const SWINGS = 0.12;
/** How far apart the stars along a swing are, in metres, and how many there may be. */
const SPACING = 1.5;
const COUNT = { least: 3, most: { light: 4, heavy: 6 } };
/** Seconds until the stars that a hit throws out have come to rest. */
const SETTLES = 0.12;
/** How far apart the stars are that hang along the way of a shot, in metres. */
const HANGING = 1.9;

/**
 * Moonlight: a crescent of it on a slice of night. A few soft stars come out where it passed, are joined to a constellation, and
 * melt away with the night on the floor before the next swing. Nothing in it weighs anything.
 */
export function createAstralLook(stage: Stage): Look {
    const layConstellation = createConstellations(stage);
    const layTail = createMoonlitTails(stage);
    const blades = stage.layer(createCrescents(stage.scene));
    const heads = stage.layer(createStarSprites(stage.scene, 128));
    const openHalo = createHalos(stage);

    /** Flies off, slows down soon, and hangs in the air. */
    const release = (
        theme: Theme,
        position: Point,
        velocity: Point,
        { size = 0.16, life = 0.5, delay = 0, drag = 5 } = {},
    ) => {
        // A part of one is there or not by chance.
        const count = Math.floor(starry.value + Math.random());
        for (let i = 0; i < count; i++)
            stage.particles.emit('stars', {
                ...{ position, velocity, delay, drag },
                life: life * between(0.75, 1.25),
                size: size * between(0.7, 1.3),
                color: rgb(Math.random() < 0.3 ? theme.hot : theme.main, between(0.6, 0.9)),
                // It rises a little, as slowly as nothing else does.
                gravity: -0.12,
            });
    };

    const swept = {
        air: createSweptAir(stage, { fine: 9, torn: 0.08, sways: 0.08, much: 0.4, hot: 0.5 }),
        trace: layNight(stage),
    };

    const lash = (lash: Lash): void => {
        const { theme, facing, isHeavy } = lash;
        const { stars, branches } = listStars(lash);
        const chain = Array.from(
            { length: Math.max(0, stars.length - 1) },
            (_, i) => [i, i + 1] as const,
        );
        const side = lash.way === 'ahead' ? 0 : lash.way;
        layConstellation({
            ...{ theme, stars: [...stars, ...branches.map(({ star }) => star)] },
            lines: [...chain, ...branches.map(({ from }, i) => [from, stars.length + i] as const)],
            stays: (isHeavy ? stays.heavy : stays.light).value,
            drift: [Math.cos(facing + side * 0.9) * 0.3, 0.05, Math.sin(facing + side * 0.9) * 0.3],
        });
    };

    return {
        ...{ swept, lash },
        ground: 'untouched',

        /** A small, bright heart, as warm as the edge of a crescent, with moonlight around it. */
        body({ theme }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            const [glow, halo] = [createFour(), createFour()];
            const [near, heart] = [createFour(), createFour()];
            const [place, state] = [createFour(), createFour()];
            return (flying) => {
                const { length, thick, shown } = flying;
                const [x, y, z] = getPointAlong(flying, length * 0.35);
                const power = getPower(flying) * shown;
                stage.lights.add(
                    [x, y, z, 0],
                    [...getPointAlong(flying, -length * 0.8), thick * 0.6],
                    [1.1 * power, 1, 0, 0],
                    ...[hot, main],
                );
                heads.add(
                    setFour(place, x, y, z, thick * 5),
                    setFour(state, 0, Math.min(1.6, power * 1.15), 0, 0),
                    main,
                );
                const warm = power * 1.7;
                stage.glows.add(
                    setFour(near, x, y, z, thick * 2.5),
                    setFour(heart, hot[0] * warm, hot[1] * warm, hot[2] * warm, 0.9),
                );
                stage.glows.add(
                    setFour(glow, x, y, z, thick * 5),
                    setFour(
                        halo,
                        main[0] * power * 0.22,
                        main[1] * power * 0.22,
                        main[2] * power * 0.22,
                        0,
                    ),
                );
            };
        },
        bright: 0.9,
        pull: -0.3,

        /** Moonlight around it, and a star that it leaves now and then. */
        coating({ theme, share, size = 1 }) {
            const stars = createStream(8 * share);
            return (flying, seconds) => {
                const { length, shown } = flying;
                stage.glows.add(
                    [...getPointAlong(flying, length * 0.3), 0.3 * size],
                    rgb(theme.main, 0.35 * getPower(flying) * shown),
                );
                if (shown < 0.3) return;
                for (let i = stars(seconds); i > 0; i--)
                    release(
                        theme,
                        getPointAlong(flying, between(-0.4, 0.4) * length),
                        [between(-0.4, 0.4), between(-0.2, 0.3), between(-0.4, 0.4)],
                        { size: 0.16 * size, life: 0.45 },
                    );
            };
        },

        trail({ theme, size = 1, ...way }) {
            const drawTail = layTail({ hot: rgb(theme.hot), main: rgb(theme.main), ...way, size });
            // Of many small ones, each leaves fewer.
            const apart = HANGING / Math.min(1, size);
            let next = apart * between(0.4, 0.8);
            let side = Math.random() < 0.5 ? 1 : -1;
            return (flying) => {
                drawTail(getLaid(flying, flying.length * 0.2));
                if (!flying.isLaying || flying.flown < next) return;
                next = flying.flown + apart * between(0.75, 1.25);
                side = -side;
                const [x, y, z] = getPointAlong(flying, 0);
                const aside = side * between(0.08, 0.24) * size;
                release(
                    theme,
                    [
                        x - Math.sin(flying.yaw) * aside,
                        y + between(-0.05, 0.16),
                        z + Math.cos(flying.yaw) * aside,
                    ],
                    [0, 0, 0],
                    { size: 0.27 * size ** 0.5, life: stays.heavy.value * 1.2 },
                );
            };
        },

        edge({ theme, seed }) {
            const [hot, main] = [rgb(theme.hot), rgb(theme.main)];
            return ({ x, y, height, facing, radius, arc, turn, weapon, progress }) =>
                blades.add(
                    [x, height, y, facing],
                    [radius * 1.01, arc * 1.12, 0.5, 1],
                    [progress, seed, 1, turn],
                    [weapon.reach, weapon.height, 0, 0],
                    ...[hot, main],
                );
        },

        /** Star dust, which hardly gets anywhere. */
        spark(theme, { position, velocity: [x, y, z], delay = 0 }) {
            if (Math.random() < 0.82) return;
            release(theme, position, [x * 0.16, y * 0.08, z * 0.16], {
                ...{ size: 0.13, life: 0.5, delay },
            });
        },

        fleck(theme, { position, velocity: [x, y, z], life, size, delay = 0 }) {
            release(theme, position, [x * 0.8, y * 0.4, z * 0.8], {
                ...{ size: 0.13 + size * 0.9, life: Math.min(0.6, life), delay },
            });
        },

        /** The moon behind mist, as wide as the blast, and a sky around it. */
        blast({ theme, position: { x, y }, radius }, { seed, share }) {
            openHalo({
                ...{ theme, seed, at: [x, 0.7, y], size: radius * 1.35 },
                ...{ lasts: 1.05, strength: Math.sqrt(share) },
            });
            for (let i = Math.ceil(6 * radius * share); i > 0; i--) {
                const angle = between(0, TAU);
                const fast = between(1, 4.2) * radius;
                release(
                    theme,
                    [x, between(0.3, 1), y],
                    [Math.cos(angle) * fast, between(0.2, 1.6), Math.sin(angle) * fast],
                    { size: 0.22, life: 0.6 },
                );
            }
            const count = Math.round(5 * share * starry.value);
            const stars = Array.from({ length: count }, (_, i): StarSpot => {
                const angle = seed + ((i + between(-0.3, 0.3)) / count) * TAU;
                const out = radius * between(0.45, 0.95);
                return {
                    at: [x + Math.cos(angle) * out, between(0.5, 1.1), y + Math.sin(angle) * out],
                    delay: 0.05 + i * 0.03,
                    size: between(0.24, 0.42),
                };
            });
            layConstellation({
                ...{ theme, stars, stays: stays.heavy.value, drift: [0, 0.1, 0] },
                lines: stars.slice(1).map((_, i) => [i, i + 1] as const),
            });
            return () => undefined;
        },

        /** The moon behind mist, for a moment, and a few stars that fly out and hang. Heavy ones are joined to each other. */
        hit(effect, { share, seed, isBlow, size: large }) {
            const { theme, facing, level, isHeavy = false } = effect;
            const { x, y } = effect.position;
            const size = (isBlow ? 0.95 : 0.8) * large ** 0.6;
            const moveHalo = openHalo({
                ...{ theme, seed, at: [x, level, y], size: size * 0.95 },
                ...{ lasts: isHeavy ? 0.8 : 0.62, strength: 0.55 + 0.45 * share },
            });
            const staying = (isHeavy ? stays.heavy : stays.light).value;
            const count = Math.round((isHeavy ? 5 : 3) * share * starry.value);
            const stars = Array.from({ length: count }, (_, i): StarSpot => {
                const angle = facing + ((i + between(0.1, 0.9)) / count - 0.5) * TAU * 0.92;
                const out = between(0.55, 1) * size;
                const at: Point = [
                    x + Math.cos(angle) * out,
                    level + between(-0.25, 0.45) * size,
                    y + Math.sin(angle) * out,
                ];
                const [starSize, drag] = [between(0.2, 0.34) * size ** 0.4, 14];
                // So fast that it comes to rest right there.
                stage.particles.emit('stars', {
                    position: [x, level, y],
                    velocity: [(at[0] - x) * drag, (at[1] - level) * drag, (at[2] - y) * drag],
                    ...{ drag, size: starSize, color: rgb(theme.main) },
                    life: SETTLES + staying * between(0.85, 1),
                });
                // Once it has nearly come to rest, it can be joined.
                return { at, delay: SETTLES, size: starSize };
            });
            if (isHeavy)
                layConstellation({
                    ...{ theme, stars, areThere: true, drift: [0, 0, 0], stays: staying },
                    lines: stars.slice(1).map((_, i) => [i, i + 1] as const),
                });
            return (now) => moveHalo([now.position.x, now.level, now.position.y]);
        },
    };
}

/** Where stars come out along the way of a weapon, as it passes: a chain, and in a heavy attack one more that branches off it. */
export function listStars({ x, y, facing, radius, way, isHeavy, ...area }: Lash): {
    stars: StarSpot[];
    branches: { from: number; star: StarSpot }[];
} {
    const isAhead = way === 'ahead';
    const long = isAhead ? radius : (area.arc ?? 0) * radius;
    const usual = Math.max(COUNT.least, Math.round(long / SPACING));
    const most = isHeavy ? COUNT.most.heavy : COUNT.most.light;
    const count = Math.round(Math.min(most, usual) * starry.value);
    if (count === 0) return { stars: [], branches: [] };
    /** So far along the way, and so far from its middle line, from -1 to 1. */
    const place = (part: number, aside: number): Point => {
        const high = EDGE_HEIGHT + between(-0.05, 0.5);
        if (!isAhead) {
            const angle = facing + (part - 0.5) * (area.arc ?? 0) * 0.94 * way;
            const out = radius * (0.78 + aside * 0.15);
            return [x + Math.cos(angle) * out, high, y + Math.sin(angle) * out];
        }
        const half = area.width === undefined ? Math.min(0.7, radius * 0.2) : area.width / 2;
        const [ahead, right] = [radius * (0.3 + part * 0.66), aside * half * 0.75];
        const [dx, dy] = [Math.cos(facing), Math.sin(facing)];
        return [x + dx * ahead - dy * right, high, y + dy * ahead + dx * right];
    };
    const getDelay = (part: number) => (isAhead ? getThrustAt(part) : getSecondsUntil(part)) + 0.03;
    // One of them is the brightest, and it is never the first.
    const brightest = 1 + Math.floor(Math.random() * (count - 1));
    const stars = Array.from({ length: count }, (_, index): StarSpot => {
        const part = (index + 0.5 + between(-0.28, 0.28)) / count;
        // To one side and then the other, or it would be a line.
        const aside = (index % 2 === 0 ? 1 : -1) * between(0.25, 1);
        return {
            at: place(part, aside),
            delay: getDelay(part),
            size: index === brightest ? 0.44 : between(0.24, 0.34),
        };
    });
    const branches = isHeavy
        ? [0.6].map((part) => {
              const from = Math.min(count - 1, Math.round(part * count));
              const own = Math.min(0.98, (from + 0.8) / count);
              const aside = from % 2 === 0 ? -1.4 : 1.1;
              const star = { at: place(own, aside), delay: getDelay(own) + 0.03, size: 0.26 };
              return { from, star };
          })
        : [];
    return { stars, branches };
}

/** Points of light in a plane, none of them where one would expect the next: `often` in a metre, so many of them there. */
function strewDust(at: THREE.Node<'vec2'>, often: number, isThere: Value, seed: Value): Value {
    const cells = at.mul(often);
    const row = floor(cells.y);
    const inRow = vec2(cells.x.add(pick(row.add(seed)).mul(9)), cells.y);
    const own = pick(
        floor(inRow.x)
            .add(row.mul(17))
            .add(floor(seed.mul(5))),
    );
    const other = pick(own.mul(91).add(3));
    const away = fract(inRow).sub(0.5).sub(vec2(own, other).sub(0.5).mul(0.8)).length();
    const bright = other.mul(0.7).add(0.3);
    return away
        .mul(away)
        .mul(-42)
        .exp()
        .mul(bright)
        .mul(ramp(own, own.add(0.12), isThere));
}

/** A thin crescent: clear and bright at its inner edge, and outwards more and more star dust on a slice of night. */
const createCrescents = (scene: THREE.Scene) =>
    createBlades(scene, {
        width: 0.44,
        material: createSheerMaterial(),
        paint({ along, v, behind, progress, seed }) {
            const depth = v.oneMinus();
            const age = behind.max(0).mul(0.5).add(progress.mul(0.75));
            // It opens as it gets older, slowly.
            const inner = float(0.62).add(age.mul(0.12));
            const outwards = inner.sub(depth);
            const line = outwards.mul(outwards).mul(-2600).exp();
            const isLit = ramp(-0.015, 0.02, outwards);
            const veil = mx_noise_float(vec3(along.mul(0.8), depth.mul(5), seed))
                .mul(0.35)
                .add(0.8);
            const body = outwards.max(0).mul(-7.5).exp().mul(isLit).mul(veil);
            const dust = strewDust(
                vec2(along.mul(1.15), depth.mul(1.3)),
                5,
                ramp(-0.05, 0.45, outwards)
                    .mul(ramp(1, 0.6, v))
                    .mul(0.4),
                seed,
            ).mul(ramp(0.02, 0.2, outwards));
            const night = ramp(-0.02, 0.12, outwards)
                .mul(ramp(0.6, 0.15, outwards))
                .mul(0.62);
            const left = ramp(1, 0.4, progress).mul(ramp(0, 0.03, behind));
            const [hot, main] = [four('hot').xyz, four('main').xyz];
            const light = mix(main, hot, ramp(0.35, 1, body.add(line)))
                .mul(body.mul(0.95))
                .add(hot.mul(line.mul(1.1)))
                .add(mix(main, hot, 0.5).mul(dust.mul(0.7)));
            const cover = max(night, body.mul(0.8).add(line).add(dust.mul(0.4))).clamp(0.001, 1);
            // `createBlades` mixes the colour in by how much it covers.
            return { color: light.add(NIGHT.mul(night)).div(cover), opacity: cover.mul(left) };
        },
    });

/** The tail of a star: a fine line that spreads and pales, and dust in it that stays longest. */
const createMoonlitTails = (stage: Stage) =>
    createTrailRibbons(stage, {
        ...{ life: 0.6, uneven: 0.25, patches: 0.7, corners: 40, turns: false },
        half: ({ age }) => age.mul(-5).exp().oneMinus().mul(0.13).add(0.09),
        drift({ place, age, seed }) {
            const calm = age.mul(age).mul(0.1);
            return vec3(
                sin(place.mul(0.9).add(seed)).mul(calm),
                cos(place.mul(0.7).add(seed)).mul(calm).add(age.mul(0.04)),
                cos(place.mul(1.1).add(seed)).mul(calm),
            );
        },
        paint({ age, aged, charged, side, across }) {
            const left = aged.oneMinus().max(0);
            const thin = age.mul(0.028).add(0.011).add(charged.mul(0.006));
            const away = across.div(thin);
            const line = away.mul(away).negate().exp().mul(left.max(0).pow(2.2));
            const hazy = side
                .mul(side)
                .mul(-4)
                .exp()
                .mul(ramp(1, 0.6, abs(side)));
            const haze = hazy.mul(left.max(0).pow(1.6)).mul(0.16);
            const fresh = age.mul(-5).exp();
            // Brightest right behind the head.
            const near = age.mul(-16).exp();
            const [hot, main] = [four('hot').xyz, four('main').xyz];
            const night = hazy.mul(0.5).mul(left.max(0).pow(1.2));
            // Silver as it is laid, as its own violet would be pink on a warm floor.
            const silver = vec3(0.78, 0.86, 1);
            return {
                color: mix(main, silver, fresh.mul(0.5).add(0.5))
                    .mul(line.mul(fresh.mul(0.75).add(0.6)))
                    .add(hot.mul(line.mul(near).mul(1.1)))
                    .add(silver.mul(hazy.mul(near).mul(0.35)))
                    .add(mix(main, silver, 0.4).mul(haze))
                    .add(NIGHT.mul(night)),
                opacity: max(night, line.mul(0.95)).clamp(0, 1),
            };
        },
    });

interface Halo {
    theme: Theme;
    seed: number;
    at: Point;
    /** Half as wide as all of it, in metres. */
    size: number;
    lasts: number;
    strength: number;
}

/** Moonlight behind mist: a ring that opens slowly and a warm heart, which live longer than what set them off. */
function createHalos(stage: Stage) {
    const [place, state] = [four('place'), four('state')];
    const material = createSheerMaterial();
    material.vertexNode = createBillboard(place, float(0));
    const point = uv().mul(2).sub(1);
    const away = point.length();
    const aged = state.y;
    const open = aged.oneMinus().max(0).pow(3).oneMinus();
    const ringAt = open.mul(0.3).add(0.36);
    const off = away.sub(ringAt);
    // Clear on its inside, and lost in the mist outside.
    const fromRing = off.div(mix(float(0.08), float(0.2), ramp(-0.02, 0.02, off)));
    const ring = fromRing.mul(fromRing).negate().exp();
    const mist = mx_fractal_noise_float(
        vec3(point.x.mul(1.1).add(aged.mul(0.5)), point.y.mul(3.4), state.x),
        2,
    )
        .mul(1.5)
        .add(0.68)
        .clamp(0, 1.2);
    const heart = away.mul(away).mul(-16).exp().mul(aged.mul(-4.5).exp());
    const within = ramp(ringAt, ringAt.mul(0.2), away).mul(0.2);
    const edge = ramp(1, 0.75, away);
    const left = ramp(0, 0.06, aged)
        .mul(ramp(1, 0.25, aged))
        .mul(state.z);
    const [hot, main] = [four('hot').xyz, four('main').xyz];
    const night = ramp(1, 0.1, away).mul(0.3);
    material.colorNode = mix(main, hot, ring.mul(0.5))
        .mul(ring.mul(mist).mul(0.6).add(within))
        .add(hot.mul(heart.mul(0.7)))
        .add(NIGHT.mul(night))
        .mul(edge)
        .mul(left);
    material.opacityNode = max(night, ring.mul(0.25)).mul(edge).mul(left).clamp(0, 1);
    const square = new THREE.PlaneGeometry(1, 1);
    const names = ['place', 'state', 'hot', 'main'];
    const layer = createLayer(stage.scene, square, material, names, 128);
    layer.mesh.renderOrder = 5;

    interface Shown extends Halo {
        born: number;
        colors: readonly [hot: Four, main: Four];
    }
    let halos: Shown[] = [];
    const [written, told] = [createFour(), createFour()];
    const isOver = ({ born, lasts }: Shown) => stage.clock - born >= lasts;
    stage.layer({
        flush() {
            if (halos.some(isOver)) halos = halos.filter((halo) => !isOver(halo));
            for (const { at, size, seed, born, lasts, strength, colors } of halos)
                layer.add(
                    setFour(written, at[0], at[1], at[2], size),
                    setFour(told, seed, (stage.clock - born) / lasts, strength, 0),
                    colors[0],
                    colors[1],
                );
            layer.flush();
        },
    });
    /** Opens one. What it returns moves it. */
    return (halo: Halo): ((at: Point) => void) => {
        const { theme } = halo;
        const shown: Shown = {
            ...halo,
            born: stage.clock,
            colors: [rgb(theme.hot), rgb(theme.main)],
        };
        halos.push(shown);
        return (at) => void (shown.at = at);
    };
}

/** A slice of night on the floor, which melts away soon, so that many swings never add up to a blue floor. */
function layNight(stage: Stage) {
    const [gone, much] = [uniform(0), uniform(0)];
    stage.layer({
        flush() {
            gone.value = SWINGS + stays.light.value;
            much.value = dark.value;
        },
    });
    return createSweptFloor(stage, {
        ...{ lasts: SWINGS + LONGEST, strays: 0.2 },
        paint({ noise, swept, part, toEdge, toSide, since, fresh, main }) {
            const uneven = noise.x.mul(0.9).add(noise.y.mul(0.5));
            const left = ramp(gone, gone.mul(0.4), since);
            // Without an edge anywhere, as a sky has none, and thinner where it is uneven, so that it melts.
            const night = ramp(-0.75, 0.6, uneven.add(part.mul(0.4)).sub(left.oneMinus().mul(0.9)))
                .mul(ramp(0, 0.65, toEdge))
                .mul(ramp(0, 0.6, toSide))
                .mul(ramp(0, 0.08, since))
                .mul(left)
                .mul(much);
            // The last of the moonlight, drawn out along the way.
            const gleam = ramp(0, 0.5, swept.y.add(swept.z.mul(0.5)))
                .mul(since.max(0).mul(-7).exp())
                .mul(part);
            return {
                light: NIGHT.mul(night).add(main.mul(gleam.mul(0.2).add(fresh.mul(0.05)))),
                floor: night.oneMinus(),
            };
        },
    });
}
