import type { EffectView } from '../../renderer.ts';
import type { Draw, Effect } from '../effects.ts';
import { rgb } from '../instances.ts';
import type { Looks } from '../looks/allLooks.ts';
import type { createSilkArcs, createSilkLines, createSilkWhips } from '../silkRibbons.ts';
import type { SwungCloth } from '../swungCloth.ts';
import { getClothPoint } from '../swungCloth.ts';
import type { Stage } from '../stage.ts';
import { between, createStream, easeOut, TAU } from '../stage.ts';

/** What every effect of the Dancer's is made of, see `silkRibbons.ts`. */
export interface Silk {
    lines: ReturnType<typeof createSilkLines>;
    arcs: ReturnType<typeof createSilkArcs>;
    whips: ReturnType<typeof createSilkWhips>;
    shed: Shed;
    burn: Burn;
}

type CreateSilkEffect = (stage: Stage, silk: Silk) => Effect;

const HAND = 1.15;
const HIP = 0.95;

type Dyed = Pick<EffectView, 'theme' | 'look'>;

/** The element that a ribbon has the colours of. Without one, it shimmers like silk. */
const getDye = ({ look }: Dyed) => (look === 'physical' ? undefined : look);

export const paintRibbon = (effect: Dyed) =>
    [rgb(effect.theme.hot), rgb(effect.theme.main, 1, getDye(effect) ? 1 : 0)] as const;

type Shed = (
    from: Dyed & Pick<EffectView, 'position'>,
    count: number,
    how?: { height?: number; speed?: number; facing?: number; spread?: number },
) => void;

/** Threads of light that come off silk when it cuts something, or whatever flies off its element. */
export const createShed =
    (stage: Stage, looks: Looks): Shed =>
    (from, count, { height = 1, speed = 5, facing = 0, spread = TAU } = {}) => {
        const { position, theme } = from;
        const dye = getDye(from);
        stage.burst(
            dye ? (usual) => looks[dye].spark(theme, usual) : 'sparks',
            count,
            { position, facing },
            {
                speed: [speed * 0.3, speed],
                up: [0.5, 3.5],
                color: () => rgb(Math.random() < 0.5 ? theme.hot : theme.main, between(1.2, 3)),
                life: [0.2, 0.55],
                size: [0.02, 0.05],
                ...{ height, spread, drag: 3.5, gravity: 4, stretch: 0.06, swirl: 0.5 },
            },
        );
    };

type Burn = (
    from: Dyed,
    points: readonly (readonly [number, number, number])[],
    /** How many pieces, and how fast they are carried along, in which direction. */
    count: number,
    along: { facing: number; speed: number },
) => void;

/** Lets pieces of its element come off all along a ribbon that has one, such as flames. Plain silk has none. */
export const createBurn =
    (looks: Looks): Burn =>
    (from, points, count, { facing, speed }) => {
        const dye = getDye(from);
        if (!dye) return;
        for (let i = 0; i < count; i++) {
            const at = between(0.25, 1) * (points.length - 1);
            const index = Math.min(points.length - 2, Math.floor(at));
            const [here, next] = [points[index], points[index + 1]];
            if (!here || !next) continue;
            const part = at - index;
            const mixed = [0, 1, 2].map(
                (axis) =>
                    (here[axis] ?? 0) * (1 - part) +
                    (next[axis] ?? 0) * part +
                    between(-0.08, 0.08),
            ) as [number, number, number];
            const fast = speed * between(0.2, 1);
            looks[dye].fleck(from.theme, {
                position: mixed,
                velocity: [Math.cos(facing) * fast, between(0.4, 1.6), Math.sin(facing) * fast],
                life: between(0.3, 0.6),
                size: between(0.05, 0.1),
                color: rgb(from.theme.main, between(1.2, 2.4)),
                ...{ drag: 3, gravity: 1, swirl: 0.6 },
            });
        }
    };

