import type { EffectView } from '../../renderer.ts';
import type { Effect } from '../effects.ts';
import { rgb } from '../instances.ts';
import type { createSilkArcs, createSilkLines } from '../silkRibbons.ts';
import type { Stage } from '../stage.ts';
import { between, createStream, easeOut, TAU } from '../stage.ts';

/** What every effect of Moiré's is made of, see `silkRibbons.ts`. */
export interface Silk {
    lines: ReturnType<typeof createSilkLines>;
    arcs: ReturnType<typeof createSilkArcs>;
}

type CreateSilkEffect = (stage: Stage, silk: Silk) => Effect;

const HAND = 1.15;
const HIP = 0.95;

const paint = ({ theme }: Pick<EffectView, 'theme'>) => [rgb(theme.hot), rgb(theme.main)] as const;

/** Threads of light that come off silk when it cuts something. */
function shed(
    stage: Stage,
    { position, theme }: Pick<EffectView, 'position' | 'theme'>,
    count: number,
    { height = 1, speed = 5, facing = 0, spread = TAU } = {},
) {
    stage.burst(
        'sparks',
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
}

/** One that is out: it shoots out, hangs, and flickers just before it goes home. */
export const createTiedRibbon: CreateSilkEffect =
    (stage, { lines, arcs }) =>
    (start, { seed }) => {
        const [hot, main] = paint(start);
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
    (stage, { lines }) =>
    (start, { seed }) => {
        const [hot, main] = paint(start);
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
                shed(stage, { position: at, theme: start.theme }, 1, { speed: 2 });
        };
    };

/** Curled up, and then straight for a blink, right when it cracks. */
export const createLash: CreateSilkEffect =
    (stage, { lines }) =>
    (start, { seed }) => {
        const [hot, main] = paint(start);
        const { facing, radius } = start;
        const [x, z] = [Math.cos(facing), Math.sin(facing)];
        const tip = { x: start.position.x + x * radius, y: start.position.y + z * radius };
        shed(stage, { position: tip, theme: start.theme }, 12, {
            ...{ height: HAND, speed: 9, facing, spread: 1.6 },
        });
        stage.flash({ position: tip, theme: start.theme }, 16, 0.14, 6);
        const side = Math.sin(seed * 7) > 0 ? 1 : -1;
        return ({ position, progress }) => {
            const out = easeOut(Math.min(1, 0.55 + progress * 3));
            const back = Math.max(0, (progress - 0.35) / 0.65);
            const reach = radius * (out - back ** 2 * 0.75);
            const [handX, handZ] = [position.x + x * 0.4, position.y + z * 0.4];
            lines.add(
                [handX, HAND + 0.15, handZ, seed],
                [
                    position.x + x * reach,
                    HAND - 0.2 * back,
                    position.y + z * reach,
                    stage.clock * 3,
                ],
                [0, 1, 0.26 * (1 - back * 0.5), 2.1 * (1 - back)],
                [0.2, side * (0.15 + back * 1.6), 0.12 + back * 0.7, 0],
                hot,
                main,
            );
            const glow = Math.max(0, 1 - progress * 3);
            stage.glows.add([tip.x, HAND, tip.y, 0.9 * glow], rgb(start.theme.hot, 1.3 * glow));
        };
    };

/** Swept in from the side, and then straight ahead, with a ribbon to either side of it. */
export const createWideLash: CreateSilkEffect =
    (stage, { arcs }) =>
    (start, { seed }) => {
        const [hot, main] = paint(start);
        const { facing, radius, arc, theme } = start;
        const threads = createStream(190);
        stage.flash(start, 26, 0.25, 9);
        return ({ position, progress }, seconds) => {
            const swept = easeOut(Math.min(1, 0.35 + progress * 2.4));
            const fading = Math.max(0, (progress - 0.45) / 0.55);
            const hand = facing - (1 - swept) * arc * 0.5;
            for (const [layer, aside] of [0, -0.34, 0.34].entries()) {
                const toward = hand + aside * arc * swept;
                // The end comes last, and falls behind again once it has cracked.
                const tip = toward - (1 - swept) * 0.9 - fading * 0.2;
                arcs.add(
                    [position.x, HAND + layer * 0.12, position.y, seed + layer * 0.31],
                    [0.4, radius * (1 - fading * 0.25) * (layer ? 0.88 : 1), toward, tip],
                    [stage.clock * 2, layer ? 0.2 : 0.32, (layer ? 1.3 : 2.1) * (1 - fading), -0.2],
                    [0.25 + fading * 0.5, 0.15, 0, 0],
                    hot,
                    main,
                );
            }
            for (let i = threads(seconds * (1 - fading)); i > 0; i--) {
                const out = radius * between(0.7, 1);
                const aimed = hand + arc * between(-0.4, 0.4) * swept;
                const at = {
                    x: position.x + Math.cos(aimed) * out,
                    y: position.y + Math.sin(aimed) * out,
                };
                shed(stage, { position: at, theme }, 1, { facing: aimed, spread: 0.8 });
            }
        };
    };

/** A needle, with its thread behind it. */
export const createNeedle: CreateSilkEffect =
    (stage, { lines }) =>
    (start, { seed }) => {
        const [hot, main] = paint(start);
        const { facing, radius, theme } = start;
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
        };
    };

/** The dress, opened wide by its own spin. */
export const createPirouette: CreateSilkEffect =
    (stage, { arcs }) =>
    (start, { seed, share }) => {
        const [hot, main] = paint(start);
        const { radius, theme } = start;
        stage.flash(start, 45, 0.45, 9);
        stage.wave(start, radius * 0.8);
        shed(stage, start, 40, { speed: 8, height: 0.9 });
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
        const [hot, main] = paint(start);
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
        const [hot, main] = paint(start);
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
    (stage, { arcs }) =>
    (start, { seed, share }) => {
        const [hot, main] = paint(start);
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
            shed(stage, { position: at, theme: start.theme }, 4, { speed: 6, height: 0.3 });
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
    (stage) =>
    (start, { seed, share }) => {
        const [hot, main] = paint(start);
        const { position, radius } = start;
        const angle = seed * 11;
        shed(stage, start, Math.ceil(9 * share), { speed: 7 });
        return ({ progress }) => {
            const thin = 0.07 * (1 - progress);
            const long = radius * 2.6 * easeOut(Math.min(1, 0.4 + progress));
            stage.spears.add([position.x, 1, position.y, long], [angle, 0.5, thin, 2], hot, main);
        };
    };
