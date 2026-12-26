import type { Effect } from '../effects.ts';
import { rgb } from '../instances.ts';
import type { Stage } from '../stage.ts';
import { between, easeOut, TAU } from '../stage.ts';

const EARTH = 0x5a4632;

interface Theme {
    hot: number;
    main: number;
}

/** A bramble out of the ground, see `createTendrils`. */
interface Bramble {
    from: readonly [x: number, height: number, y: number];
    to: readonly [x: number, height: number, y: number];
    arch: number;
    /** How far out it winds. */
    winds: number;
    coarse: number;
    seed: number;
    /** Seconds after the first one. */
    delay: number;
}

const addBramble = (
    stage: Stage,
    { from, to, arch, winds, coarse, seed }: Bramble,
    { grown, left }: { grown: number; left: number },
    theme: Theme,
): void => {
    if (grown <= 0 || left <= 0) return;
    stage.tendrils.add(
        [...from, seed],
        [...to, 0.085 * (1 + coarse)],
        [grown, left, winds, arch],
        rgb(theme.hot, 1, coarse),
        rgb(theme.main),
    );
};

/** A leaf that lets go somewhere on a bramble. */
function shedLeaf(stage: Stage, { from, to, arch }: Bramble, theme: Theme): void {
    const at = between(0.2, 1);
    const blend = (index: 0 | 1 | 2) => from[index] + (to[index] - from[index]) * at;
    stage.particles.emit('leaves', {
        position: [blend(0), blend(1) + at * (1 - at) * 4 * arch, blend(2)],
        velocity: [between(-0.5, 0.5), between(-0.6, 0.2), between(-0.5, 0.5)],
        life: between(0.8, 1.4),
        size: between(0.09, 0.17),
        color: rgb(theme.main, between(0.5, 1)),
        swirl: 0.45,
    });
}

/** Seconds that a root takes to come out, and where in the effect it begins to wither. */
const SHOOTING = 0.16;
const WITHERS = 0.42;

/** Thorny roots burst out all over a circle and arch outwards, and wither where they stand, in a flurry of leaves. */
export const createRoots =
    (stage: Stage): Effect =>
    (effect, { seed, share }) => {
        const { position, radius, theme } = effect;
        const count = Math.ceil((7 + radius * 6) * Math.sqrt(share));
        const roots = Array.from({ length: count }, (_, index): Bramble => {
            // Evenly all over, as seeds in a sunflower.
            const angle = seed + index * 2.4;
            const out = Math.sqrt((index + 0.5) / count);
            const [x, y] = [
                position.x + Math.cos(angle) * out * radius * 0.85,
                position.y + Math.sin(angle) * out * radius * 0.85,
            ];
            const yaw = angle + between(-0.7, 0.7);
            const reach = between(0.6, 1.1) + out * 0.5;
            return {
                from: [x, -0.1, y],
                to: [
                    x + Math.cos(yaw) * reach,
                    between(1.3, 2.1) * (1.15 - out * 0.6),
                    y + Math.sin(yaw) * reach,
                ],
                arch: between(0.4, 0.8),
                winds: between(0.07, 0.13),
                coarse: between(1.6, 3),
                seed: seed + index * 3.1,
                delay: out * 0.09,
            };
        });
        stage.burst('shards', Math.ceil(26 * share), effect, {
            speed: [1, 5],
            up: [4, 10],
            color: () => rgb(EARTH, between(0.5, 1.1)),
            life: [0.6, 1.1],
            size: [0.05, 0.18],
            from: radius,
            drag: 0.8,
            gravity: 24,
        });
        stage.burst('smoke', Math.ceil(12 * share), effect, {
            speed: [0.5, 2.5],
            up: [0.3, 1.4],
            color: () => rgb(EARTH, between(0.3, 0.6)),
            life: [0.5, 1.1],
            size: [0.4, 0.9],
            from: radius,
            drag: 3,
        });
        stage.flash(effect, 45, 0.25, 8);
        stage.shake(effect, 0.25);
        let age = 0;
        /** How many leaves have let go: some as the roots burst out, and the rest as they wither. */
        let shed = 0;
        const leaves = count * 3 * share;
        return ({ progress }, seconds) => {
            age += seconds;
            const withered = Math.max(0, (progress - WITHERS) / (1 - WITHERS));
            const due =
                leaves * (0.4 * Math.min(1, age / SHOOTING) + 0.6 * Math.min(1, withered * 2));
            for (; shed < due; shed++) {
                const root = roots[shed % count];
                if (root) shedLeaf(stage, root, theme);
            }
            for (const [index, root] of roots.entries()) {
                const grown = easeOut(Math.min(1, Math.max(0, (age - root.delay) / SHOOTING)));
                // Not all at once.
                const left = 1 - Math.min(1, Math.max(0, withered * 1.35 - (index % 5) * 0.08));
                addBramble(stage, root, { grown, left }, theme);
            }
        };
    };

/** Between two brambles of the fence, in metres. */
const SPACING = 0.62;

/** A hedge of brambles around a circle, each arching over the next. They stand until the end, and then wither. */
export const createBrambles =
    (stage: Stage): Effect =>
    (effect, { seed }) => {
        const { position, radius, theme } = effect;
        const count = Math.ceil((radius * TAU) / SPACING);
        const at = (angle: number, away: number) =>
            [
                position.x + Math.cos(angle) * (radius + away),
                -0.05,
                position.y + Math.sin(angle) * (radius + away),
            ] as const;
        const hedge = Array.from({ length: count }, (_, index): Bramble => {
            const angle = (index / count) * TAU;
            // One to the left and the next to the right, so that they cross.
            const side = index % 2 === 0 ? 1 : -1;
            const span = (side * between(1.5, 2.3)) / radius;
            return {
                from: at(angle - span / 2, between(-0.12, 0.12)),
                to: at(angle + span / 2, between(-0.12, 0.12)),
                arch: between(0.5, 1.1),
                winds: between(0.06, 0.12),
                coarse: between(1.6, 3),
                seed: seed + index * 3.1,
                delay: (index / count) * 0.35,
            };
        });
        let age = 0;
        let shed = 0;
        return ({ progress }, seconds) => {
            age += seconds;
            const withered = Math.max(0, 1 - (1 - progress) * 9);
            for (; shed < count * 1.5 * Math.min(1, withered * 1.6); shed++) {
                const bramble = hedge[shed % count];
                if (bramble) shedLeaf(stage, bramble, theme);
            }
            for (const [index, bramble] of hedge.entries()) {
                const grown = easeOut(Math.min(1, Math.max(0, (age - bramble.delay) / 0.45)));
                const left = 1 - Math.min(1, Math.max(0, withered * 1.35 - (index % 5) * 0.08));
                addBramble(stage, bramble, { grown, left }, theme);
            }
        };
    };