/** One that is out: it shoots out, hangs, and flickers just before it goes home. */
export const createTiedRibbon: CreateSilkEffect =
    (stage, { lines, arcs }) =>
    (start, { seed }) => {
        const [hot, main] = paintRibbon(start);
        const began = stage.clock;
        const aside = Math.sin(seed * 31) * 0.5;
        return ({ position, origin = position, height = 1, progress }) => {
            const age = stage.clock - began;
            const out = easeOut(Math.min(1, age / 0.16));
            const length = Math.hypot(position.x - origin.x, position.y - origin.y);
            const isHeld = height > 0.5;
            const leaving = Math.max(0, (progress - 0.85) / 0.15);
            const flicker = 1 - leaving * (0.35 + 0.35 * Math.sin(stage.clock * 26));
            // The further it has to reach, the tighter it is.
            const slack = Math.max(0, 1 - length / 11);
            lines.add(
                [origin.x, HIP, origin.y, seed],
                [position.x, height, position.y, stage.clock],
                [0, out, 0.17, 0.95 * flicker],
                [-0.45 * slack, aside * slack * 1.6, 0.1 + 0.3 * slack, 0],
                hot,
                main,
            );
            if (!isHeld) {
                stage.glows.add([position.x, 0.12, position.y, 0.35], rgb(start.theme.main, 0.5));
                return;
            }
            // Wound around whoever it holds.
            const turn = seed + stage.clock * 1.1;
            arcs.add(
                [position.x, height - 0.25, position.y, seed],
                [0.46, 0.38, turn, turn + TAU * 1.2 * out],
                [stage.clock, 0.08, 0.8 * flicker, 0.55],
                [0.05, 0.05, 0, 0],
                hot,
                main,
            );
        };
    };

/** Back into the dress, with a tail behind it. */
export const createHomecoming: CreateSilkEffect =
    (stage, { lines, shed }) =>
    (start, { seed }) => {
        const [hot, main] = paintRibbon(start);
        const { origin = start.position } = start;
        const threads = createStream(60);
        return ({ position, progress }, seconds) => {
            const head = Math.min(1, easeOut(progress) * 1.15);
            const tail = Math.min(1, Math.max(0, progress * 1.5 - 0.4) ** 1.4);
            lines.add(
                [origin.x, 0.7, origin.y, seed],
                [position.x, HIP, position.y, stage.clock],
                [tail, Math.max(tail, head), 0.24, 1.5 * (1 - progress * 0.4)],
                [0.7, Math.sin(seed * 13) * 1.4, 0.35, 0],
                hot,
                main,
            );
            const at = {
                x: origin.x + (position.x - origin.x) * head,
                y: origin.y + (position.y - origin.y) * head,
            };
            for (let i = threads(seconds); i > 0; i--)
                shed({ ...start, position: at }, 1, { speed: 2 });
        };
    };

/** Four points from the hand to the tip, see `createSilkWhips`. */
const PARTS = [0, 1 / 3, 2 / 3, 1] as const;

/** Draws cloth as it hangs in the air by now, from the hand or weapon that swings it, and returns where it is. */
function layCloth(
    stage: Stage,
    whips: Silk['whips'],
    effect: EffectView,
    findEnd: ReturnType<Stage['watchWeaponEnd']>,
    cloth: SwungCloth,
    seconds: number,
    { seed, width, light }: { seed: number; width: number; light: number },
    [hot, main]: ReturnType<typeof paintRibbon>,
) {
    const { position, facing } = effect;
    const end = findEnd(effect)?.tip;
    const hand = end
        ? ([end.x, end.y, end.z] as const)
        : ([
              position.x + Math.cos(facing) * 0.4,
              HAND,
              position.y + Math.sin(facing) * 0.4,
          ] as const);
    const points = PARTS.map((part) => getClothPoint(cloth, { position, hand }, part, seconds));
    const [first, near, far, tip] = points as [Point, Point, Point, Point];
    whips.add(
        [...first, seed],
        [...near, stage.clock],
        [...far, width],
        [...tip, light],
        hot,
        main,
    );
    return { points, tip: { x: tip[0], y: tip[2] } };
}
type Point = ReturnType<typeof getClothPoint>;

