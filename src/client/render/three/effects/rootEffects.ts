import type { Effect } from '../effects.ts';
import { rgb } from '../instances.ts';
import type { Stage } from '../stage.ts';
import { between, easeOut, TAU } from '../stage.ts';

const EARTH = 0x5a4632;

interface Root {
    x: number;
    z: number;
    /** Which way it leans, and how far up it points, in radians. */
    yaw: number;
    pitch: number;
    length: number;
    width: number;
    /** Seconds after the first one. */
    delay: number;
}

/** How far a root is out of the ground, from 0 to 1. */
function addRoot(
    stage: Stage,
    { x, z, yaw, pitch, length, width }: Root,
    out: number,
    theme: { main: number; deep: number },
): void {
    if (out <= 0) return;
    // It slides along itself, so that its point is what comes first.
    const middle = length * (out - 0.5);
    const along = Math.cos(pitch) * middle;
    stage.thorns.add(
        [x + Math.cos(yaw) * along, Math.sin(pitch) * middle, z + Math.sin(yaw) * along, length],
        [yaw, pitch, width, 1],
        rgb(theme.main),
        rgb(theme.deep, 2.2),
    );
}

/** Thorny roots shoot up all over a circle, leaning outwards, and sink back into the ground. */
export const createRoots =
    (stage: Stage): Effect =>
    (effect) => {
        const { position, radius, theme } = effect;
        const count = Math.ceil(9 + radius * 6);
        const roots = Array.from({ length: count }, (_, index): Root => {
            // Evenly all over, as seeds in a sunflower.
            const angle = index * 2.4;
            const out = Math.sqrt((index + 0.5) / count);
            return {
                x: position.x + Math.cos(angle) * out * radius,
                z: position.y + Math.sin(angle) * out * radius,
                yaw: angle + between(-0.5, 0.5),
                pitch: 1.4 - out * 0.7,
                length: between(1.5, 2.3) * (1.15 - out * 0.4),
                width: between(0.16, 0.24),
                delay: out * 0.07,
            };
        });
        stage.burst('shards', 26, effect, {
            speed: [1, 5],
            up: [4, 10],
            color: () => rgb(EARTH, between(0.5, 1.1)),
            life: [0.5, 1],
            size: [0.07, 0.18],
            from: radius,
            drag: 0.8,
            gravity: 24,
        });
        stage.burst('smoke', 12, effect, {
            speed: [0.5, 2.5],
            up: [0.3, 1.4],
            color: () => rgb(EARTH, between(0.3, 0.6)),
            life: [0.4, 0.9],
            size: [0.4, 0.9],
            from: radius,
            drag: 3,
        });
        stage.flash(effect, 45, 0.25, 8);
        stage.shake(effect, 0.25);
        let age = 0;
        return ({ progress }, seconds) => {
            age += seconds;
            const sinking = Math.max(0, (progress - 0.6) / 0.4) ** 2;
            for (const root of roots) {
                const rising = easeOut(Math.min(1, Math.max(0, (age - root.delay) / 0.09)));
                addRoot(stage, root, rising * (1 - sinking), theme);
            }
        };
    };

/** Between two posts of the fence, in world units. */
const POST_SPACING = 0.5;

/** Brambles in a circle, crossed like a fence. They stay until the end, and then sink. */
export const createBrambles =
    (stage: Stage): Effect =>
    (effect) => {
        const { position, radius, theme } = effect;
        const count = Math.ceil((radius * TAU) / POST_SPACING);
        const posts = Array.from({ length: count }, (_, index): Root => {
            const angle = (index / count) * TAU;
            const side = index % 2 === 0 ? 1 : -1;
            return {
                x: position.x + Math.cos(angle) * radius,
                z: position.y + Math.sin(angle) * radius,
                // Along the edge, one to the left and the next to the right, and a little outwards.
                yaw: angle + side * between(1, 1.4),
                pitch: between(0.7, 1),
                length: between(0.9, 1.5),
                width: between(0.1, 0.15),
                delay: (index / count) * 0.35,
            };
        });
        let age = 0;
        return ({ progress }, seconds) => {
            age += seconds;
            const left = Math.min(1, (1 - progress) * 16);
            for (const post of posts) {
                const rising = easeOut(Math.min(1, Math.max(0, (age - post.delay) / 0.2)));
                addRoot(stage, post, rising * left, theme);
            }
        };
    };