/** It keeps its size, and only becomes more and more transparent. */
function getFading(progress: number): number {
    const part = Math.max(0, (progress - 0.35) / 0.65);
    return part * part * (3 - 2 * part);
}

/** Where one of several that are swung at once goes: each after another begins a little later, from the other side. */
type Hang = (index: number) => Pick<SwungCloth, 'swing' | 'turn' | 'over'> & { late: number };

/** Ribbons that hang on a weapon and go where it goes, only later, and hang in the air until they are gone. */
function hangRibbons(
    { stage, silk: { whips, shed, burn } }: { stage: Stage; silk: Silk },
    start: EffectView,
    { seed, lag, swung, cracks }: { seed: number; lag: number; swung: number; cracks: number },
    hang: Hang,
): Draw {
    const colors = paintRibbon(start);
    const { facing, radius, theme, ribbons = 1 } = start;
    const began = stage.clock;
    const cloths = Array.from({ length: ribbons }, (_, index) => {
        const { late, ...way } = hang(index);
        const cloth: SwungCloth = { ...{ facing, radius, lag, swung }, ...way };
        return { cloth, late, findEnd: stage.watchWeaponEnd() };
    });
    const threads = createStream(110);
    const flames = createStream(130 / ribbons);
    let hasHit = false;
    return (effect, passed) => {
        const fading = getFading(effect.progress);
        const seconds = stage.clock - began;
        const laid = cloths.map(({ cloth, late, findEnd }, index) => {
            const own = Math.max(0, seconds - late);
            const light = (index ? 1.4 : 1.7) * Math.min(1, own * 18) * (1 - fading);
            const shape = { seed: seed + index * 0.31, width: 0.3, light };
            return {
                ...{ turn: cloth.turn },
                ...layCloth(stage, whips, effect, findEnd, cloth, own, shape, colors),
            };
        });
        for (const { points, turn } of laid) {
            const blown = { facing: facing + turn * 1.5, speed: 4 * (1 - fading) };
            burn(start, points, flames(passed * (1 - fading)), blown);
        }
        for (let i = threads(passed * (1 - fading)); i > 0; i--) {
            const from = laid[i % laid.length];
            if (from)
                shed({ ...start, position: from.tip }, 1, {
                    ...{ height: HAND, speed: 3, facing: facing + from.turn * 1.5, spread: 1 },
                });
        }
        if (hasHit || seconds < cracks) return;
        // It cracks as it comes past whoever was aimed at.
        hasHit = true;
        for (const { tip, turn } of laid) {
            shed({ ...start, position: tip }, 12, {
                ...{ height: HAND, speed: 8, facing: facing + turn, spread: 1.4 },
            });
            stage.flash({ position: tip, theme }, 16, 0.14, 6);
        }
    };
}

/** From the side that the arm comes from, as far round as the weapon goes, a slap with all of its length. */
export const createLash: CreateSilkEffect =
    (stage, silk) =>
    (start, { seed }) => {
        const turn = stage.getSweep(start);
        const [from, past] = [Math.max(1.15, start.arc / 2 + 0.4), 0.36];
        return hangRibbons(
            { stage, silk },
            start,
            { seed, lag: 0.05, swung: 0.22, cracks: 0.09 },
            (index) => ({
                turn: index % 2 ? (-turn as 1 | -1) : turn,
                swing: { from, past, speed: 34 },
                late: index * 0.03,
            }),
        );
    };

/** How far beyond where the weapon lands its ribbons reach, in metres. */
const BEYOND = 1.3;

/** Over her head and down with the weapon, on either side of where it lands, and then to the ground. */
export const createFallingLash: CreateSilkEffect =
    (stage, silk) =>
    (start, { seed }) => {
        const turn = stage.getSweep(start);
        const long = { ...start, radius: start.radius + BEYOND };
        return hangRibbons(
            { stage, silk },
            long,
            { seed, lag: 0.09, swung: 0.26, cracks: 0.16 },
            (index) => ({
                turn: index % 2 ? (-turn as 1 | -1) : turn,
                swing: { from: 0.1, past: 0.42, speed: 24 },
                over: 2.1,
                late: index * 0.04,
            }),
        );
    };

/** A needle, with its thread behind it. */
export const createNeedle: CreateSilkEffect =
    (stage, { lines }) =>
    (start, { seed }) => {
        const [hot, main] = paintRibbon(start);
        const { facing, radius, theme, ribbons = 0 } = start;
        const [x, z] = [Math.cos(facing), Math.sin(facing)];
        return ({ position, progress }) => {
            const flown = Math.min(1, 0.25 + progress * 1.5);
            const fading = Math.max(0, (progress - 0.5) / 0.5);
            const at = [
                position.x + x * radius * flown,
                HAND,
                position.y + z * radius * flown,
            ] as const;
            stage.spears.add([...at, 1.1], [facing, 0, 0.05 * (1 - fading), 1.8], hot, main);
            stage.glows.add([...at, 0.5], rgb(theme.hot, 1 - fading));
            lines.add(
                [position.x + x * 0.4, HAND, position.y + z * 0.4, seed],
                [...at, stage.clock * 2],
                [fading ** 2, 1, 0.1, 1.6 * (1 - fading)],
                [0, 0, 0.35 * progress, 0],
                hot,
                main,
            );
            // Those that are tied to it swing out to either side, and are the last to go.
            for (let ribbon = 0; ribbon < ribbons; ribbon++) {
                const side = ribbon % 2 ? -1 : 1;
                lines.add(
                    [position.x + x * 0.4, HAND, position.y + z * 0.4, seed + ribbon * 0.37],
                    [...at, stage.clock * 1.5],
                    [fading ** 1.4, 1, 0.26, 1.7 * (1 - fading)],
                    [0.25 * progress, side * (0.15 + 0.5 * progress), 0.15 + 0.3 * progress, 0],
                    hot,
                    main,
                );
            }
        };
    };

/** How far the ribbons of her skirt reach, in metres. */
const SKIRT = 2.8;

/** The dress, opened wide by its own spin. */
export const createPirouette: CreateSilkEffect =
    (stage, { arcs, shed }) =>
    (start, { seed, share }) => {
        const [hot, main] = paintRibbon(start);
        const { theme } = start;
        // The skirt is only so long, however far a weapon reaches.
        const radius = Math.min(SKIRT, start.radius);
        stage.flash(start, 45, 0.45, 9);
        stage.wave(start, radius * 0.8);
        shed(start, 40, { speed: 8, height: 0.9 });
        return ({ position, progress }) => {
            const open = Math.sin(Math.min(1, progress * 1.15) * Math.PI) ** 0.6;
            const spin = easeOut(progress) * TAU * 2 + seed;
            for (let ribbon = 0; ribbon < 6; ribbon++) {
                const angle = spin + (ribbon / 6) * TAU;
                arcs.add(
                    [position.x, HIP - 0.15, position.y, seed + ribbon * 0.17],
                    [0.25, radius * open, angle, angle - 1.7],
                    [stage.clock * 2, 0.34, 1.7 * open, 0.25],
                    [0.2, 0.18, 0, 0],
                    hot,
                    main,
                );
            }
            const ring = [progress, seed, 1.1 * share, 0] as const;
            stage.rings.add([position.x, position.y, radius * 1.1, 0], ring, hot, main);
            stage.glows.add([position.x, 1, position.y, 1.6], rgb(theme.main, 0.5 * open));
        };
    };

/** Two ribbons along the ground behind her. */
export const createGlissade: CreateSilkEffect =
    (stage, { lines }) =>
    (start, { seed }) => {
        const [hot, main] = paintRibbon(start);
        const from = { ...start.position };
        return ({ position, progress }) => {
            for (const side of [-1, 1])
                lines.add(
                    [from.x, 0.25, from.y, seed + side * 0.2],
                    [position.x, 0.7, position.y, stage.clock],
                    [progress ** 1.5, 1, 0.24, 1.4 * (1 - progress)],
                    [0.25, side * 0.35, 0.2, 0],
                    hot,
                    main,
                );
        };
    };

/** The whole dress, falling open over the ground like a flower, and waiting there. */
export const createCurtain: CreateSilkEffect =
    (stage, { arcs }) =>
    (start, { seed, share }) => {
        const [hot, main] = paintRibbon(start);
        const { position, radius, theme } = start;
        const { x, y } = position;
        const petals = createStream(50);
        stage.flash(start, 60, 0.7, 14);
        stage.wave(start, radius * 0.7);
        return ({ progress }, seconds) => {
            const open = easeOut(Math.min(1, progress * 2.6));
            const fading = Math.max(0, (progress - 0.7) / 0.3);
            for (let ribbon = 0; ribbon < 12; ribbon++) {
                const isInner = ribbon % 2 === 1;
                const angle = (ribbon / 12) * TAU + seed;
                const reach = radius * (isInner ? 0.6 : 0.97) * open;
                arcs.add(
                    [x, 1.05 * (1 - open) + 0.12, y, seed + ribbon * 0.083],
                    [0.2, reach, angle, angle + (isInner ? -1.5 : 1.1) * open],
                    [stage.clock * 0.6, isInner ? 0.5 : 0.45, 0.95 * (1 - fading), 0],
                    [0.22, 0.06, 0, 0],
                    hot,
                    main,
                );
            }
            const ring = [progress, seed, 0.7 * share, 0] as const;
            stage.rings.add([x, y, radius * 1.05, 0], ring, hot, main);
            for (let i = petals(seconds); i > 0; i--) {
                const angle = Math.random() * TAU;
                const out = radius * open * Math.sqrt(Math.random());
                stage.particles.emit('sparks', {
                    position: [x + Math.cos(angle) * out, 0.1, y + Math.sin(angle) * out],
                    velocity: [0, between(1, 3), 0],
                    life: between(0.4, 0.9),
                    size: between(0.025, 0.06),
                    color: rgb(Math.random() < 0.4 ? theme.hot : theme.main, between(1, 2.5)),
                    swirl: 1,
                });
            }
        };
    };

/** One of its ribbons gives way, all around at once. */
export const createUnravel: CreateSilkEffect =
    (stage, { arcs, shed }) =>
    (start, { seed, share }) => {
        const [hot, main] = paintRibbon(start);
        const { position, radius } = start;
        stage.shake(start, 0.13 * share);
        stage.flash(start, 38 * share, 0.18, 12);
        for (let i = 0; i < 6; i++) {
            const angle = Math.random() * TAU;
            const out = radius * between(0.3, 0.95);
            const at = {
                x: position.x + Math.cos(angle) * out,
                y: position.y + Math.sin(angle) * out,
            };
            shed({ ...start, position: at }, 4, { speed: 6, height: 0.3 });
        }
        return ({ progress }) => {
            const out = radius * (0.35 + 0.65 * easeOut(progress));
            const angle = seed * 5 + progress * 2.4;
            arcs.add(
                [position.x, 0.35 + progress * 0.7, position.y, seed],
                [out * 0.92, out, angle, angle + TAU * 0.92],
                [stage.clock * 3, 0.26, 1.7 * (1 - progress), 0.2],
                [0.3, 0.25, 0, 0],
                hot,
                main,
            );
        };
    };

/** A thin bright line across whoever was cut. */
export const createSnip: CreateSilkEffect =
    (stage, { shed }) =>
    (start, { seed, share }) => {
        const [hot, main] = paintRibbon(start);
        const { position, radius } = start;
        const angle = seed * 11;
        shed(start, Math.ceil(9 * share), { speed: 7 });
        return ({ progress }) => {
            const thin = 0.07 * (1 - progress);
            const long = radius * 2.6 * easeOut(Math.min(1, 0.4 + progress));
            stage.spears.add([position.x, 1, position.y, long], [angle, 0.5, thin, 2], hot, main);
        };
    };

/** One pulled home so hard that it is straight for a blink, and cuts along all of its way. */
export const createRibbonSnap: CreateSilkEffect =
    (stage, { lines, shed }) =>
    (start, { seed }) => {
        const [hot, main] = paintRibbon(start);
        const { origin = start.position, theme, position: home } = start;
        const length = Math.hypot(home.x - origin.x, home.y - origin.y);
        const facing = Math.atan2(home.y - origin.y, home.x - origin.x);
        const at = (part: number) => ({
            x: origin.x + (home.x - origin.x) * part,
            y: origin.y + (home.y - origin.y) * part,
        });
        for (let part = 0; part < 1; part += 0.9 / Math.max(1, length))
            shed({ ...start, position: at(part) }, 2, { speed: 7, facing, spread: 1.4 });
        stage.flash({ position: origin, theme }, 14, 0.16, 6);
        const side = Math.sin(seed * 7) > 0 ? 1 : -1;
        return ({ position, progress }) => {
            const taut = Math.max(0, 1 - progress * 3.2);
            const tail = Math.min(1, Math.max(0, progress * 1.6 - 0.25)) ** 1.6;
            const loose = Math.max(0, progress - 0.25);
            // A bright core, and the cloth around it that comes after.
            for (const [layer, late] of [0, 0.1].entries())
                lines.add(
                    [origin.x, 0.95, origin.y, seed + layer * 0.4],
                    [position.x, HIP, position.y, stage.clock * 3],
                    [
                        Math.max(0, tail - late),
                        1,
                        (layer ? 0.36 : 0.16) * (1 - progress * 0.5),
                        (layer ? 1.1 : 1.4 + 2.4 * taut) * (1 - progress) ** 0.8,
                    ],
                    [loose * 0.9, side * loose * (1.2 + layer), loose * 0.7, 0],
                    hot,
                    main,
                );
            const head = at(Math.min(1, tail));
            stage.glows.add(
                [head.x, 1, head.y, 0.7 * (1 - progress)],
                rgb(theme.hot, 1 - progress),
            );
        };
    };

/** Two ribbons that wind around her while she goes on. */
export const createChasse: CreateSilkEffect =
    (stage, { arcs, lines, shed }) =>
    (start, { seed }) => {
        const [hot, main] = paintRibbon(start);
        const { radius, facing } = start;
        const from = { ...start.position };
        const turn = stage.getSweep(start);
        const threads = createStream(70);
        return ({ position, progress }, seconds) => {
            const open = 0.6 + 0.4 * easeOut(progress);
            const fading = Math.max(0, (progress - 0.4) / 0.6);
            const spin = facing + turn * (easeOut(progress) * TAU * 0.9 - 1.4);
            for (const side of [0, 1]) {
                const angle = spin + side * Math.PI;
                arcs.add(
                    [position.x, HIP + 0.1 - side * 0.3, position.y, seed + side * 0.37],
                    [0.35, radius * 0.95 * open, angle, angle - turn * 2.3],
                    [stage.clock * 2, 0.3, 1.8 * (1 - fading), 0.2 - side * 0.3],
                    [0.18, 0.16, 0, 0],
                    hot,
                    main,
                );
            }
            lines.add(
                [from.x, 0.2, from.y, seed],
                [position.x, 0.6, position.y, stage.clock],
                [progress ** 1.4, 1, 0.18, 0.9 * (1 - progress)],
                [0.15, turn * 0.3, 0.2, 0],
                hot,
                main,
            );
            for (let i = threads(seconds * (1 - fading)); i > 0; i--) {
                const angle = spin + between(-0.5, 0.5);
                const at = {
                    x: position.x + Math.cos(angle) * radius * 0.8,
                    y: position.y + Math.sin(angle) * radius * 0.8,
                };
                shed({ ...start, position: at }, 1, { speed: 3 });
            }
        };
    };

/** The skirt, thrown open in front of her fold by fold, and let fall again. */
export const createFanDance: CreateSilkEffect =
    (stage, { arcs, shed }) =>
    (start, { seed, share }) => {
        const [hot, main] = paintRibbon(start);
        const { facing, radius, arc } = start;
        const FOLDS = 7;
        const threads = createStream(160);
        const tilt = stage.getSweep(start);
        stage.flash(start, 34, 0.3, 9);
        return ({ position, progress }, seconds) => {
            const open = easeOut(Math.min(1, 0.2 + progress * 2.6));
            const fading = Math.max(0, (progress - 0.4) / 0.6) ** 1.3;
            for (let fold = 0; fold < FOLDS; fold++) {
                const across = (fold / (FOLDS - 1) - 0.5) * arc * open;
                // It opens from one side, so the last folds are still on their way.
                const reach = radius * easeOut(Math.min(1, 0.3 + progress * 3.4 - fold * 0.05));
                const angle = facing + tilt * across;
                arcs.add(
                    [position.x, HIP, position.y, seed + fold * 0.13],
                    [0.3, reach, angle, angle + tilt * (0.14 + fading * 0.5)],
                    [stage.clock * 2, 0.5 * open, 0.5 * (1 - fading), 0.35 - fading * 0.8],
                    [0.06 + fading * 0.3, 0.1, 0, 0],
                    hot,
                    main,
                );
            }
            // Its hem.
            arcs.add(
                [position.x, HIP + 0.3 - fading * 0.6, position.y, seed + 0.7],
                [
                    radius * open,
                    radius * open,
                    facing - (arc / 2) * open,
                    facing + (arc / 2) * open,
                ],
                [stage.clock * 3, 0.24, 1.5 * share * (1 - fading), 0],
                [0.12, 0.12, 0, 0],
                hot,
                main,
            );
            for (let i = threads(seconds * (1 - fading)); i > 0; i--) {
                const angle = facing + arc * between(-0.5, 0.5) * open;
                const at = {
                    x: position.x + Math.cos(angle) * radius * open,
                    y: position.y + Math.sin(angle) * radius * open,
                };
                shed({ ...start, position: at }, 1, { facing: angle, spread: 0.9 });
            }
        };
    };

/** A new dress, wound around her from the ground up. */
export const createRedress: CreateSilkEffect =
    (stage, { arcs }) =>
    (start, { seed }) => {
        const [hot, main] = paintRibbon(start);
        const { radius, theme } = start;
        const motes = createStream(90);
        stage.flash(start, 30, 0.6, 9);
        return ({ position, progress }, seconds) => {
            const wound = easeOut(progress);
            const fading = Math.max(0, (progress - 0.55) / 0.45);
            for (let ribbon = 0; ribbon < 6; ribbon++) {
                const angle = (ribbon / 6) * TAU + seed + wound * TAU * 1.1;
                const out = radius * (1 - wound) + 0.55;
                arcs.add(
                    [position.x, 0.1 + wound * 0.6, position.y, seed + ribbon * 0.17],
                    [out, 0.5 + out * 0.25, angle, angle + 2.6],
                    [stage.clock * 1.5, 0.3, 1.5 * Math.min(1, progress * 6) * (1 - fading), 1.3],
                    [0.08, 0.05, 0, 0],
                    hot,
                    main,
                );
            }
            stage.glows.add(
                [position.x, 1, position.y, 1.5],
                rgb(theme.main, 0.5 * Math.sin(progress * Math.PI)),
            );
            for (let i = motes(seconds * (1 - fading)); i > 0; i--) {
                const angle = Math.random() * TAU;
                const out = between(0.4, 1.1);
                stage.particles.emit('sparks', {
                    position: [
                        position.x + Math.cos(angle) * out,
                        between(0.1, 0.8),
                        position.y + Math.sin(angle) * out,
                    ],
                    velocity: [0, between(1.2, 2.8), 0],
                    life: between(0.4, 0.8),
                    size: between(0.025, 0.05),
                    color: rgb(Math.random() < 0.4 ? theme.hot : theme.main, between(1, 2.2)),
                    swirl: 1,
                });
            }
        };
    };
